-- Moving out: someone who lives in a flat says when they leave, alone or with everyone at home. A committee member from another flat confirms it on that day or later, and only then does Nestly close for them.

create table public.move_outs (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies,
  flat_id uuid not null,
  person_id uuid not null, -- who asked
  whole_home boolean not null,
  last_day date not null,
  pay_to text check (pay_to ~* '^[a-z0-9._-]{2,255}@[a-z][a-z0-9]{1,63}$'), -- a UPI ID, for money the society owes them
  asked_at timestamptz not null,
  cancelled_at timestamptz,
  closed_at timestamptz,
  closed_by uuid,
  check (num_nonnulls(cancelled_at, closed_at) < 2),
  foreign key (flat_id, society_id) references public.flats (id, society_id),
  foreign key (person_id, society_id) references public.people (id, society_id),
  foreign key (closed_by, society_id) references public.people (id, society_id)
);
create unique index move_outs_one_open on public.move_outs (flat_id) where cancelled_at is null and closed_at is null;

alter table public.move_outs enable row level security;
revoke all on public.move_outs from anon, authenticated, service_role;
grant select on public.move_outs to authenticated;
create trigger log_change after insert or update or delete on public.move_outs for each row execute function private.log_change();
create policy "own home, committee" on public.move_outs for select to authenticated using (society_id = (select private.my_committee()) or private.mine_at_home(flat_id, asked_at));

create function public.ask_to_move(p_flat uuid, p_whole_home boolean, p_last_day date, p_pay_to text default null) returns uuid language plpgsql security definer set search_path = '' as $$
declare s uuid := private.my_society(); m uuid;
begin
  perform private.need(private.mine_at_home(p_flat, private.now()), 'not_allowed');
  perform private.lock(s);
  perform private.need((select opened_at is not null from public.societies where id = s), 'not_open');
  perform private.need(p_last_day between private.today() and private.today() + 183, 'wrong_day');
  perform private.need(not exists (select from public.move_outs where flat_id = p_flat and cancelled_at is null and closed_at is null), 'asked_already');
  insert into public.move_outs (society_id, flat_id, person_id, whole_home, last_day, pay_to, asked_at)
    values (s, p_flat, private.my_person(), p_whole_home, p_last_day, nullif(trim(p_pay_to), ''), private.now()) returning id into m;
  return m;
end $$;

/* By anyone who lives there: it may be about them too. */
create function public.cancel_move(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock(private.my_society());
  update public.move_outs set cancelled_at = private.now(), pay_to = null where id = p_id and private.mine_at_home(flat_id, asked_at) and cancelled_at is null and closed_at is null;
  perform private.need(found, 'no_such_move');
end $$;

/* One home of someone who may have more. With no other, everything ends, as in end_person. */
create function private.end_home(p_person uuid, p_flat uuid) returns void language plpgsql set search_path = '' as $$
begin
  if exists (select from public.residences where person_id = p_person and flat_id <> p_flat and ended_on is null) then
    update public.residences set ended_on = private.today() where person_id = p_person and flat_id = p_flat and ended_on is null;
    perform private.hold_credit(p_flat, private.today());
  else
    perform public.end_person(p_person);
  end if;
end $$;

/* They have left. Never by someone of the same flat, and never before the day they wrote. Someone who came to live there after they asked stays. */
create function public.close_move(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee(); m public.move_outs;
begin
  select * into m from public.move_outs where id = p_id and society_id = s and cancelled_at is null and closed_at is null for update;
  perform private.need(found, 'no_such_move');
  perform private.need(not private.in_flat(private.my_person(), m.flat_id), 'own_flat');
  perform private.need(private.today() >= m.last_day, 'too_early');
  update public.move_outs set closed_at = private.now(), closed_by = private.my_person() where id = m.id;
  perform private.end_home(x.person_id, m.flat_id) from (
    select r.person_id from public.residences r where r.flat_id = m.flat_id and r.ended_on is null
      and (r.person_id = m.person_id or (m.whole_home and r.lives_here and r.first_day <= private.day(m.asked_at))) order by r.person_id offset 0) x;
end $$;

/* As before. A request of theirs that was still waiting ends with it. */
create or replace function public.end_person(p_person uuid) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin
  perform private.need_person(s, p_person);
  perform private.need(not exists (select from public.society_setup e join public.societies c on c.id = e.society_id where c.id = s and c.opened_at is null and e.first_person = p_person), 'first_person_stays');
  if private.on_committee(p_person) then perform private.need(private.committee_size(s) > 1, 'last_committee_member'); end if;
  update public.committee_members set ended_on = private.today() where person_id = p_person and ended_on is null;
  update public.residences set ended_on = private.today() where person_id = p_person and ended_on is null;
  perform private.hold_credit(r.flat_id, private.today()) from public.residences r where r.person_id = p_person and r.ended_on = private.today();
  perform private.withdraw_asks(p_person, true);
  update public.move_outs set closed_at = private.now(), closed_by = private.my_person() where person_id = p_person and cancelled_at is null and closed_at is null;
  delete from public.sign_ins where person_id = p_person;
  perform private.people_changed(s);
end $$;

revoke all on function private.end_home(uuid, uuid) from public, anon, authenticated, service_role;
revoke execute on function public.ask_to_move(uuid, boolean, date, text), public.cancel_move(uuid), public.close_move(uuid) from public, anon, authenticated, service_role;
grant execute on function public.ask_to_move(uuid, boolean, date, text), public.cancel_move(uuid), public.close_move(uuid) to authenticated;

-- Erasing after 1 year, as before and with these requests --------------------------

create or replace function private.copy_goes(c public.changes) returns boolean language sql stable set search_path = '' as $$
  select coalesce(case c.record
    when 'visits' then (coalesce(c.new, c.old) ->> 'logged_at')::timestamptz < private.year_ago()
    when 'expected_visits' then (coalesce(c.new, c.old) ->> 'made_at')::timestamptz < private.year_ago()
    when 'helper_visits' then (coalesce(c.new, c.old) ->> 'came_at')::timestamptz < private.year_ago()
    when 'helper_homes' then not exists (select from public.helper_homes where id = (coalesce(c.new, c.old) ->> 'id')::uuid)
    when 'helpers' then not exists (select from public.helpers where id = (coalesce(c.new, c.old) ->> 'id')::uuid)
    when 'move_outs' then not exists (select from public.move_outs where id = (coalesce(c.new, c.old) ->> 'id')::uuid)
    when 'guards' then not exists (select from public.guards where id = (coalesce(c.new, c.old) ->> 'id')::uuid)
  end, false)
$$;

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
