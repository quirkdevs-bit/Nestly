-- "Leave it at the gate": a third answer for a delivery. The guard keeps the parcel until someone from the flat collects it.
-- The visit itself holds this: the answer is 'gate', and left_at is when the parcel was collected.

alter table public.visits drop constraint visits_answer_check;
alter table public.visits add constraint visits_answer_check check (answer in ('in', 'out', 'none') or (answer = 'gate' and reason = 'Delivery'));
comment on column public.visits.left_at is 'When the visitor left. For the answer gate, when the parcel was collected.';

-- As before, and a parcel stays readable at the gate until it is collected.
alter policy "home, gate on shift" on public.visits using (
  (logged_at > private.now() - interval '90 days' and flat_id in (select flat_id from private.my_flats()) and private.mine_at_home(flat_id, logged_at))
  or (society_id = (select private.gate_society()) and (select private.my_shift()) is not null
    and (logged_at > private.now() - interval '24 hours' or (answer in ('in', 'gate') and left_at is null))));

/* By someone who lives in the flat, as answer_visit: the first answer stands, and is what comes back. */
create function public.leave_at_gate(p_visit uuid) returns text language plpgsql security definer set search_path = '' as $$
declare v public.visits;
begin
  select * into v from public.visits where id = p_visit and private.mine_at_home(flat_id, logged_at) for update;
  perform private.need(found, 'not_allowed');
  if v.answer is not null then return v.answer; end if;
  perform private.need(v.reason = 'Delivery', 'not_a_delivery');
  update public.visits set answer = 'gate', answered_how = 'app', answered_by = private.my_person(), answered_at = private.now() where id = v.id;
  return 'gate';
end $$;

/* The flat says it has its parcel, in case the guard forgot to tick it off. Can be taken back for an hour. */
create function public.collect_parcel(p_visit uuid, p_collected boolean default true) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.visits set left_at = case when p_collected then private.now() end
    where id = p_visit and answer = 'gate' and private.mine_at_home(flat_id, logged_at) and (left_at is null or left_at > private.now() - interval '1 hour');
  perform private.need(found, 'no_such_visit');
end $$;

/* As before, and for a parcel: it was collected. */
create or replace function public.record_exit(p_visit uuid, p_left boolean default true) returns void language plpgsql security definer set search_path = '' as $$
declare h public.shifts := private.guard();
begin
  update public.visits set left_at = case when p_left then private.now() end
    where id = p_visit and society_id = h.society_id and answer in ('in', 'gate') and (left_at is null or left_at > private.now() - interval '1 hour');
  perform private.need(found, 'no_such_visit');
end $$;

grant execute on function public.leave_at_gate(uuid), public.collect_parcel(uuid, boolean) to authenticated;
