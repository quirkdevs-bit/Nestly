-- Phone alerts for new bills and notices.

/* What has been told already. `what` is a notice, or a month's bills. */
create table private.news_alerts (
  society_id uuid not null references public.societies on delete cascade,
  what text not null,
  alerted_at timestamptz not null,
  primary key (society_id, what)
);
alter table private.news_alerts enable row level security;

/* The phones to tell about a notice, or about the month's bills that p_id is one of: everyone in the society except the sender, and for bills only flats that owe something.
   Once, however often it is asked, and only within an hour of sending. One value rather than rows, because the server cuts off a list after 1,000 rows. */
create function public.take_news_alerts(p_kind text, p_id uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s uuid; sender uuid; key text; bills_month date; pay_by date;
begin
  if p_kind = 'notice' then
    select n.society_id, n.written_by, 'notice ' || n.id into s, sender, key
      from public.notices n where n.id = p_id and n.taken_down_at is null and n.written_at > private.now() - interval '1 hour';
  elsif p_kind = 'bill' then
    select b.society_id, b.sent_by, 'bills ' || b.month, b.month, b.due_by into s, sender, key, bills_month, pay_by
      from public.bills b where b.id = p_id and b.month is not null and b.sent_at > private.now() - interval '1 hour';
  end if;
  if s is null then return '[]'; end if;
  insert into private.news_alerts values (s, key, private.now()) on conflict do nothing;
  if not found then return '[]'; end if;
  return (
    with told as materialized (
      select f.id from public.flats f where f.society_id = s
        and (p_kind = 'notice' or (private.owed(f.id) > 0 and exists (select from public.bills b where b.flat_id = f.id and b.month = bills_month)))
    )
    select coalesce(jsonb_agg(jsonb_build_object('token', a.token, 'language', a.language, 'month', bills_month, 'due_by', pay_by)), '[]')
      from private.alert_phones a
      where a.person_id <> sender and exists (select from public.residences r
        where r.person_id = a.person_id and r.flat_id in (select id from told) and r.first_day <= private.today() and (r.ended_on is null or r.ended_on > private.today())));
end $$;
revoke execute on function public.take_news_alerts(text, uuid) from public, anon, authenticated;
grant execute on function public.take_news_alerts(text, uuid) to service_role;
