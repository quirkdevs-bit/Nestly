-- Daily help: the helper has a say. The first time they come after a flat adds them, the guard asks whether they work there.
-- Until they say yes, that flat sees no days and gets no messages, so knowing someone's phone number is not enough to follow them.

-- Null until they are asked. Those already on a list are asked too.
alter table public.helper_homes add column works_here boolean, add column asked_at timestamptz, add check ((works_here is null) = (asked_at is null));

/* The helpers who said that they work for the flats this person lives in, and since when this person may see their days: { helper: time }. */
create or replace function private.my_helpers() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(x.helper_id, x.since), '{}') from (
    select h.helper_id, min(greatest(h.asked_at, m.since::timestamp at time zone 'Asia/Kolkata')) as since
    from public.helper_homes h join private.my_flats() m on m.flat_id = h.flat_id and m.lives_here
    where h.works_here and h.id in (select private.helper_homes_open()) group by h.helper_id) x
$$;

-- A flat still sees the number it wrote, before the answer too. The gate has no flats, so it sees none.
alter policy "home" on public.helpers using (id in (
  select h.helper_id from public.helper_homes h where h.flat_id in (select flat_id from private.my_flats() where lives_here) and h.id in (select private.helper_homes_open())));

/* As before. After a no, a flat waits 7 days: each no tells it that they came, so it must not be able to ask every day. */
create or replace function public.add_helper(p_flat uuid, p_name text, p_phone text, p_kind text) returns uuid language plpgsql security definer set search_path = '' as $$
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
  perform private.need(not exists (select from public.helper_homes where helper_id = h and flat_id = p_flat and ended_at is not null and not works_here and asked_at > private.now() - interval '7 days'), 'said_no');
  insert into public.helper_homes (society_id, helper_id, flat_id, name, kind, added_by, added_at)
    values (s, h, p_flat, trim(p_name), p_kind, private.my_person(), private.now()) on conflict do nothing returning id into made;
  perform private.need(made is not null, 'already_listed');
  return made;
end $$;

drop function public.helper_came(uuid, uuid);
drop function public.undo_helper_came(uuid);

/* With what they just answered about flats that were not asked about yet: { entry on a flat's list: true or false }.
   Null when they work for no flat. Someone who is inside already is not written down twice. */
create function public.helper_came(p_entry uuid, p_helper uuid, p_said jsonb default '{}') returns uuid language plpgsql security definer set search_path = '' as $$
declare h public.shifts := private.guard(); v uuid;
begin
  perform 1 from public.helpers where id = p_helper and society_id = h.society_id for update; -- Two gates, one entry.
  perform private.need(found, 'no_such_helper');
  update public.helper_homes set works_here = (p_said ->> id::text)::boolean, asked_at = private.now()
    where helper_id = p_helper and works_here is null and (p_said ->> id::text) is not null and id in (select private.helper_homes_open());
  if not exists (select from public.helper_homes where helper_id = p_helper and works_here and id in (select private.helper_homes_open())) then
    perform private.need(p_said <> '{}', 'no_such_helper');
    return null;
  end if;
  select id into v from public.helper_visits where helper_id = p_helper and (phone_entry = p_entry or (left_at is null and came_at > private.now() - private.helper_stay())) order by came_at desc limit 1;
  if v is null then
    insert into public.helper_visits (society_id, helper_id, shift_id, phone_entry, came_at) values (h.society_id, p_helper, h.id, p_entry, private.now()) returning id into v;
  end if;
  return v;
end $$;

/* The guard tapped the wrong name or answer. Takes back the visit, if there is one, and the answers given with it, within an hour. */
create function public.undo_helper_came(p_visit uuid, p_homes uuid[] default '{}') returns void language plpgsql security definer set search_path = '' as $$
declare h public.shifts := private.guard(); done boolean;
begin
  delete from public.helper_visits where id = p_visit and society_id = h.society_id and left_at is null and came_at > private.now() - interval '1 hour';
  done := found;
  perform private.need(done or p_visit is null, 'no_such_visit');
  update public.helper_homes set works_here = null, asked_at = null where id = any (p_homes) and society_id = h.society_id and asked_at > private.now() - interval '1 hour';
  perform private.need(done or found, 'no_such_visit');
end $$;

/* As before, but only to flats that the helper said they work for. */
create or replace function public.take_helper_alerts(p_visit uuid) returns table (token text, language text, name text, gone boolean) language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare v public.helper_visits; out_now boolean;
begin
  select * into v from public.helper_visits where id = p_visit for update;
  if not found or not exists (select from public.helper_homes where helper_id = v.helper_id and tell and works_here and ended_at is null) then return; end if;
  out_now := v.left_at is not null;
  if out_now and (v.left_told_at is not null or v.left_at <= private.now() - interval '2 minutes') then return; end if;
  if not out_now and (v.came_told_at is not null or v.came_at <= private.now() - interval '2 minutes') then return; end if;
  update public.helper_visits set came_told_at = coalesce(came_told_at, private.now()), left_told_at = case when out_now then private.now() end where id = v.id;
  return query select distinct on (a.token) a.token, a.language, h.name, out_now
    from public.helper_homes h join public.residences r on r.flat_id = h.flat_id join private.alert_phones a on a.person_id = r.person_id
    where h.helper_id = v.helper_id and h.tell and h.works_here and h.asked_at <= v.came_at and h.ended_at is null and r.lives_here and r.first_day <= private.today() and (r.ended_on is null or r.ended_on > private.today())
      -- As in private.helper_homes_open: not one that people who have moved out left behind.
      and exists (select from public.residences o where o.flat_id = h.flat_id and o.lives_here and o.first_day <= private.day(h.added_at) and (o.ended_on is null or o.ended_on > private.today()))
    order by a.token, h.added_at;
end $$;

revoke execute on function public.helper_came(uuid, uuid, jsonb), public.undo_helper_came(uuid, uuid[]) from public, anon, service_role;
grant execute on function public.helper_came(uuid, uuid, jsonb), public.undo_helper_came(uuid, uuid[]) to authenticated;
