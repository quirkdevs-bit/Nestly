-- Daily help: maids, cooks, drivers and others who come most days. A flat adds them once, and the guard lets them in without asking again.

/* One phone number is one person in a society, however many flats they work for. */
create table public.helpers (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies,
  phone text not null check (phone ~ '^[6-9][0-9]{9}$'),
  unique (society_id, phone),
  unique (id, society_id)
);

/* A flat they work for. The name and the work are what this flat wrote, so no flat learns or changes another's. */
create table public.helper_homes (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies,
  helper_id uuid not null,
  flat_id uuid not null,
  name text not null check (name <> '' and length(name) <= 60),
  kind text not null check (kind in ('House help', 'Cook', 'Driver', 'Child care', 'Nursing care', 'Car cleaning', 'Milk or newspaper', 'Something else')),
  added_by uuid not null,
  added_at timestamptz not null,
  ended_by uuid,
  ended_at timestamptz,
  foreign key (helper_id, society_id) references public.helpers (id, society_id),
  foreign key (flat_id, society_id) references public.flats (id, society_id),
  foreign key (added_by, society_id) references public.people (id, society_id),
  foreign key (ended_by, society_id) references public.people (id, society_id)
);
create unique index helper_homes_once on public.helper_homes (helper_id, flat_id) where ended_at is null;
create index on public.helper_homes (society_id) where ended_at is null;
create index on public.helper_homes (flat_id);

/* Each time they came through the gate. */
create table public.helper_visits (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies,
  helper_id uuid not null,
  shift_id uuid not null references public.shifts,
  phone_entry uuid not null, -- as in visits: sending it twice makes one entry
  came_at timestamptz not null,
  left_at timestamptz,
  unique (society_id, phone_entry),
  foreign key (helper_id, society_id) references public.helpers (id, society_id)
);
create index on public.helper_visits (helper_id, came_at);
create index on public.helper_visits (society_id, came_at);

/* After this long without a recorded exit, the guard forgot it. Long enough for a night nurse. */
create function private.helper_stay() returns interval language sql immutable set search_path = '' as $$ select interval '16 hours' $$;

/* The entries that count in the caller's society: not ended, and someone who lived in the flat when it was made still does.
   So a helper of people who have moved out can't come in for the next ones. */
create function private.helper_homes_open() returns setof uuid language sql stable security definer set search_path = '' as $$
  select h.id from public.helper_homes h
  where h.society_id = coalesce(private.my_society(), private.gate_society()) and h.ended_at is null
    and exists (select from public.residences r where r.flat_id = h.flat_id and r.lives_here and r.first_day <= private.day(h.added_at) and (r.ended_on is null or r.ended_on > private.today()))
$$;

/* The helpers of the flats this person lives in, and since when this person may see their days: { helper: time }. One value, so that a rule asks for it once. */
create function private.my_helpers() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(x.helper_id, x.since), '{}') from (
    select h.helper_id, min(greatest(h.added_at, m.since::timestamp at time zone 'Asia/Kolkata')) as since
    from public.helper_homes h join private.my_flats() m on m.flat_id = h.flat_id and m.lives_here
    where h.id in (select private.helper_homes_open()) group by h.helper_id) x
$$;
grant execute on function private.helper_stay(), private.helper_homes_open(), private.my_helpers() to authenticated;

do $$
declare t text;
begin
  foreach t in array array['helpers', 'helper_homes', 'helper_visits'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated, service_role', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create trigger log_change after insert or update or delete on public.%I for each row execute function private.log_change()', t);
  end loop;
end $$;

-- The number is for the flats they work for. The guard doesn't need it.
create policy "home" on public.helpers for select to authenticated using ((select private.my_helpers()) ? id::text);
-- One that a flat has just ended stays readable at the gate until they have left.
create policy "home, gate on shift" on public.helper_homes for select to authenticated using (
  (flat_id in (select flat_id from private.my_flats() where lives_here) and id in (select private.helper_homes_open()))
  or (society_id = (select private.gate_society()) and (select private.my_shift()) is not null
    and (id in (select private.helper_homes_open()) or ended_at > private.now() - private.helper_stay())));
