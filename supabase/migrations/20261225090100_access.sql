-- Who can read what. The app never writes to a table: it calls the actions in the files after this one.

-- The clock, in one place so that tests can set it. Days are Indian days.
create function private.now() returns timestamptz language sql stable set search_path = '' as $$ select now() $$;
create function private.day(at timestamptz) returns date language sql immutable set search_path = '' as $$ select (at at time zone 'Asia/Kolkata')::date $$;
create function private.today() returns date language sql stable set search_path = '' as $$ select private.day(private.now()) $$;
create function private.month_of(d date) returns date language sql immutable set search_path = '' as $$ select date_trunc('month', d::timestamp)::date $$;

-- Which person, which gate, which flats -------------------------------------

-- The confirmed number is looked up on every request, so a changed number or an ended stay closes access at once.
create function private.my_phone() returns text language sql stable security definer set search_path = '' as $$
  select u.phone from auth.users u where u.id = auth.uid() and u.phone_confirmed_at is not null
$$;

create function private.is_active(p_person uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select from public.residences r where r.person_id = p_person and r.first_day <= private.today() and (r.ended_on is null or r.ended_on > private.today()))
$$;

-- Until the society opens, only its first person can come in.
create function private.my_person() returns uuid language sql stable security definer set search_path = '' as $$
  select s.person_id
  from public.sign_ins s
  join public.societies c on c.id = s.society_id
  join public.society_setup e on e.society_id = s.society_id
  where s.phone = private.my_phone() and s.person_id is not null
    and (c.opened_at is not null or e.first_person = s.person_id)
    and private.is_active(s.person_id)
$$;

create function private.my_society() returns uuid language sql stable security definer set search_path = '' as $$
  select p.society_id from public.people p where p.id = private.my_person()
$$;

create function private.on_committee(p_person uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select from public.committee_members m where m.person_id = p_person and m.first_day <= private.today() and (m.ended_on is null or m.ended_on > private.today()))
$$;

/* The society whose committee this person is on, or null. */
create function private.my_committee() returns uuid language sql stable security definer set search_path = '' as $$
  select p.society_id from public.people p where p.id = private.my_person() and private.on_committee(p.id)
$$;

create function private.my_flats() returns table (flat_id uuid, since date, lives_here boolean) language sql stable security definer set search_path = '' as $$
  select r.flat_id, r.first_day, r.lives_here from public.residences r
  where r.person_id = private.my_person() and r.first_day <= private.today() and (r.ended_on is null or r.ended_on > private.today())
$$;

create function private.in_flat(p_person uuid, p_flat uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select from public.residences r where r.person_id = p_person and r.flat_id = p_flat and r.first_day <= private.today() and (r.ended_on is null or r.ended_on > private.today()))
$$;

/* A record of this person's own flat, made since they moved in. */
create function private.mine(p_flat uuid, p_at timestamptz) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select from private.my_flats() m where m.flat_id = p_flat and private.day(p_at) >= m.since)
$$;

/* The same, but only for someone who lives there: an owner elsewhere does not see a tenant's visitors. */
create function private.mine_at_home(p_flat uuid, p_at timestamptz) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select from private.my_flats() m where m.flat_id = p_flat and m.lives_here and private.day(p_at) >= m.since)
$$;

/* The society whose accounts this person may see. Owners and the committee always, tenants if the society says so, family as the people they live with. */
create function private.my_accounts() returns uuid language sql stable security definer set search_path = '' as $$
  select s.society_id from public.society_settings s
  where s.society_id = private.my_society() and (
    private.on_committee(private.my_person())
    or exists (
      select from public.residences r
      where r.person_id = private.my_person() and private.in_flat(r.person_id, r.flat_id) and r.ended_on is null and (
        r.kind = 'owner'
        or (r.kind = 'tenant' and s.tenants_see_accounts)
        or (r.kind = 'family' and r.lives_here and (
          s.tenants_see_accounts
          or exists (select from public.residences o where o.flat_id = r.flat_id and o.kind = 'owner' and o.lives_here and private.in_flat(o.person_id, o.flat_id))
        ))
      )
    )
  )
