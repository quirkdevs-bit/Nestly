-- Erasing after 1 year, as the privacy page promises (src/data/privacy.ts, docs/04-privacy.md). Runs by itself every night at 3.
-- Goes: visits, guest codes and daily help; the phone number of someone who moved out; a guard who left, with their shifts; and the copies of all these in the record of changes.
-- Stays: bills, payments, receipts, expenses, statements, and the names on them.

create function private.year_ago() returns timestamptz language sql stable set search_path = '' as $$ select private.now() - interval '1 year' $$;

/* Moved out of every flat more than a year ago. */
create function private.long_gone_person(p uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select from public.residences where person_id = p)
    and not exists (select from public.residences where person_id = p and (ended_on is null or ended_on >= private.day(private.year_ago())))
$$;

create function private.long_gone_guard(g uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select from public.guards where id = g and ended_on < private.day(private.year_ago()))
$$;

-- The record of changes copies every row, so what is erased has to leave it too. These two say what may, and the lock below opens for nothing else.

/* A copy that goes as a whole. */
create function private.copy_goes(c public.changes) returns boolean language sql stable set search_path = '' as $$
  select coalesce(case c.record
    when 'visits' then (coalesce(c.new, c.old) ->> 'logged_at')::timestamptz < private.year_ago()
    when 'helper_visits' then (coalesce(c.new, c.old) ->> 'came_at')::timestamptz < private.year_ago()
    when 'helper_homes' then not exists (select from public.helper_homes where id = (coalesce(c.new, c.old) ->> 'id')::uuid)
    when 'helpers' then not exists (select from public.helpers where id = (coalesce(c.new, c.old) ->> 'id')::uuid)
    when 'guards' then not exists (select from public.guards where id = (coalesce(c.new, c.old) ->> 'id')::uuid)
  end, false)
$$;

/* A copy that stays, without its phone number: who was given a sign-in, and credit held for someone who left. */
create function private.copy_loses_phone(c public.changes) returns boolean language sql stable set search_path = '' as $$
  select coalesce((c.old ? 'phone' or c.new ? 'phone') and case c.record
    when 'sign_ins' then private.long_gone_person((coalesce(c.new, c.old) ->> 'person_id')::uuid)
    when 'held_credits' then (coalesce(c.new, c.old) ->> 'held_at')::timestamptz < private.year_ago()
  end, false)
$$;

/* For everyone, the server's master key included. */
create function private.keep_changes() returns trigger language plpgsql set search_path = '' as $$
declare blank public.changes := old;
begin
  if tg_op = 'DELETE' then
    if private.copy_goes(old) then return old; end if;
  elsif private.copy_loses_phone(old) then
    blank.old := old.old - 'phone';
    blank.new := old.new - 'phone';
    if new is not distinct from blank then return new; end if;
  end if;
  raise exception 'never_changes';
end $$;
drop trigger never_changes on public.changes;
create trigger never_changes before update or delete on public.changes for each row execute function private.keep_changes();

/* As before, and the proof goes a year after the person or guard has left. */
create or replace function private.keep_consent() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.withdrawn_at is null and new.withdrawn_at is not null and to_jsonb(new) - 'withdrawn_at' = to_jsonb(old) - 'withdrawn_at' then return new; end if;
  if tg_op = 'DELETE' and (private.long_gone_person(old.person_id) or private.long_gone_guard(old.guard_id)) then return old; end if;
  raise exception 'never_changes';
end $$;

/* What each night erased: numbers only. A missing night means it did not run. */
create table private.erasings (id bigint generated always as identity primary key, at timestamptz not null, erased jsonb not null);
alter table private.erasings enable row level security;