create policy "home, gate on shift" on public.helper_visits for select to authenticated using (
  (came_at > private.now() - interval '90 days' and came_at >= ((select private.my_helpers()) ->> helper_id::text)::timestamptz)
  or (society_id = (select private.gate_society()) and (select private.my_shift()) is not null and came_at > private.now() - interval '24 hours'));

-- The committee sees neither visits nor who works for whom.
alter policy "committee, except visits" on public.changes using (society_id = (select private.my_committee()) and record not in ('visits', 'helpers', 'helper_homes', 'helper_visits'));

-- At home --------------------------------------------------------------------

create function public.add_helper(p_flat uuid, p_name text, p_phone text, p_kind text) returns uuid language plpgsql security definer set search_path = '' as $$
declare s uuid := private.my_society(); h uuid; made uuid;
begin
  perform private.need(private.mine_at_home(p_flat, private.now()), 'not_allowed');
  perform private.need(p_phone ~ '^[6-9][0-9]{9}$', 'wrong_phone');
  perform private.lock(s);
  -- What people who have moved out left behind ends here.
  update public.helper_homes set ended_at = private.now(), ended_by = private.my_person() where flat_id = p_flat and ended_at is null and id not in (select private.helper_homes_open());
  perform private.need((select count(*) < 20 from public.helper_homes where flat_id = p_flat and ended_at is null), 'too_many');
  insert into public.helpers (society_id, phone) values (s, p_phone) on conflict do nothing;
  select id into h from public.helpers where society_id = s and phone = p_phone;
  insert into public.helper_homes (society_id, helper_id, flat_id, name, kind, added_by, added_at)
    values (s, h, p_flat, trim(p_name), p_kind, private.my_person(), private.now()) on conflict do nothing returning id into made;
  perform private.need(made is not null, 'already_listed');
  return made;
end $$;

/* By anyone who lives in the flat. */
create function public.end_helper(p_home uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.helper_homes set ended_at = private.now(), ended_by = private.my_person()
    where id = p_home and ended_at is null and id in (select private.helper_homes_open()) and flat_id in (select flat_id from private.my_flats() where lives_here);
  perform private.need(found, 'no_such_helper');
end $$;

-- At the gate ----------------------------------------------------------------

/* Someone who is inside already is not written down twice. */
create function public.helper_came(p_entry uuid, p_helper uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare h public.shifts := private.guard(); v uuid;
begin
  perform 1 from public.helpers where id = p_helper and society_id = h.society_id for update; -- Two gates, one entry.
  perform private.need(found and exists (select from public.helper_homes where helper_id = p_helper and id in (select private.helper_homes_open())), 'no_such_helper');
  select id into v from public.helper_visits where helper_id = p_helper and (phone_entry = p_entry or (left_at is null and came_at > private.now() - private.helper_stay())) order by came_at desc limit 1;
  if v is null then
    insert into public.helper_visits (society_id, helper_id, shift_id, phone_entry, came_at) values (h.society_id, p_helper, h.id, p_entry, private.now()) returning id into v;
  end if;
  return v;
end $$;

/* The guard tapped the wrong name. */
create function public.undo_helper_came(p_visit uuid) returns void language plpgsql security definer set search_path = '' as $$
declare h public.shifts := private.guard();
begin
  delete from public.helper_visits where id = p_visit and society_id = h.society_id and left_at is null and came_at > private.now() - interval '1 hour';
  perform private.need(found, 'no_such_visit');
end $$;

create function public.helper_left(p_visit uuid, p_left boolean default true) returns void language plpgsql security definer set search_path = '' as $$
declare h public.shifts := private.guard();
begin
  update public.helper_visits set left_at = case when p_left then private.now() end
    where id = p_visit and society_id = h.society_id and came_at > private.now() - interval '24 hours' and (left_at is null or left_at > private.now() - interval '1 hour');
  perform private.need(found, 'no_such_visit');
end $$;

grant execute on function public.add_helper(uuid, text, text, text), public.end_helper(uuid), public.helper_came(uuid, uuid), public.undo_helper_came(uuid), public.helper_left(uuid, boolean) to authenticated;
