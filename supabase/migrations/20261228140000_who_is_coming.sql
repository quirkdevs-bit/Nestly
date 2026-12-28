-- Three things at the gate: which company a delivery is from, a delivery or cab that a home expects, and messages when daily help comes and goes.

-- The company, and the end of a cab's number -----------------------------------

create function private.is_company(p text) returns boolean language sql immutable set search_path = '' as $$
  select p in ('Amazon', 'Flipkart', 'Meesho', 'Swiggy', 'Zomato', 'Blinkit', 'Courier or post')
$$;

-- Null: another company, or an app from before this was asked.
alter table public.visits add column company text check (company is null or (reason = 'Delivery' and private.is_company(company)));
alter table public.visits add column plate text check (plate is null or (reason = 'Cab' and plate ~ '^[0-9]{4}$'));
comment on column public.visits.plate is 'The last 4 digits of a cab''s number.';

-- 'told': the home said what to do before it came.
alter table public.visits drop constraint visits_answered_how_check;
alter table public.visits add constraint visits_answered_how_check check (answered_how in ('app', 'phone', 'code', 'told'));

-- What a home expects today ------------------------------------------------------

/* One delivery or one cab, today only. The guard doesn't see these: the answer comes only when the company or the number fits. */
create table public.expected_visits (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies,
  flat_id uuid not null,
  reason text not null check (reason in ('Delivery', 'Cab')),
  company text,
  plate text,
  answer text not null,
  day date not null,
  made_by uuid not null,
  made_at timestamptz not null,
  used_at timestamptz,
  cancelled_at timestamptz,
  check (case reason when 'Delivery' then plate is null and company is not null and private.is_company(company) and answer in ('in', 'gate')
    else company is null and plate is not null and plate ~ '^[0-9]{4}$' and answer = 'in' end),
  foreign key (flat_id, society_id) references public.flats (id, society_id),
  foreign key (made_by, society_id) references public.people (id, society_id)
);
create index on public.expected_visits (flat_id, day);
create index on public.expected_visits (society_id);
alter table public.expected_visits enable row level security;
revoke all on public.expected_visits from anon, authenticated, service_role;
grant select on public.expected_visits to authenticated;
create trigger log_change after insert or update or delete on public.expected_visits for each row execute function private.log_change();
create policy "home" on public.expected_visits for select to authenticated using (flat_id in (select flat_id from private.my_flats()) and private.mine_at_home(flat_id, made_at));
alter policy "committee, except visits" on public.changes using (society_id = (select private.my_committee()) and record not in ('visits', 'expected_visits', 'helpers', 'helper_homes', 'helper_visits'));

/* By someone who lives in the flat. Asking twice for the same one changes what the guard should do, and never lets in two. */
create function public.expect_visit(p_flat uuid, p_reason text, p_company text, p_plate text, p_answer text) returns uuid language plpgsql security definer set search_path = '' as $$
declare s uuid := private.my_society(); e uuid;
begin
  perform private.need(private.mine_at_home(p_flat, private.now()), 'not_allowed');
  perform private.lock(s);
  update public.expected_visits set answer = p_answer, made_by = private.my_person()
    where flat_id = p_flat and day = private.today() and reason = p_reason and company is not distinct from p_company and plate is not distinct from p_plate and used_at is null and cancelled_at is null
    returning id into e;
  if e is not null then return e; end if;
  perform private.need((select count(*) < 20 from public.expected_visits where flat_id = p_flat and day = private.today()), 'too_many');
  insert into public.expected_visits (society_id, flat_id, reason, company, plate, answer, day, made_by, made_at)
    values (s, p_flat, p_reason, p_company, p_plate, p_answer, private.today(), private.my_person(), private.now()) returning id into e;
  return e;
end $$;

