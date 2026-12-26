-- Setting up a society from the app.

/* Takes this member's own answer about an old due back, before any bill has gone out. The amount they were shown comes back, and has to be checked again. */
create function public.undo_earlier_due(p_flat uuid, p_amount bigint) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin
  perform private.need(not private.in_flat(private.my_person(), p_flat), 'own_flat');
  update public.earlier_dues d set amount = p_amount, checked_by = null
    where d.flat_id = p_flat and d.society_id = s and d.checked_by = private.my_person() and not exists (select from public.bills b where b.society_id = s);
  perform private.need(found, 'already_answered');
end $$;
grant execute on function public.undo_earlier_due(uuid, bigint) to authenticated;

/* As before, but guards are on the list too: before opening, it must be checked again after one is added or taken off. */
create or replace function public.add_guard(p_name text, p_pin text) returns uuid language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee(); g uuid;
begin
  insert into public.guards (society_id, name, first_day) values (s, trim(p_name), private.today()) returning id into g;
  perform private.write_pin(g, p_pin);
  perform private.people_changed(s);
  return g;
end $$;

create or replace function public.end_guard(p_guard uuid) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin
  update public.guards set ended_on = private.today() where id = p_guard and society_id = s and ended_on is null;
  if found then perform private.people_changed(s); end if;
  update public.shifts set ended_at = private.now() where guard_id = p_guard and society_id = s and ended_at is null;
end $$;
