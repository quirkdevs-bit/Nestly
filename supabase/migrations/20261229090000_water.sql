-- The water supply: the usual times, and when it really came. No names here, so nothing for the nightly erasing.

/* When water usually comes, every day. A society that has written none doesn't use this. */
create table public.water_times (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies,
  from_time time not null,
  to_time time not null check (to_time > from_time),
  removed_at timestamptz
);
create index on public.water_times (society_id) where removed_at is null;

/* Each time it came, as a guard wrote it down. Which guard is not kept. */
create table public.water_supplies (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies,
  phone_entry uuid not null, -- as in visits: sending it twice makes one entry
  came_at timestamptz not null,
  stopped_at timestamptz check (stopped_at >= came_at),
  unique (society_id, phone_entry)
);
create index on public.water_supplies (society_id, came_at);

/* After this long without a "stopped", the guard forgot it. The app has the same number in src/data/water.ts. */
create function private.water_stay() returns interval language sql immutable set search_path = '' as $$ select interval '12 hours' $$;
revoke all on function private.water_stay() from public, anon, authenticated, service_role;

do $$
declare t text;
begin
  foreach t in array array['water_times', 'water_supplies'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated, service_role', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create trigger log_change after insert or update or delete on public.%I for each row execute function private.log_change()', t);
  end loop;
end $$;

create policy "own society, gate on shift" on public.water_times for select to authenticated using (removed_at is null and (
  society_id = (select private.my_society()) or (society_id = (select private.gate_society()) and (select private.my_shift()) is not null)));
create policy "own society, gate on shift" on public.water_supplies for select to authenticated using (
  society_id = (select private.my_society()) or (society_id = (select private.gate_society()) and (select private.my_shift()) is not null));

-- The committee --------------------------------------------------------------

create function public.add_water_time(p_from time, p_to time) returns uuid language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee(); w uuid;
begin
  perform private.need(p_to > p_from, 'wrong_time');
  perform private.lock(s);
  perform private.need(not exists (select from public.water_times where society_id = s and removed_at is null and from_time < p_to and to_time > p_from), 'overlaps');
  insert into public.water_times (society_id, from_time, to_time) values (s, p_from, p_to) returning id into w;
  return w;
end $$;

create function public.remove_water_time(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin update public.water_times set removed_at = private.now() where id = p_id and society_id = s and removed_at is null; end $$;

-- The gate -------------------------------------------------------------------

/* Water that is running already is not written down twice, for example by the other gate. */
create function public.water_came(p_entry uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare h public.shifts := private.guard(); w uuid;
begin
  perform private.lock(h.society_id);
  select id into w from public.water_supplies where society_id = h.society_id and (phone_entry = p_entry or (stopped_at is null and came_at > private.now() - private.water_stay())) order by came_at desc limit 1;
  if w is null then
    insert into public.water_supplies (society_id, phone_entry, came_at) values (h.society_id, p_entry, private.now()) returning id into w;
  end if;
  return w;
end $$;

/* A wrong tap. */
create function public.undo_water_came(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare h public.shifts := private.guard();
begin
  delete from public.water_supplies where id = p_id and society_id = h.society_id and stopped_at is null and came_at > private.now() - interval '1 hour';
  perform private.need(found, 'no_such_supply');
end $$;

/* The first tap counts. `p_stopped` false takes it back within the hour, unless water has come again since. */
create function public.water_stopped(p_id uuid, p_stopped boolean default true) returns void language plpgsql security definer set search_path = '' as $$
declare h public.shifts := private.guard();
begin
  perform private.lock(h.society_id);
  update public.water_supplies w set stopped_at = case when p_stopped then coalesce(w.stopped_at, private.now()) end
    where w.id = p_id and w.society_id = h.society_id and w.came_at > private.now() - private.water_stay() and (w.stopped_at is null or w.stopped_at > private.now() - interval '1 hour')
      and (p_stopped or not exists (select from public.water_supplies n where n.society_id = w.society_id and n.came_at > w.came_at));
  perform private.need(found, 'no_such_supply');
end $$;

revoke execute on function public.add_water_time(time, time), public.remove_water_time(uuid), public.water_came(uuid), public.undo_water_came(uuid), public.water_stopped(uuid, boolean) from public, anon, authenticated, service_role;
grant execute on function public.add_water_time(time, time), public.remove_water_time(uuid), public.water_came(uuid), public.undo_water_came(uuid), public.water_stopped(uuid, boolean) to authenticated;