create function public.cancel_expected(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.expected_visits set cancelled_at = private.now() where id = p_id and private.mine_at_home(flat_id, made_at) and used_at is null and cancelled_at is null;
  perform private.need(found, 'too_late');
end $$;

/* As before, with the company or the cab's number. One that the flat expects today has its answer at once; the person who said so must still live there. */
drop function public.log_visit(uuid, uuid, text, text, text);
create function public.log_visit(p_entry uuid, p_flat uuid, p_name text, p_phone text, p_reason text, p_company text default null, p_plate text default null) returns uuid language plpgsql security definer set search_path = '' as $$
declare h public.shifts := private.guard(); v uuid; e public.expected_visits;
begin
  perform private.need_flat(h.society_id, p_flat);
  perform private.need(p_phone ~ '^[6-9][0-9]{9}$', 'wrong_phone');
  insert into public.visits (society_id, flat_id, shift_id, phone_entry, name, phone, reason, company, plate, logged_at)
    values (h.society_id, p_flat, h.id, p_entry, trim(p_name), p_phone, p_reason, p_company, p_plate, private.now()) on conflict (society_id, phone_entry) do nothing returning id into v;
  if v is null then
    select id into v from public.visits where society_id = h.society_id and phone_entry = p_entry;
    return v;
  end if;
  update public.expected_visits x set used_at = private.now()
    where x.flat_id = p_flat and x.day = private.today() and x.reason = p_reason and (x.company = p_company or x.plate = p_plate) and x.used_at is null and x.cancelled_at is null
      and exists (select from public.residences r where r.flat_id = x.flat_id and r.person_id = x.made_by and r.lives_here and (r.ended_on is null or r.ended_on > private.today()))
    returning * into e;
  if e.id is not null then
    update public.visits set answer = e.answer, answered_how = 'told', answered_by = e.made_by, answered_at = private.now() where id = v;
  end if;
  return v;
end $$;

/* As before, and one that was expected is told too, so that a home knows when its word was used. */
drop function public.take_alerts(uuid);
create function public.take_alerts(p_visit uuid) returns table (token text, language text, name text, reason text, company text, plate text, answer text) language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare v public.visits;
begin
  update public.visits set alerted_at = private.now()
    where id = p_visit and (answer is null or answered_how = 'told') and alerted_at is null and logged_at > private.now() - interval '2 minutes' returning * into v;
  return query select a.token, a.language, v.name, v.reason, v.company, v.plate, v.answer
    from private.alert_phones a join public.residences r on r.person_id = a.person_id
    where r.flat_id = v.flat_id and r.lives_here and r.first_day <= private.today() and (r.ended_on is null or r.ended_on > private.today());
end $$;

-- Messages when daily help comes and goes ------------------------------------------

-- Off until someone in the flat asks for it.
alter table public.helper_homes add column tell boolean not null default false;
alter table public.helper_visits add column came_told_at timestamptz, add column left_told_at timestamptz;

/* By anyone who lives in the flat, for the whole flat. */
create function public.set_helper_tell(p_home uuid, p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.helper_homes set tell = p_on
    where id = p_home and ended_at is null and id in (select private.helper_homes_open()) and flat_id in (select flat_id from private.my_flats() where lives_here);
  perform private.need(found, 'no_such_helper');
end $$;

/* The phones to tell that a helper has just come, or just left: those of the flats that asked for it, each with that flat's own name for them. Once for each. */
create function public.take_helper_alerts(p_visit uuid) returns table (token text, language text, name text, gone boolean) language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare v public.helper_visits; out_now boolean;
begin
  select * into v from public.helper_visits where id = p_visit for update;
  if not found or not exists (select from public.helper_homes where helper_id = v.helper_id and tell and ended_at is null) then return; end if;
  out_now := v.left_at is not null;
  if out_now and (v.left_told_at is not null or v.left_at <= private.now() - interval '2 minutes') then return; end if;
  if not out_now and (v.came_told_at is not null or v.came_at <= private.now() - interval '2 minutes') then return; end if;
  update public.helper_visits set came_told_at = coalesce(came_told_at, private.now()), left_told_at = case when out_now then private.now() end where id = v.id;
  return query select distinct on (a.token) a.token, a.language, h.name, out_now
    from public.helper_homes h join public.residences r on r.flat_id = h.flat_id join private.alert_phones a on a.person_id = r.person_id
    where h.helper_id = v.helper_id and h.tell and h.ended_at is null and r.lives_here and r.first_day <= private.today() and (r.ended_on is null or r.ended_on > private.today())
      -- As in private.helper_homes_open: not one that people who have moved out left behind.
      and exists (select from public.residences o where o.flat_id = h.flat_id and o.lives_here and o.first_day <= private.day(h.added_at) and (o.ended_on is null or o.ended_on > private.today()))
    order by a.token, h.added_at;
end $$;

-- Erasing after 1 year, as before and with what a home expected ----------------------

create or replace function private.copy_goes(c public.changes) returns boolean language sql stable set search_path = '' as $$
  select coalesce(case c.record
    when 'visits' then (coalesce(c.new, c.old) ->> 'logged_at')::timestamptz < private.year_ago()
    when 'expected_visits' then (coalesce(c.new, c.old) ->> 'made_at')::timestamptz < private.year_ago()
    when 'helper_visits' then (coalesce(c.new, c.old) ->> 'came_at')::timestamptz < private.year_ago()
    when 'helper_homes' then not exists (select from public.helper_homes where id = (coalesce(c.new, c.old) ->> 'id')::uuid)
    when 'helpers' then not exists (select from public.helpers where id = (coalesce(c.new, c.old) ->> 'id')::uuid)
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
  delete from public.changes c where c.record in ('visits', 'expected_visits', 'helper_visits', 'helper_homes', 'helpers', 'guards') and private.copy_goes(c);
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

revoke all on function private.is_company(text) from public, anon, authenticated, service_role;
revoke execute on function public.log_visit(uuid, uuid, text, text, text, text, text), public.expect_visit(uuid, text, text, text, text), public.cancel_expected(uuid), public.set_helper_tell(uuid, boolean),
  public.take_alerts(uuid), public.take_helper_alerts(uuid) from public, anon, authenticated;
grant execute on function public.log_visit(uuid, uuid, text, text, text, text, text), public.expect_visit(uuid, text, text, text, text), public.cancel_expected(uuid), public.set_helper_tell(uuid, boolean) to authenticated;
grant execute on function public.take_alerts(uuid), public.take_helper_alerts(uuid) to service_role;
