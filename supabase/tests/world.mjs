// A real Postgres inside Node, with the parts of Supabase the migrations use, two made-up societies, and a clock the tests can set.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const migrations = fileURLToPath(new URL('../migrations/', import.meta.url));

const SUPABASE = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls; create role supabase_auth_admin nologin;
  grant usage on schema public to anon, authenticated, service_role;
  -- Supabase opens everything new by default. The migrations have to close it.
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  create schema auth; grant usage on schema auth to anon, authenticated, service_role;
  create table auth.users (id uuid primary key default gen_random_uuid(), phone text unique, phone_confirmed_at timestamptz, created_at timestamptz default now());
  create table auth.audit_log_entries (id uuid primary key default gen_random_uuid(), payload json, created_at timestamptz);
  create table auth.sessions (id uuid primary key, user_id uuid not null references auth.users on delete cascade);
  create table auth.mfa_amr_claims (id uuid primary key, session_id uuid not null references auth.sessions on delete cascade, authentication_method text not null, created_at timestamptz not null, updated_at timestamptz not null, unique (session_id, authentication_method));
  create function auth.uid() returns uuid language sql stable as $$ select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
  create schema storage; grant usage on schema storage to anon, authenticated, service_role;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets, name text, created_at timestamptz not null default now(), unique (bucket_id, name));
  alter table storage.objects enable row level security;
  grant all on storage.objects to anon, authenticated, service_role;
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
`;

const society = (name, first, others) => ({
  name, monthly_amount: 500000, first_phone: first.phone,
  flats: ['A-101', 'A-102', 'A-103'],
  people: [first, ...others],
  gates: [{ number: 1, phone: `${first.phone.slice(0, 7)}900` }],
  earlier_dues: [{ flat: 'A-101', amount: 250000 }],
});

/** Ten-digit numbers of the made-up people. One society starts with 98000, the other with 97000. */
export const people = {
  farida: '9800000001', // committee, A-101
  bimal: '9800000002', // committee, A-102
  rekha: '9800000003', // tenant, A-102
  asha: '9800000004', // owner of A-103, lives elsewhere
  tapan: '9800000005', // tenant, A-103, moves out in some tests
  gate: '9800000900',
  other: '9700000001', // committee of the other society, A-101
  otherResident: '9700000002', // A-102 there
  otherGate: '9700000900',
};

/** Signs someone in, with a code unless told otherwise. Their first sign-in has the same id as they do. */
export async function signIn(db, user, session = user, method = 'otp') {
  await db.query('insert into auth.sessions values ($1, $2)', [session, user]);
  await db.query('insert into auth.mfa_amr_claims values (gen_random_uuid(), $1, $2, now(), now())', [session, method]);
}

/** The database as it is on a new project: built, with nobody in it. */
export async function emptyProject() {
  const db = await PGlite.create({ extensions: { pgcrypto } });
  await db.exec(SUPABASE);
  for (const file of readdirSync(migrations).sort()) await db.exec(readFileSync(migrations + file, 'utf8'));
  return db;
}

export async function makeWorld() {
  const db = await emptyProject();
  await db.exec(`create or replace function private.now() returns timestamptz language sql stable set search_path = '' as $$ select coalesce(nullif(current_setting('test.now', true), '')::timestamptz, now()) $$;`);

  const users = {};
  for (const [name, phone] of Object.entries(people)) {
    users[name] = (await db.query('insert into auth.users (phone, phone_confirmed_at) values ($1, now()) returning id', [`91${phone}`])).rows[0].id;
    await signIn(db, users[name]);
  }
  users.stranger = (await db.query(`insert into auth.users (phone, phone_confirmed_at) values ('919600000001', now()) returning id`)).rows[0].id;
  await signIn(db, users.stranger);

  /** Another sign-in than the first, by person: a second phone. */
  const sessions = {};

  /** Runs one statement as one of the people, or signed out. A refused statement leaves nothing behind. */
  const as = async (who, sql, params = []) => {
    await db.exec('savepoint step');
    try {
      await db.query(`select set_config('request.jwt.claims', $1, true)`, [who === 'anon' ? '' : JSON.stringify({ sub: users[who], session_id: sessions[who] ?? users[who] })]);
      await db.exec(`set local role ${who === 'anon' ? 'anon' : 'authenticated'}`);
      const { rows } = await db.query(sql, params);
      await db.exec(`reset role; release savepoint step`);
      return rows;
    } catch (error) {
      await db.exec('rollback to savepoint step; reset role');
      throw error;
    }
  };
  /** Calls an action and gives back its one value. */
  const call = async (who, action, ...args) => {
    const rows = await as(who, `select * from public.${action}(${args.map((_, i) => `$${i + 1}`).join(', ')})`, args);
    return rows.length === 1 && Object.keys(rows[0]).length === 1 ? Object.values(rows[0])[0] : rows;
  };
  /** One member asks, a second from another flat agrees. For what needs two in an open society. */
  const agreed = async (first, second, action, ...args) => {
    await call(first, action, ...args);
    await call(second, 'answer_list', await one(`select id from public.list_asks where state = 'waiting' order by asked_at desc, id limit 1`), true);
  };
  const root = async (sql, params = []) => (await db.query(sql, params)).rows;
  const one = async (sql, params) => Object.values((await root(sql, params))[0])[0];
  const at = (time) => db.query(`select set_config('test.now', $1, false)`, [`${time}+05:30`]);
  const flat = (name, of = 'Green View') => one('select f.id from public.flats f join public.societies s on s.id = f.society_id where f.name = $1 and s.name = $2', [name, of]);
  const person = (who) => one('select person_id from public.sign_ins where phone = $1', [`91${people[who]}`]);
  const upload = (who, bucket, name) => as(who, 'insert into storage.objects (bucket_id, name) values ($1, $2)', [bucket, name]);

  await db.exec('begin');
  await at('2026-12-01T09:00');
  const lives = (name, who, flatName, kind, lives_here = true) => ({ name, phone: people[who], flat: flatName, kind, lives_here });
  for (const p of [
    society('Green View', lives('Farida', 'farida', 'A-101', 'owner'), [
      lives('Bimal', 'bimal', 'A-102', 'owner'), lives('Rekha', 'rekha', 'A-102', 'family'), lives('Asha', 'asha', 'A-103', 'owner', false), lives('Tapan', 'tapan', 'A-103', 'tenant'),
    ]),
    society('Lake Side', lives('Other', 'other', 'A-101', 'owner'), [lives('Neighbour', 'otherResident', 'A-102', 'owner')]),
  ]) {
    await db.query('select public.hand_over_society($1)', [p]);
  }
  const ids = { green: await one(`select id from public.societies where name = 'Green View'`), lake: await one(`select id from public.societies where name = 'Lake Side'`) };

  /** Opens a society the way its committee does, up to the first bills. */
  const open = async (first, second, name) => {
    await call(first, 'confirm_flats');
    await call(first, 'set_committee', await person(second), true);
    await call(first, 'confirm_people');
    await call(first, 'write_upi', 'society@okbank');
    await call(first, 'open_society');
    const change = await one(`select u.id from public.upi_changes u join public.societies s on s.id = u.society_id where s.name = $1 and u.state = 'waiting'`, [name]);
    await call(second, 'answer_upi', change, true);
  };
  await open('farida', 'bimal', 'Green View');
  await open('other', 'otherResident', 'Lake Side');
  const guard = await call('farida', 'add_guard', 'Ramesh', '1234');
  await db.exec('commit');

  /** Each test starts from the same world and leaves no trace. */
  const inWorld = (test) => async (t) => {
    await db.exec('begin');
    await at('2026-12-10T10:00');
    try {
      await test(t);
    } finally {
      await db.exec('rollback');
    }
  };
  return { db, users, sessions, agreed, as, call, root, one, at, flat, person, upload, inWorld, ids, guard };
}
