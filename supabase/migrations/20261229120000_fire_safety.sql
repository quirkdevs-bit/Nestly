-- Fire safety: the certificate, drills and clear exits join the safety dates, and the committee can say that a part is not needed in their building.

alter table public.safety_items drop constraint safety_items_kind_check;
alter table public.safety_items add constraint safety_items_kind_check check (kind in ('Fire certificate', 'Fire extinguisher', 'Fire alarm', 'Fire pump and hoses', 'Fire drill', 'Stairs and exits', 'Lift', 'Generator', 'Electrical check', 'Water tank cleaning', 'First aid box', 'Something else'));

/* The same list as fireParts in src/data/safety.ts. */
alter table public.society_settings add column fire_not_needed text[] not null default '{}'
  check (fire_not_needed <@ array['Fire certificate', 'Fire extinguisher', 'Fire alarm', 'Fire pump and hoses', 'Electrical check', 'Fire drill', 'Stairs and exits']);

create function public.set_fire_needed(p_kind text, p_needed boolean) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin
  perform private.need(p_kind is not null and p_needed is not null, 'wrong_kind');
  -- What is on the list is needed.
  perform private.need(p_needed or not exists (select from public.safety_items where society_id = s and kind = p_kind and removed_at is null), 'on_the_list');
  update public.society_settings set fire_not_needed = array_remove(fire_not_needed, p_kind) || case when p_needed then '{}'::text[] else array[p_kind] end where society_id = s;
end $$;
revoke execute on function public.set_fire_needed(text, boolean) from public, anon, authenticated, service_role;
grant execute on function public.set_fire_needed(text, boolean) to authenticated;

/* As before, and something put on the list is needed from then on. */
create or replace function public.add_safety_item(p_kind text, p_place text, p_due_on date) returns uuid language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee(); i uuid;
begin
  insert into public.safety_items (society_id, kind, place, due_on) values (s, p_kind, trim(p_place), p_due_on) returning id into i;
  update public.society_settings set fire_not_needed = array_remove(fire_not_needed, p_kind) where society_id = s and p_kind = any (fire_not_needed);
  return i;
end $$;
