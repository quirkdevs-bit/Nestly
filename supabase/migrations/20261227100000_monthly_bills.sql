-- Bills for one month after another.

/* p_amount is what the member saw for each flat. A sent bill never changes, so if someone changed the amount meanwhile, nothing is sent. */
create function public.send_bills(p_month date, p_amount bigint) returns int language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin
  perform private.need((select monthly_amount = p_amount from public.society_settings where society_id = s), 'amount_changed');
  return public.send_bills(p_month);
end $$;
grant execute on function public.send_bills(date, bigint) to authenticated;
revoke execute on function public.send_bills(date) from authenticated;

/* As before, but `earlier` is everything owed besides the newest bill: dues from before Nestly, and months not paid. Money pays the oldest first. */
create or replace function public.my_dues() returns table (flat_id uuid, owed bigint, credit bigint, earlier bigint, month date, due_by date, payment text) language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare s uuid := private.my_society();
begin
  if s is null then return; end if;
  perform private.lock(s);
  perform private.give_receipts(s);
  return query
    select m.flat_id, greatest(0, private.owed(m.flat_id)), greatest(0, -private.owed(m.flat_id)),
      greatest(0, private.owed(m.flat_id) - coalesce(last.amount, 0)),
      last.month, last.due_by,
      (select p.state from public.payments p where p.flat_id = m.flat_id and (p.state = 'waiting' or p.reported_at >= m.since::timestamp at time zone 'Asia/Kolkata') order by p.place desc limit 1)
    from private.my_flats() m left join lateral (select b.month, b.due_by, b.amount from public.bills b where b.flat_id = m.flat_id and b.month is not null order by b.month desc limit 1) last on true;
end $$;
