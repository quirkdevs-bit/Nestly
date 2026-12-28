-- What the security review of 28 December 2026 found: who may be let into a home, lost phones, a committee that could get stuck, and limits.

-- Signing in ------------------------------------------------------------------

/* As before, and only while this sign-in stands and was made with a code sent to the phone.
   Signing a phone out therefore closes it at once, and a password set by whoever held an unlocked phone opens nothing. */
create or replace function private.my_phone() returns text language sql stable security definer set search_path = '' as $$
  select u.phone from auth.users u where u.id = auth.uid() and u.phone_confirmed_at is not null
    and exists (select from auth.sessions s join auth.mfa_amr_claims m on m.session_id = s.id
      where s.id = (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id')::uuid and s.user_id = u.id and m.authentication_method = 'otp')
$$;

create function private.end_sign_ins(p_phone text) returns void language sql security definer set search_path = '' as $$
  delete from auth.sessions s using auth.users u where u.id = s.user_id and u.phone = p_phone
    and s.id is distinct from (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id')::uuid
$$;

/* A lost phone. Without a person: this person's own other phones. With one: all of theirs, by the committee. The number still works, so they can sign in again. */
create function public.sign_out_phones(p_person uuid default null) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.my_person(); who uuid := coalesce(p_person, me); s uuid := private.my_society();
begin
  perform private.need(me is not null, 'not_allowed');
  if who <> me then
    s := private.committee();
    perform private.need_person(s, who);
  end if;
  perform private.end_sign_ins(i.phone) from public.sign_ins i where i.person_id = who;
  delete from private.alert_phones where person_id = who; -- The phone in their hand asks again when the app opens.
  insert into public.changes (society_id, at, person_id, record, action, new) values (s, private.now(), me, 'sign_ins', 'signed out', jsonb_build_object('person_id', who));
end $$;

/* The gate phone. Its shift ends too. */
create function public.sign_out_gate(p_gate uuid) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin
  perform private.need(exists (select from public.gates where id = p_gate and society_id = s), 'no_such_gate');
  perform private.end_sign_ins(i.phone) from public.sign_ins i where i.gate_id = p_gate;
  update public.shifts set ended_at = private.now() where gate_id = p_gate and ended_at is null;
  insert into public.changes (society_id, at, person_id, record, action, new) values (s, private.now(), private.my_person(), 'sign_ins', 'signed out', jsonb_build_object('gate_id', p_gate));
end $$;

-- A second yes ----------------------------------------------------------------

/* Whoever is on a home's list, or holds a number on it, sees who visits that home and may let people in. So once a society is open, one member asks and a second one, from another flat, agrees.
   home: someone new, or another flat for someone on the list. phone: a new number for a person. gate: a new number for a gate phone.
   The number and the name are kept only while it waits. Who asked and who answered stays for a year. */
create table public.list_asks (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies,
  what text not null check (what in ('home', 'phone', 'gate')),
  person_id uuid,
  gate_id uuid,
  name text check (name <> '' and length(name) <= 60),
  phone text check (phone ~ '^[6-9][0-9]{9}$'),
  flat_id uuid,
  kind text check (kind in ('owner', 'tenant', 'family')),
  lives_here boolean,
  committee boolean not null default false,
  asked_by uuid not null,
  asked_at timestamptz not null,
  state text not null default 'waiting' check (state in ('waiting', 'agreed', 'refused', 'withdrawn')),
  answered_by uuid,
  answered_at timestamptz,
  check (case what when 'home' then flat_id is not null and kind is not null and lives_here is not null and gate_id is null
    when 'phone' then person_id is not null and gate_id is null and flat_id is null else gate_id is not null and person_id is null and flat_id is null end),
  check (state <> 'waiting' or (case when what = 'home' and person_id is not null then phone is null else phone is not null end) and (what <> 'home' or person_id is not null or name is not null)),
  foreign key (person_id, society_id) references public.people (id, society_id),
  foreign key (gate_id, society_id) references public.gates (id, society_id),
  foreign key (flat_id, society_id) references public.flats (id, society_id),
  foreign key (asked_by, society_id) references public.people (id, society_id),
  foreign key (answered_by, society_id) references public.people (id, society_id)
);
create unique index list_asks_one_number on public.list_asks (phone) where state = 'waiting';
create unique index list_asks_one_home on public.list_asks (person_id, flat_id) where state = 'waiting' and what = 'home';
create unique index list_asks_one_change on public.list_asks (coalesce(person_id, gate_id)) where state = 'waiting' and what <> 'home';
create index on public.list_asks (society_id) where state = 'waiting';
alter table public.list_asks enable row level security;
revoke all on public.list_asks from anon, authenticated, service_role;
grant select on public.list_asks to authenticated;
create policy "committee" on public.list_asks for select to authenticated using (society_id = (select private.my_committee()));

/* Ends requests about this person, and those they made themselves if they are leaving the committee. */
create or replace function private.withdraw_asks(p_person uuid, p_own boolean) returns void language sql security definer set search_path = '' as $$
  update public.committee_asks set state = 'withdrawn', answered_by = private.my_person(), answered_at = private.now()
    where state = 'waiting' and (person_id = p_person or p_own and asked_by = p_person);
  update public.list_asks set state = 'withdrawn', answered_by = private.my_person(), answered_at = private.now(), name = null, phone = null
    where state = 'waiting' and (person_id = p_person or p_own and asked_by = p_person)
$$;

create function private.put_on_list(s uuid, p_name text, p_phone text, p_flat uuid, p_kind text, p_lives_here boolean) returns uuid language plpgsql security definer set search_path = '' as $$
declare who uuid;
begin
  perform private.need_new_phone(p_phone);
  insert into public.people (society_id, name) values (s, trim(p_name)) returning id into who;
  insert into public.sign_ins (phone, society_id, person_id) values ('91' || p_phone, s, who);
  insert into public.residences (society_id, person_id, flat_id, kind, lives_here, first_day) values (s, who, p_flat, p_kind, p_lives_here, private.today());
  return who;
end $$;

/* During setup: added at once, and their id comes back. Once open: a request, and nothing comes back. Asking for the same again is asking once. */
create or replace function public.add_person(p_name text, p_phone text, p_flat uuid, p_kind text, p_lives_here boolean, p_committee boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee(); who uuid;
begin
  perform private.need_flat(s, p_flat);
  perform private.need_new_phone(p_phone);
  if private.is_open(s) then
    if exists (select from public.list_asks where society_id = s and state = 'waiting' and what = 'home' and phone = p_phone and flat_id = p_flat and name = trim(p_name)) then return null; end if;
    perform private.need(not exists (select from public.list_asks where state = 'waiting' and phone = p_phone), 'phone_taken');
    insert into public.list_asks (society_id, what, name, phone, flat_id, kind, lives_here, committee, asked_by, asked_at)
      values (s, 'home', trim(p_name), p_phone, p_flat, p_kind, p_lives_here, coalesce(p_committee, false), private.my_person(), private.now());
    return null;
  end if;
  who := private.put_on_list(s, p_name, p_phone, p_flat, p_kind, p_lives_here);
  if p_committee then perform private.ask_to_join(s, who); end if;
  perform private.people_changed(s);
  return who;
end $$;

create or replace function public.add_home(p_person uuid, p_flat uuid, p_kind text, p_lives_here boolean) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin
  perform private.need_person(s, p_person);
  perform private.need_flat(s, p_flat);
  perform private.need(not private.in_flat(p_person, p_flat), 'already_there');
  if private.is_open(s) then
    insert into public.list_asks (society_id, what, person_id, flat_id, kind, lives_here, asked_by, asked_at)
      values (s, 'home', p_person, p_flat, p_kind, p_lives_here, private.my_person(), private.now()) on conflict (person_id, flat_id) where state = 'waiting' and what = 'home' do nothing;
    return;
  end if;
  insert into public.residences (society_id, person_id, flat_id, kind, lives_here, first_day) values (s, p_person, p_flat, p_kind, p_lives_here, private.today());
  perform private.people_changed(s);
end $$;

create function private.move_number(s uuid, p_person uuid, p_phone text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_new_phone(p_phone);
  perform private.withdraw_asks(p_person, false);
  update public.sign_ins set phone = '91' || p_phone where person_id = p_person;
  perform private.people_changed(s);
end $$;

/* A member's own number changes at once, and so does anyone's during setup. Anybody else's is a request. Nobody changes another committee member's. */
create or replace function public.change_phone(p_person uuid, p_phone text) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin
  perform private.need_person(s, p_person);
  perform private.need(not private.is_open(s) or p_person = private.my_person() or not private.on_committee(p_person), 'on_committee');
  if private.is_open(s) and p_person <> private.my_person() then
    perform private.ask_number(s, 'phone', p_person, null, p_phone);
  else
    perform private.move_number(s, p_person, p_phone);
  end if;
end $$;

/* One request for each phone: a new one takes the place of the last. */
create function private.ask_number(s uuid, p_what text, p_person uuid, p_gate uuid, p_phone text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_new_phone(p_phone);
  if exists (select from public.list_asks where state = 'waiting' and what = p_what and coalesce(person_id, gate_id) = coalesce(p_person, p_gate) and phone = p_phone) then return; end if;
  perform private.need(not exists (select from public.list_asks where state = 'waiting' and phone = p_phone), 'phone_taken');
  update public.list_asks set state = 'withdrawn', answered_by = private.my_person(), answered_at = private.now(), phone = null
    where state = 'waiting' and what = p_what and coalesce(person_id, gate_id) = coalesce(p_person, p_gate);
  insert into public.list_asks (society_id, what, person_id, gate_id, phone, asked_by, asked_at) values (s, p_what, p_person, p_gate, p_phone, private.my_person(), private.now());
end $$;

/* The gate phone gets another number, for example because it was lost. */
create function public.change_gate_phone(p_gate uuid, p_phone text) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin
  perform private.need(exists (select from public.gates where id = p_gate and society_id = s), 'no_such_gate');
  if private.is_open(s) then
    perform private.ask_number(s, 'gate', null, p_gate, p_phone);
  else
    perform private.need_new_phone(p_phone);
    update public.sign_ins set phone = '91' || p_phone where gate_id = p_gate;
  end if;
end $$;

/* Never by the member who asked, or anyone in their flat. What was true when it was asked is looked at again. */
create function public.answer_list(p_ask uuid, p_yes boolean) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee(); a public.list_asks; who uuid;
begin
  select * into a from public.list_asks where id = p_ask and society_id = s and state = 'waiting' for update;
  perform private.need(found, 'already_answered');
  perform private.need(a.asked_by <> private.my_person() and not private.shares_flat(a.asked_by, private.my_person()), 'needs_another_flat');
  update public.list_asks set state = case when p_yes then 'agreed' else 'refused' end, answered_by = private.my_person(), answered_at = private.now(), name = null, phone = null where id = a.id;
  if p_yes is not true then return; end if;
  if a.what = 'gate' then
    perform private.need_new_phone(a.phone);
    update public.shifts set ended_at = private.now() where gate_id = a.gate_id and ended_at is null;
    update public.sign_ins set phone = '91' || a.phone where gate_id = a.gate_id;
  elsif a.what = 'phone' then
    perform private.need(not private.on_committee(a.person_id), 'on_committee');
    perform private.move_number(s, a.person_id, a.phone);
  elsif a.person_id is not null then
    perform private.need(not private.in_flat(a.person_id, a.flat_id), 'already_there');
    insert into public.residences (society_id, person_id, flat_id, kind, lives_here, first_day) values (s, a.person_id, a.flat_id, a.kind, a.lives_here, private.today());
  else
    who := private.put_on_list(s, a.name, a.phone, a.flat_id, a.kind, a.lives_here);
    -- Joining the committee is a question of its own.
    if a.committee then insert into public.committee_asks (society_id, person_id, asked_by, asked_at) values (s, who, a.asked_by, private.now()); end if;
  end if;
end $$;

/* Any member, as nobody gains anything by it. */
create function public.take_back_list(p_ask uuid) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin
  update public.list_asks set state = 'withdrawn', answered_by = private.my_person(), answered_at = private.now(), name = null, phone = null where id = p_ask and society_id = s and state = 'waiting';
  perform private.need(found, 'already_answered');
end $$;

-- A committee that can always answer ---------------------------------------------

/* Two members who share no flat. With fewer, nobody could agree to a new member, person or UPI ID. */
create function private.two_can_agree(s uuid) returns boolean language sql stable security definer set search_path = '' as $$
  with m as (select person_id as p from public.committee_members where society_id = s and ended_on is null and private.is_active(person_id))
  select exists (select from m a join m b on a.p < b.p and not private.shares_flat(a.p, b.p))
$$;

/* Asked once a member has left. During setup the first person stays, so one is enough. */
create function private.need_committee(s uuid) returns void language plpgsql set search_path = '' as $$
begin perform private.need(case when private.is_open(s) then private.two_can_agree(s) else private.committee_size(s) > 0 end, 'last_committee_member'); end $$;

create or replace function public.set_committee(p_person uuid, p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin
  perform private.need_person(s, p_person);
  if not p_on then perform private.withdraw_asks(p_person, true); end if;
  if p_on = private.on_committee(p_person) then return; end if;
  if p_on then
    perform private.ask_to_join(s, p_person);
  else
    perform private.need(not exists (select from public.society_setup e join public.societies c on c.id = e.society_id where c.id = s and c.opened_at is null and e.first_person = p_person), 'first_person_stays');
    update public.committee_members set ended_on = private.today() where person_id = p_person and ended_on is null;
    perform private.need_committee(s);
  end if;
  perform private.people_changed(s);
end $$;

create or replace function public.end_person(p_person uuid) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee(); member boolean := private.on_committee(p_person);
begin
  perform private.need_person(s, p_person);
  perform private.need(not exists (select from public.society_setup e join public.societies c on c.id = e.society_id where c.id = s and c.opened_at is null and e.first_person = p_person), 'first_person_stays');
  update public.committee_members set ended_on = private.today() where person_id = p_person and ended_on is null;
  update public.residences set ended_on = private.today() where person_id = p_person and ended_on is null;
  if member then perform private.need_committee(s); end if;
  perform private.hold_credit(r.flat_id, private.today()) from public.residences r where r.person_id = p_person and r.ended_on = private.today();
  perform private.withdraw_asks(p_person, true);
  update public.move_outs set closed_at = private.now(), closed_by = private.my_person() where person_id = p_person and cancelled_at is null and closed_at is null;
  delete from public.sign_ins where person_id = p_person;
  perform private.people_changed(s);
end $$;

/* One home of someone who may have more. With no other, everything ends, as in end_person. */
create or replace function private.end_home(p_person uuid, p_flat uuid) returns void language plpgsql set search_path = '' as $$
begin
  if exists (select from public.residences where person_id = p_person and flat_id <> p_flat and ended_on is null) then
    update public.residences set ended_on = private.today() where person_id = p_person and flat_id = p_flat and ended_on is null;
    if private.on_committee(p_person) then perform private.need_committee((select society_id from public.people where id = p_person)); end if;
    perform private.hold_credit(p_flat, private.today());
  else
    perform public.end_person(p_person);
  end if;
end $$;

-- Limits ----------------------------------------------------------------------

-- As long as the app lets anyone type. Without these, one phone could fill the database.
alter table public.people add check (length(name) <= 60);
alter table public.guards add check (length(name) <= 60);
alter table public.visits add check (length(name) <= 60);
alter table public.guest_codes add check (length(name) <= 60);
alter table public.payments add check (length(reference) <= 60);
alter table public.problems add check (length(words) <= 300);
alter table public.expenses add check (length(words) <= 300);
alter table public.statements add check (length(other_words) <= 300);
alter table public.safety_items add check (length(place) <= 60);

create or replace function public.report_problem(p_flat uuid, p_kind text, p_place text, p_words text, p_photo text default null) returns uuid language plpgsql security definer set search_path = '' as $$
declare s uuid := private.my_society(); p uuid;
begin
  perform private.need(exists (select from private.my_flats() where flat_id = p_flat), 'not_allowed');
  perform private.lock(s);
  perform private.need((select count(*) < 20 from public.problems where flat_id = p_flat and private.day(reported_at) = private.today()), 'too_many');
  perform private.need(p_photo is null or exists (select from storage.objects where bucket_id = 'problems' and name = p_photo and name like s::text || '/' || p_flat::text || '/%'), 'no_photo');
  insert into public.problems (society_id, flat_id, reported_by, reported_at, kind, place, words, photo)
    values (s, p_flat, private.my_person(), private.now(), p_kind, p_place, trim(coalesce(p_words, '')), p_photo) returning id into p;
  insert into public.problem_steps (society_id, problem_id, state, by_person, at) values (s, p, 'new', private.my_person(), private.now());
  return p;
end $$;

/* A flat's photos of problems, or a society's bills: how many of the last 24 hours are in this folder already. More than the reports allow, as some are sent twice. */
create function private.room_for_photo(p_bucket text, p_folder text, p_most int) returns boolean language sql stable security definer set search_path = '' as $$
  select count(*) < p_most from storage.objects where bucket_id = p_bucket and name like p_folder || '/%' and created_at > now() - interval '24 hours'
$$;
grant execute on function private.room_for_photo(text, text, int) to authenticated;
alter policy "committee adds bills" on storage.objects
  with check (bucket_id = 'bills' and (storage.foldername(name))[1] = (select private.my_committee())::text and private.room_for_photo('bills', (storage.foldername(name))[1], 100));
alter policy "a flat adds photos of its problems" on storage.objects
  with check (bucket_id = 'problems' and (storage.foldername(name))[1] = (select private.my_society())::text and (storage.foldername(name))[2] in (select flat_id::text from private.my_flats())
    and private.room_for_photo('problems', (storage.foldername(name))[1] || '/' || (storage.foldername(name))[2], 40));

/* As before, and a flat holds at most 3 times that are still to come. */
create or replace function public.ask_for_hall(p_flat uuid, p_day date, p_part text, p_reason text) returns uuid language plpgsql security definer set search_path = '' as $$
declare s uuid := private.my_society(); b uuid;
begin
  perform private.need(exists (select from private.my_flats() where flat_id = p_flat), 'not_allowed');
  perform private.lock(s);
  perform private.need((select hall_on from public.society_settings where society_id = s), 'not_turned_on');
  perform private.need(p_day >= private.today() and p_day < (private.month_of(private.today()) + interval '3 months')::date, 'wrong_day');
  perform private.need(not exists (select from public.hall_bookings where society_id = s and day = p_day and state in ('asked', 'booked') and (part = p_part or 'whole' in (part, p_part))), 'taken');
  perform private.need((select count(*) < 3 from public.hall_bookings where flat_id = p_flat and day >= private.today() and state in ('asked', 'booked')), 'too_many');
  insert into public.hall_bookings (society_id, flat_id, asked_by, asked_at, day, part, reason, charge)
    select s, p_flat, private.my_person(), private.now(), p_day, p_part, p_reason, hall_charge from public.society_settings where society_id = s returning id into b;
  return b;
end $$;

-- The gate --------------------------------------------------------------------

/* As before, but nobody answers a visitor who came more than a day ago. */
create or replace function public.answer_visit(p_visit uuid, p_let_in boolean) returns text language plpgsql security definer set search_path = '' as $$
declare v public.visits;
begin
  select * into v from public.visits where id = p_visit and private.mine_at_home(flat_id, logged_at) for update;
  perform private.need(found, 'not_allowed');
  if v.answer is not null then return v.answer; end if;
  perform private.need(v.logged_at > private.now() - interval '24 hours', 'too_late');
  update public.visits set answer = case when p_let_in then 'in' else 'out' end, answered_how = 'app', answered_by = private.my_person(), answered_at = private.now() where id = v.id;
  return case when p_let_in then 'in' else 'out' end;
end $$;

create or replace function public.leave_at_gate(p_visit uuid) returns text language plpgsql security definer set search_path = '' as $$
declare v public.visits;
begin
  select * into v from public.visits where id = p_visit and private.mine_at_home(flat_id, logged_at) for update;
  perform private.need(found, 'not_allowed');
  if v.answer is not null then return v.answer; end if;
  perform private.need(v.logged_at > private.now() - interval '24 hours', 'too_late');
  perform private.need(v.reason = 'Delivery', 'not_a_delivery');
  update public.visits set answer = 'gate', answered_how = 'app', answered_by = private.my_person(), answered_at = private.now() where id = v.id;
  return 'gate';
end $$;

/* As before, but only once the flat has had its minute to answer in the app. */
create or replace function public.number_to_call(p_visit uuid) returns table (name text, phone text) language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare h public.shifts := private.guard();
begin
  return query select p.name, right(i.phone, 10)
    from public.visits v join public.residences r on r.flat_id = v.flat_id and r.lives_here and r.ended_on is null join public.people p on p.id = r.person_id join public.sign_ins i on i.person_id = p.id
    where v.id = p_visit and v.society_id = h.society_id and v.answer is null and v.logged_at > private.now() - interval '1 hour' and v.logged_at <= private.now() - interval '55 seconds'
    order by r.kind = 'family', r.first_day, p.id limit 1;
end $$;

-- Erasing after 1 year, as before and with these requests ---------------------------

create or replace function private.erase_old() returns jsonb language plpgsql set search_path = '' as $$
declare cut timestamptz := private.year_ago(); done jsonb := '{}'; n bigint;
begin
  perform 1 from public.society_settings order by society_id for update; -- As private.lock, for every society.

  delete from public.visits where logged_at < cut;
  get diagnostics n = row_count; done := done || jsonb_build_object('visits', n);
  delete from public.guest_codes g where g.day < private.day(cut) and not exists (select from public.visits where code_id = g.id);
  get diagnostics n = row_count; done := done || jsonb_build_object('guest_codes', n);
  delete from public.expected_visits where made_at < cut;
  get diagnostics n = row_count; done := done || jsonb_build_object('expected_visits', n);

  delete from public.move_outs where coalesce(closed_at, cancelled_at, asked_at) < cut;
  get diagnostics n = row_count; done := done || jsonb_build_object('move_outs', n);

  -- Requests about people and numbers. Those still waiting too: nobody answers after a year.
  delete from public.list_asks where coalesce(answered_at, asked_at) < cut;
  get diagnostics n = row_count; done := done || jsonb_build_object('list_asks', n);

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
  delete from public.changes c where c.record in ('visits', 'expected_visits', 'helper_visits', 'helper_homes', 'helpers', 'move_outs', 'guards') and private.copy_goes(c);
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

revoke all on function private.end_sign_ins(text), private.put_on_list(uuid, text, text, uuid, text, boolean), private.move_number(uuid, uuid, text), private.ask_number(uuid, text, uuid, uuid, text),
  private.two_can_agree(uuid), private.need_committee(uuid) from public, anon, authenticated, service_role;
revoke execute on function private.room_for_photo(text, text, int) from public, anon, service_role;
revoke execute on function public.sign_out_phones(uuid), public.sign_out_gate(uuid), public.change_gate_phone(uuid, text), public.answer_list(uuid, boolean), public.take_back_list(uuid) from public, anon, authenticated, service_role;
grant execute on function public.sign_out_phones(uuid), public.sign_out_gate(uuid), public.change_gate_phone(uuid, text), public.answer_list(uuid, boolean), public.take_back_list(uuid) to authenticated;