/* All of it or, if anything fails, none of it. A night that was missed is made up for by the next. */
create function private.erase_old() returns jsonb language plpgsql set search_path = '' as $$
declare cut timestamptz := private.year_ago(); done jsonb := '{}'; n bigint;
begin
  perform 1 from public.society_settings order by society_id for update; -- As private.lock, for every society.

  delete from public.visits where logged_at < cut;
  get diagnostics n = row_count; done := done || jsonb_build_object('visits', n);
  delete from public.guest_codes g where g.day < private.day(cut) and not exists (select from public.visits where code_id = g.id);
  get diagnostics n = row_count; done := done || jsonb_build_object('guest_codes', n);

  delete from public.helper_visits where came_at < cut;
  get diagnostics n = row_count; done := done || jsonb_build_object('helper_visits', n);
  -- Ended by the flat, or by everyone who had them moving out (see private.helper_homes_open).
  delete from public.helper_homes h where h.ended_at < cut or (h.ended_at is null and h.added_at < cut and not exists (
    select from public.residences r where r.flat_id = h.flat_id and r.lives_here and r.first_day <= private.day(h.added_at) and (r.ended_on is null or r.ended_on >= private.day(cut))));
  get diagnostics n = row_count; done := done || jsonb_build_object('helper_homes', n);
  delete from public.helpers h where not exists (select from public.helper_homes where helper_id = h.id) and not exists (select from public.helper_visits where helper_id = h.id);
  get diagnostics n = row_count; done := done || jsonb_build_object('helpers', n);

  delete from public.consents where private.long_gone_person(person_id) or private.long_gone_guard(guard_id);
  get diagnostics n = row_count; done := done || jsonb_build_object('consents', n);
  delete from public.shifts s where private.long_gone_guard(s.guard_id)
    and not exists (select from public.visits where shift_id = s.id) and not exists (select from public.helper_visits where shift_id = s.id);
  delete from private.guard_pins where private.long_gone_guard(guard_id);
  delete from public.guards g where private.long_gone_guard(g.id) and not exists (select from public.shifts where guard_id = g.id);
  get diagnostics n = row_count; done := done || jsonb_build_object('guards', n);

  -- Credit nobody has collected is still owed. Only the number goes.
  update public.held_credits set phone = null where phone is not null and held_at < cut;
  get diagnostics n = row_count; done := done || jsonb_build_object('credit_phones', n);

  -- Last, because erasing the rows above has just been copied too.
  delete from public.changes c where c.record in ('visits', 'helper_visits', 'helper_homes', 'helpers', 'guards') and private.copy_goes(c);
  get diagnostics n = row_count; done := done || jsonb_build_object('copies', n);
  update public.changes c set old = c.old - 'phone', new = c.new - 'phone' where c.record in ('sign_ins', 'held_credits') and private.copy_loses_phone(c);
  get diagnostics n = row_count; done := done || jsonb_build_object('copied_phones', n);

  -- Supabase's own list of numbers that signed in: those on no list now, nor in the record of changes since the line above.
  delete from auth.users u where u.phone is not null and u.created_at < cut and not exists (select from public.sign_ins where phone = u.phone)
    and not exists (select from public.changes c where c.record = 'sign_ins' and u.phone in (c.old ->> 'phone', c.new ->> 'phone'));
  get diagnostics n = row_count; done := done || jsonb_build_object('sign_in_accounts', n);
  delete from auth.audit_log_entries where created_at < cut;

  insert into private.erasings (at, erased) values (private.now(), done);
  return done;
end $$;
revoke all on function private.year_ago(), private.long_gone_person(uuid), private.long_gone_guard(uuid), private.copy_goes(public.changes), private.copy_loses_phone(public.changes),
  private.keep_changes(), private.erase_old() from public, anon, authenticated, service_role;

-- 21:30 in the server's time is 3 at night in India. The tests' database has no timer, so they call it themselves.
do $$
begin
  if exists (select from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('erase-after-1-year', '30 21 * * *', 'select private.erase_old()');
  else
    raise warning 'No timer here: private.erase_old() has to be called every night some other way.';
  end if;
end $$;
