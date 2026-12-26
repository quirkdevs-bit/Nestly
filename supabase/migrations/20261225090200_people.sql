-- Setting up a society, and who belongs to it.

/* The Nestly team's import, before the society opens. Only the server's own key can call it.
   Flats are named like "A-101". Phones are ten digits. Amounts are paise. */
create function public.hand_over_society(p jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  s uuid; x jsonb; who uuid; home uuid; first uuid;
begin
  insert into public.societies (name) values (trim(p ->> 'name')) returning id into s;
  insert into public.society_settings (society_id, monthly_amount) values (s, (p ->> 'monthly_amount')::bigint);
  insert into private.salts values (s, encode(extensions.gen_random_bytes(16), 'hex'));
  for x in select * from jsonb_array_elements(p -> 'flats') loop
    insert into public.flats (society_id, block, number) values (s, split_part(x #>> '{}', '-', 1), split_part(x #>> '{}', '-', 2)::int);
  end loop;
  for x in select * from jsonb_array_elements(p -> 'people') loop
    select id into home from public.flats where society_id = s and name = x ->> 'flat';
    perform private.need(home is not null, 'no_such_flat');
    insert into public.people (society_id, name) values (s, trim(x ->> 'name')) returning id into who;
    insert into public.sign_ins (phone, society_id, person_id) values ('91' || (x ->> 'phone'), s, who);
    insert into public.residences (society_id, person_id, flat_id, kind, lives_here, first_day)
      values (s, who, home, x ->> 'kind', coalesce((x ->> 'lives_here')::boolean, true), private.today());
    if x ->> 'phone' = p ->> 'first_phone' then first := who; end if;
  end loop;
  perform private.need(first is not null, 'no_first_person');
  insert into public.society_setup (society_id, first_person) values (s, first);
  insert into public.committee_members (society_id, person_id, first_day) values (s, first, private.today());
  for x in select * from jsonb_array_elements(coalesce(p -> 'gates', '[]')) loop
    insert into public.gates (society_id, number) values (s, (x ->> 'number')::int) returning id into who;
    insert into public.sign_ins (phone, society_id, gate_id) values ('91' || (x ->> 'phone'), s, who);
  end loop;
  for x in select * from jsonb_array_elements(coalesce(p -> 'earlier_dues', '[]')) loop
    select id into home from public.flats where society_id = s and name = x ->> 'flat';
    perform private.need(home is not null, 'no_such_flat');
    insert into public.earlier_dues (flat_id, society_id, amount) values (home, s, (x ->> 'amount')::bigint);
  end loop;
  return s;
end $$;

create function private.shares_flat(a uuid, b uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select from public.residences r where r.person_id = a and private.in_flat(a, r.flat_id) and private.in_flat(b, r.flat_id))
$$;

create function private.committee_size(s uuid) returns bigint language sql stable security definer set search_path = '' as $$
  select count(*) from public.committee_members m where m.society_id = s and private.on_committee(m.person_id) and m.ended_on is null and private.is_active(m.person_id)
$$;

/* A person of this society who still belongs to it. */
create function private.need_person(s uuid, p_person uuid) returns void language plpgsql set search_path = '' as $$
begin perform private.need(exists (select from public.people where id = p_person and society_id = s) and private.is_active(p_person), 'no_such_person'); end $$;

create function private.need_flat(s uuid, p_flat uuid) returns void language plpgsql set search_path = '' as $$
begin perform private.need(exists (select from public.flats where id = p_flat and society_id = s), 'no_such_flat'); end $$;

/* The list must be checked again after any change made before the society opens. */
create function private.people_changed(s uuid) returns void language sql security definer set search_path = '' as $$
  update public.society_setup e set people_checked = false where e.society_id = s and e.people_checked and exists (select from public.societies c where c.id = s and c.opened_at is null)
$$;

create function private.need_new_phone(p_phone text) returns void language plpgsql set search_path = '' as $$
begin
  perform private.need(p_phone ~ '^[6-9][0-9]{9}$', 'wrong_phone');
  perform private.need(not exists (select from public.sign_ins where phone = '91' || p_phone), 'phone_taken');
end $$;

create function public.confirm_flats() returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin update public.society_setup set flats_checked = true where society_id = s; end $$;

create function public.confirm_people() returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin update public.society_setup set people_checked = true where society_id = s; end $$;

/* Money needs two pairs of eyes, so a society opens with committee members from at least two flats. */
create function public.open_society() returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin
  perform private.need((select flats_checked and people_checked from public.society_setup where society_id = s), 'not_checked');
  perform private.need(exists (select from public.upi_changes where society_id = s and state in ('waiting', 'confirmed')), 'no_upi');
  perform private.need((select count(distinct r.flat_id) >= 2 and count(distinct m.person_id) >= 2 from public.committee_members m join public.residences r on r.person_id = m.person_id and r.ended_on is null
    where m.society_id = s and m.ended_on is null), 'needs_two_flats');
  update public.societies set opened_at = private.now() where id = s and opened_at is null;
end $$;

create function private.is_open(s uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select opened_at is not null from public.societies where id = s
$$;

/* During setup the first person chooses the committee. After that a second member has to agree, or one person could answer their own requests under another name. */
create function private.ask_to_join(s uuid, p_person uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if private.is_open(s) then
    insert into public.committee_asks (society_id, person_id, asked_by, asked_at) values (s, p_person, private.my_person(), private.now()) on conflict (person_id) where state = 'waiting' do nothing;
  else
    insert into public.committee_members (society_id, person_id, first_day) values (s, p_person, private.today());
  end if;
end $$;

/* Ends what waits for a yes: requests about this person, and those they made themselves if they are leaving the committee. */
create function private.withdraw_asks(p_person uuid, p_own boolean) returns void language sql security definer set search_path = '' as $$
  update public.committee_asks set state = 'withdrawn', answered_by = private.my_person(), answered_at = private.now()
    where state = 'waiting' and (person_id = p_person or p_own and asked_by = p_person)
$$;

create function public.answer_committee(p_ask uuid, p_yes boolean) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee(); a public.committee_asks;
begin
  select * into a from public.committee_asks where id = p_ask and society_id = s and state = 'waiting';
  perform private.need(found, 'already_answered');
  perform private.need(a.asked_by <> private.my_person() and not private.shares_flat(a.asked_by, private.my_person()), 'needs_another_flat');
  update public.committee_asks set state = case when p_yes then 'agreed' else 'refused' end, answered_by = private.my_person(), answered_at = private.now() where id = a.id;
  if p_yes then insert into public.committee_members (society_id, person_id, first_day) values (s, a.person_id, private.today()); end if;
end $$;

create function public.add_person(p_name text, p_phone text, p_flat uuid, p_kind text, p_lives_here boolean, p_committee boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee(); who uuid;
begin
  perform private.need_flat(s, p_flat);
  perform private.need_new_phone(p_phone);
  insert into public.people (society_id, name) values (s, trim(p_name)) returning id into who;
  insert into public.sign_ins (phone, society_id, person_id) values ('91' || p_phone, s, who);
  insert into public.residences (society_id, person_id, flat_id, kind, lives_here, first_day) values (s, who, p_flat, p_kind, p_lives_here, private.today());
  if p_committee then perform private.ask_to_join(s, who); end if;
  perform private.people_changed(s);
  return who;
end $$;

/* Another flat for someone already on the list. */
create function public.add_home(p_person uuid, p_flat uuid, p_kind text, p_lives_here boolean) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin
  perform private.need_person(s, p_person);
  perform private.need_flat(s, p_flat);
  perform private.need(not private.in_flat(p_person, p_flat), 'already_there');
  insert into public.residences (society_id, person_id, flat_id, kind, lives_here, first_day) values (s, p_person, p_flat, p_kind, p_lives_here, private.today());
  perform private.people_changed(s);
end $$;

/* Corrects a home that was listed as owned, rented or family by mistake. It decides who sees the society's accounts. */
create function public.set_home_kind(p_person uuid, p_flat uuid, p_kind text) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin
  perform private.need_person(s, p_person);
  perform private.need(private.in_flat(p_person, p_flat), 'not_there');
  update public.residences set kind = p_kind where person_id = p_person and flat_id = p_flat and ended_on is null and kind <> p_kind;
  if found then perform private.people_changed(s); end if;
end $$;

/* Someone moved out: everything ends today, and their number is free again. Credit they paid does not pass to whoever comes next. */
create function public.end_person(p_person uuid) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin
  perform private.need_person(s, p_person);
  perform private.need(not exists (select from public.society_setup e join public.societies c on c.id = e.society_id where c.id = s and c.opened_at is null and e.first_person = p_person), 'first_person_stays');
  if private.on_committee(p_person) then perform private.need(private.committee_size(s) > 1, 'last_committee_member'); end if;
  update public.committee_members set ended_on = private.today() where person_id = p_person and ended_on is null;
  update public.residences set ended_on = private.today() where person_id = p_person and ended_on is null;
  perform private.hold_credit(r.flat_id, private.today()) from public.residences r where r.person_id = p_person and r.ended_on = private.today();
  perform private.withdraw_asks(p_person, true);
  delete from public.sign_ins where person_id = p_person;
  perform private.people_changed(s);
end $$;

/* On: asks for a second yes once the society is open. Off: at once, and it also takes back a request that is still waiting. */
create function public.set_committee(p_person uuid, p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin
  perform private.need_person(s, p_person);
  if not p_on then perform private.withdraw_asks(p_person, true); end if;
  if p_on = private.on_committee(p_person) then return; end if;
  if p_on then
    perform private.ask_to_join(s, p_person);
  else
    perform private.need(not exists (select from public.society_setup e join public.societies c on c.id = e.society_id where c.id = s and c.opened_at is null and e.first_person = p_person), 'first_person_stays');
    perform private.need(private.committee_size(s) > 1, 'last_committee_member');
    update public.committee_members set ended_on = private.today() where person_id = p_person and ended_on is null;
  end if;
  perform private.people_changed(s);
end $$;

create function public.rename_person(p_person uuid, p_name text) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin
  perform private.need_person(s, p_person);
  update public.people set name = trim(p_name) where id = p_person;
  perform private.people_changed(s);
end $$;

/* The old number stops working at once. Whoever holds a number acts as that person, so nobody else changes a committee member's:
   the member is taken off the committee first, and joins again with a second yes. */
create function public.change_phone(p_person uuid, p_phone text) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin
  perform private.need_person(s, p_person);
  perform private.need(not private.is_open(s) or p_person = private.my_person() or not private.on_committee(p_person), 'on_committee');
  perform private.need_new_phone(p_phone);
  perform private.withdraw_asks(p_person, false);
  update public.sign_ins set phone = '91' || p_phone where person_id = p_person;
  perform private.people_changed(s);
end $$;

create function private.write_pin(p_guard uuid, p_pin text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need(p_pin ~ '^[0-9]{4}$', 'wrong_pin');
  insert into private.guard_pins (guard_id, hash) values (p_guard, extensions.crypt(p_pin, extensions.gen_salt('bf', 10)))
    on conflict (guard_id) do update set hash = excluded.hash, tries = 0, locked_until = null;
end $$;

create function public.add_guard(p_name text, p_pin text) returns uuid language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee(); g uuid;
begin
  insert into public.guards (society_id, name, first_day) values (s, trim(p_name), private.today()) returning id into g;
  perform private.write_pin(g, p_pin);
  return g;
end $$;

create function public.reset_pin(p_guard uuid, p_pin text) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin
  perform private.need(exists (select from public.guards where id = p_guard and society_id = s and ended_on is null), 'no_such_guard');
  perform private.write_pin(p_guard, p_pin);
  insert into public.changes (society_id, at, person_id, record, action, new) values (s, private.now(), private.my_person(), 'guards', 'new pin', jsonb_build_object('id', p_guard));
end $$;

create function public.end_guard(p_guard uuid) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin
  update public.guards set ended_on = private.today() where id = p_guard and society_id = s and ended_on is null;
  update public.shifts set ended_at = private.now() where guard_id = p_guard and society_id = s and ended_at is null;
end $$;

/* Numbers everyone may call: the gates, and the society's first contact. */
create function public.contacts() returns table (kind text, name text, phone text) language sql stable security definer set search_path = '' as $$
  select 'gate', g.number::text, right(i.phone, 10) from public.gates g join public.sign_ins i on i.gate_id = g.id where g.society_id = coalesce(private.my_society(), private.gate_society())
  union all
  select 'committee', p.name, right(i.phone, 10)
  from (select m.person_id from public.committee_members m where m.society_id = coalesce(private.my_society(), private.gate_society()) and m.ended_on is null order by m.first_day, m.id limit 1) m
  join public.people p on p.id = m.person_id join public.sign_ins i on i.person_id = p.id
$$;

grant execute on function public.hand_over_society(jsonb) to service_role;
grant execute on function public.confirm_flats(), public.confirm_people(), public.open_society(), public.add_person(text, text, uuid, text, boolean, boolean), public.add_home(uuid, uuid, text, boolean), public.set_home_kind(uuid, uuid, text),
  public.end_person(uuid), public.set_committee(uuid, boolean), public.answer_committee(uuid, boolean), public.rename_person(uuid, text), public.change_phone(uuid, text), public.add_guard(text, text), public.reset_pin(uuid, text),
  public.end_guard(uuid), public.contacts() to authenticated;