$$;

create function private.my_gate() returns uuid language sql stable security definer set search_path = '' as $$
  select s.gate_id from public.sign_ins s join public.societies c on c.id = s.society_id
  where s.phone = private.my_phone() and s.gate_id is not null and c.opened_at is not null
$$;

create function private.gate_society() returns uuid language sql stable security definer set search_path = '' as $$
  select g.society_id from public.gates g where g.id = private.my_gate()
$$;

create function private.my_shift() returns uuid language sql stable security definer set search_path = '' as $$
  select h.id from public.shifts h where h.gate_id = private.my_gate() and h.ended_at is null
$$;

-- Policies run as the person asking, so they need to be able to call these.
grant usage on schema private to authenticated;
grant execute on function private.now(), private.day(timestamptz), private.today(), private.my_person(), private.my_society(), private.my_committee(), private.my_flats(),
  private.mine(uuid, timestamptz), private.mine_at_home(uuid, timestamptz), private.my_accounts(), private.my_gate(), private.gate_society(), private.my_shift() to authenticated;

-- Reading --------------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array['societies', 'flats', 'people', 'gates', 'sign_ins', 'residences', 'committee_members', 'committee_asks', 'guards', 'shifts', 'society_settings', 'society_setup', 'upi_changes',
    'earlier_dues', 'bills', 'payments', 'receipts', 'held_credits', 'reminders', 'expenses', 'statements', 'guest_codes', 'visits', 'problems', 'problem_steps', 'notices', 'notice_reads',
    'hall_bookings', 'safety_items', 'changes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated, service_role', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;

create policy "own society" on public.societies for select to authenticated using (id in ((select private.my_society()), (select private.gate_society())));
create policy "own flat, all for committee and gate" on public.flats for select to authenticated using (
  society_id in ((select private.my_committee()), (select private.gate_society())) or id in (select flat_id from private.my_flats()));
create policy "own flat, committee" on public.residences for select to authenticated using (
  society_id = (select private.my_committee()) or flat_id in (select flat_id from private.my_flats()) and ended_on is null);
create policy "own society" on public.committee_members for select to authenticated using (society_id = (select private.my_society()));
-- Names only. Flatmates and committee names for residents, everyone for the committee. The rules of the two tables above apply inside.
create policy "names a person needs" on public.people for select to authenticated using (
  society_id = (select private.my_committee()) or id = (select private.my_person())
  or id in (select person_id from public.residences) or id in (select person_id from public.committee_members));
create policy "own number, all for committee" on public.sign_ins for select to authenticated using (
  society_id = (select private.my_committee()) or person_id = (select private.my_person()) or gate_id = (select private.my_gate()));
create policy "own gate, committee" on public.gates for select to authenticated using (society_id = (select private.my_committee()) or id = (select private.my_gate()));
create policy "shift list, committee" on public.guards for select to authenticated using (
  society_id = (select private.my_committee()) or (society_id = (select private.gate_society()) and ended_on is null));
create policy "own gate, committee" on public.shifts for select to authenticated using (society_id = (select private.my_committee()) or gate_id = (select private.my_gate()));

create policy "own society" on public.society_settings for select to authenticated using (society_id = (select private.my_society()));
create policy "committee" on public.society_setup for select to authenticated using (society_id = (select private.my_committee()));
create policy "committee" on public.committee_asks for select to authenticated using (society_id = (select private.my_committee()));
create policy "committee" on public.upi_changes for select to authenticated using (society_id = (select private.my_committee()));
create policy "committee" on public.earlier_dues for select to authenticated using (society_id = (select private.my_committee()));
create policy "committee" on public.held_credits for select to authenticated using (society_id = (select private.my_committee()));
create policy "committee" on public.reminders for select to authenticated using (society_id = (select private.my_committee()));

create policy "own flat, committee" on public.bills for select to authenticated using (society_id = (select private.my_committee()) or private.mine(flat_id, sent_at));
create policy "own flat, committee" on public.payments for select to authenticated using (society_id = (select private.my_committee()) or private.mine(flat_id, reported_at));
create policy "own flat, committee" on public.receipts for select to authenticated using (society_id = (select private.my_committee()) or private.mine(flat_id, given_at));
create policy "accounts" on public.expenses for select to authenticated using (society_id = (select private.my_accounts()));
create policy "accounts" on public.statements for select to authenticated using (society_id = (select private.my_accounts()));

create policy "home" on public.guest_codes for select to authenticated using (private.mine_at_home(flat_id, made_at));
-- The committee is not here on purpose: it gets daily counts, from visit_counts().
create policy "home, gate on shift" on public.visits for select to authenticated using (
  (logged_at > private.now() - interval '90 days' and private.mine_at_home(flat_id, logged_at))
  or (society_id = (select private.gate_society()) and (select private.my_shift()) is not null
    and (logged_at > private.now() - interval '24 hours' or (answer = 'in' and left_at is null))));

create policy "own flat, committee" on public.problems for select to authenticated using (society_id = (select private.my_committee()) or private.mine(flat_id, reported_at));
create policy "as the problem" on public.problem_steps for select to authenticated using (problem_id in (select id from public.problems));
create policy "own society" on public.notices for select to authenticated using (
  society_id = (select private.my_society()) and (taken_down_at is null or society_id = (select private.my_committee())));
create policy "own" on public.notice_reads for select to authenticated using (person_id = (select private.my_person()));
create policy "own flat, committee" on public.hall_bookings for select to authenticated using (society_id = (select private.my_committee()) or private.mine(flat_id, asked_at));
create policy "own society" on public.safety_items for select to authenticated using (society_id = (select private.my_society()) and removed_at is null);
-- Changes to visits are recorded too, but the committee may not see visits.
create policy "committee, except visits" on public.changes for select to authenticated using (society_id = (select private.my_committee()) and record <> 'visits');

-- Record of changes ----------------------------------------------------------

create function private.log_change() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
begin
  insert into public.changes (society_id, at, person_id, gate_id, record, action, old, new)
  values ((coalesce(n, o) ->> case when tg_table_name = 'societies' then 'id' else 'society_id' end)::uuid, private.now(), private.my_person(), private.my_gate(), tg_table_name, lower(tg_op), o, n);
  return null;
end $$;

create function private.refuse_change() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'never_changes'; end $$;

do $$
declare t text;
begin
  foreach t in array array['societies', 'flats', 'people', 'gates', 'sign_ins', 'residences', 'committee_members', 'committee_asks', 'guards', 'society_settings', 'society_setup', 'upi_changes',
    'earlier_dues', 'bills', 'payments', 'receipts', 'held_credits', 'expenses', 'statements', 'visits', 'notices', 'hall_bookings', 'safety_items'] loop
    execute format('create trigger log_change after insert or update or delete on public.%I for each row execute function private.log_change()', t);
  end loop;
  -- For everyone, the server's master key included.
  foreach t in array array['receipts', 'statements', 'changes'] loop
    execute format('create trigger never_changes before update or delete on public.%I for each row execute function private.refuse_change()', t);
    execute format('create trigger never_emptied before truncate on public.%I for each statement execute function private.refuse_change()', t);
  end loop;
end $$;

-- Used by every action -------------------------------------------------------

/* Each refusal is one short code. The app turns it into words. */
create function private.refuse(p_code text) returns void language plpgsql set search_path = '' as $$
begin raise exception using message = p_code, errcode = 'P0001'; end $$;

create function private.need(p_ok boolean, p_code text) returns void language plpgsql set search_path = '' as $$
begin if p_ok is not true then perform private.refuse(p_code); end if; end $$;

/* One change to a society's money or people at a time. */
create function private.lock(p_society uuid) returns void language plpgsql set search_path = '' as $$
begin perform 1 from public.society_settings where society_id = p_society for update; end $$;

/* The caller's society, for a committee member. Everyone else is refused. */
create function private.committee() returns uuid language plpgsql set search_path = '' as $$
declare s uuid := private.my_committee();
begin
  perform private.need(s is not null, 'not_allowed');
  perform private.lock(s);
  return s;
end $$;
