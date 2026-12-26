-- UPI ID, bills, payments, receipts, expenses and statements.

/* The old UPI ID stays in use until someone from another flat confirms the new one. */
create function public.write_upi(p_upi text) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin
  update public.upi_changes set state = 'replaced', answered_by = private.my_person(), answered_at = private.now() where society_id = s and state = 'waiting';
  insert into public.upi_changes (society_id, old_id, new_id, entered_by, entered_at)
    select s, upi_id, trim(p_upi), private.my_person(), private.now() from public.society_settings where society_id = s;
end $$;

create function public.answer_upi(p_change uuid, p_right boolean) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee(); c public.upi_changes;
begin
  select * into c from public.upi_changes where id = p_change and society_id = s and state = 'waiting';
  perform private.need(found, 'already_answered');
  perform private.need(c.entered_by <> private.my_person() and not private.shares_flat(c.entered_by, private.my_person()), 'needs_another_flat');
  update public.upi_changes set state = case when p_right then 'confirmed' else 'refused' end, answered_by = private.my_person(), answered_at = private.now() where id = c.id;
  if p_right then update public.society_settings set upi_id = c.new_id where society_id = s; end if;
end $$;

create function public.set_monthly_amount(p_amount bigint) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin update public.society_settings set monthly_amount = p_amount where society_id = s; end $$;

create function public.set_tenants_see_accounts(p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin update public.society_settings set tenants_see_accounts = p_on where society_id = s; end $$;

create function public.check_earlier_due(p_flat uuid, p_amount bigint) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin
  perform private.need(not private.in_flat(private.my_person(), p_flat), 'own_flat');
  update public.earlier_dues d set amount = p_amount, checked_by = private.my_person()
    where d.flat_id = p_flat and d.society_id = s and d.checked_by is null and not exists (select from public.bills b where b.society_id = s);
  perform private.need(found, 'already_answered');
end $$;

/* Sending twice changes nothing: a flat already billed for the month is skipped. Returns how many bills were new. */
create function public.send_bills(p_month date) returns int language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee(); n int; last_day date := (p_month + interval '1 month - 1 day')::date;
begin
  perform private.need((select opened_at is not null from public.societies where id = s), 'not_open');
  perform private.need(p_month in (private.month_of(private.today()), (private.month_of(private.today()) + interval '1 month')::date), 'wrong_month');
  perform private.need((select upi_id is not null from public.society_settings where society_id = s), 'no_upi');
  perform private.need(not exists (select from public.earlier_dues where society_id = s and checked_by is null), 'dues_not_checked');
  insert into public.bills (society_id, flat_id, month, amount, due_by, sent_by, sent_at)
    select s, d.flat_id, null, d.amount, last_day, private.my_person(), private.now() from public.earlier_dues d where d.society_id = s and d.amount > 0
    on conflict do nothing;
  insert into public.bills (society_id, flat_id, month, amount, due_by, sent_by, sent_at)
    select s, f.id, p_month, e.monthly_amount, last_day, private.my_person(), private.now() from public.flats f join public.society_settings e on e.society_id = f.society_id where f.society_id = s
    on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

/* A payment counts once it is found, unless a later record corrects it. */
create function private.counts(p public.payments) returns boolean language sql stable security definer set search_path = '' as $$
  select p.state = 'found' and not exists (select from public.payments c where c.corrects = p.id)
$$;

/* Bills minus payments found, without credit held for people who left. Below zero is credit. Never stored. */
create function private.owed(p_flat uuid) returns bigint language sql stable security definer set search_path = '' as $$
  select (coalesce((select sum(amount) from public.bills where flat_id = p_flat), 0) - coalesce((select sum(p.found_amount) from public.payments p where p.flat_id = p_flat and private.counts(p)), 0)
    + coalesce((select sum(amount) from public.held_credits where flat_id = p_flat), 0))::bigint
$$;

/* Whoever made this payment has left, and so has everyone who lived with them then. Someone who came later, or an owner elsewhere, has no claim to it. */
create function private.payer_left(p public.payments) returns boolean language sql stable security definer set search_path = '' as $$
  select not private.in_flat(p.reported_by, p.flat_id) and not exists (
    select from public.residences r where r.flat_id = p.flat_id and r.lives_here and r.ended_on is null and r.first_day < private.day(p.reported_at))
$$;

/* Takes credit of people who left out of the flat's account, as it stood on p_day. Bills use up the oldest payments, so credit is what the newest ones left over. */
create function private.hold_credit(p_flat uuid, p_day date) returns void language plpgsql security definer set search_path = '' as $$
declare p public.payments; spare bigint; part bigint;
begin
  select coalesce(sum(x.found_amount - coalesce(h.amount, 0)), 0) into spare from public.payments x left join public.held_credits h on h.payment_id = x.id
    where x.flat_id = p_flat and private.counts(x) and private.day(x.reported_at) <= p_day;
  spare := spare - coalesce((select sum(amount) from public.bills where flat_id = p_flat and private.day(sent_at) <= p_day), 0);
  for p in select * from public.payments x where x.flat_id = p_flat and private.counts(x) and private.day(x.reported_at) <= p_day
    and not exists (select from public.held_credits h where h.payment_id = x.id) order by x.place desc loop
    exit when spare <= 0;
    part := least(spare, p.found_amount);
    spare := spare - part;
    if private.payer_left(p) then
      insert into public.held_credits (society_id, flat_id, payment_id, amount, held_at, phone)
        values (p.society_id, p_flat, p.id, part, private.now(), (select i.phone from public.sign_ins i where i.person_id = p.reported_by));
    end if;
  end loop;
end $$;

/* The same for a payment that is only found after the people who made it left. Bills sent since then are not theirs. */
create function private.hold_late(p_payment uuid) returns void language plpgsql security definer set search_path = '' as $$
declare p public.payments; last_day date;
begin
  select * into p from public.payments where id = p_payment;
  if not private.payer_left(p) then return; end if;
  select max(r.ended_on) into last_day from public.residences r where r.flat_id = p.flat_id and r.first_day <= private.day(p.reported_at) and r.ended_on >= private.day(p.reported_at);
  perform private.hold_credit(p.flat_id, last_day);
end $$;

/* An answer about a payment can't change once its credit has been paid back. */
create function private.drop_held(p_payment uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need(not exists (select from public.held_credits where payment_id = p_payment and paid_back_on is not null), 'already_paid_back');
  delete from public.held_credits where payment_id = p_payment;
end $$;

/* Receipts for payments whose Undo has closed: after 5 minutes, or at once for the person who has moved on. */
create function private.give_receipts(s uuid, p_done uuid default null) returns void language plpgsql security definer set search_path = '' as $$
declare p public.payments;
begin
  for p in select * from public.payments x where x.society_id = s and private.counts(x)
    and (x.checked_by = p_done or x.checked_at < private.now() - interval '5 minutes')
    and not exists (select from public.receipts r where r.payment_id = x.id) order by x.checked_at, x.place loop
    insert into public.receipts (society_id, flat_id, payment_id, number, amount, credit_left, given_at)
      values (s, p.flat_id, p.id, (select coalesce(max(number), 0) + 1 from public.receipts where society_id = s), p.found_amount,
        greatest(0, -private.owed(p.flat_id)) + coalesce((select h.amount from public.held_credits h where h.payment_id = p.id), 0), private.now());
  end loop;
end $$;

/* What each of this person's flats owes, including anything unpaid from before they came. A payment being checked shows even if the last resident made it, so that nobody pays twice. */
create function public.my_dues() returns table (flat_id uuid, owed bigint, credit bigint, earlier bigint, month date, due_by date, payment text) language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare s uuid := private.my_society();
begin
  if s is null then return; end if;
  perform private.lock(s);
  perform private.give_receipts(s);
  return query
    select m.flat_id, greatest(0, private.owed(m.flat_id)), greatest(0, -private.owed(m.flat_id)),
      greatest(0, coalesce((select b.amount from public.bills b where b.flat_id = m.flat_id and b.month is null), 0)
        - coalesce((select sum(p.found_amount) from public.payments p where p.flat_id = m.flat_id and private.counts(p)), 0))::bigint,
      last.month, last.due_by,
      (select p.state from public.payments p where p.flat_id = m.flat_id and (p.state = 'waiting' or p.reported_at >= m.since::timestamp at time zone 'Asia/Kolkata') order by p.place desc limit 1)
    from private.my_flats() m left join lateral (select b.month, b.due_by from public.bills b where b.flat_id = m.flat_id and b.month is not null order by b.month desc limit 1) last on true;
end $$;

/* What every flat owes, for the committee. */
create function public.society_dues() returns table (flat_id uuid, billed bigint, owed bigint, credit bigint) language sql stable security definer set search_path = '' as $$
  select f.id, coalesce((select sum(amount) from public.bills b where b.flat_id = f.id), 0)::bigint, greatest(0, private.owed(f.id)), greatest(0, -private.owed(f.id))
  from public.flats f where f.society_id = private.my_committee()
$$;

/* A resident only says that they paid. One report at a time: a second would be a second payment. */
create function public.report_payment(p_flat uuid, p_amount bigint, p_sure boolean, p_reference text default null) returns uuid language plpgsql security definer set search_path = '' as $$
declare s uuid := private.my_society(); new_id uuid;
begin
  perform private.need(exists (select from private.my_flats() where flat_id = p_flat), 'not_allowed');
  perform private.lock(s);
  perform private.need(private.owed(p_flat) > 0, 'nothing_due');
  perform private.need(not exists (select from public.payments where flat_id = p_flat and state = 'waiting'), 'already_reported');
  update public.payments set state = 'closed' where flat_id = p_flat and state = 'missing';
  begin
    insert into public.payments (society_id, flat_id, amount, sure, reference, reported_by, reported_at)
      values (s, p_flat, p_amount, p_sure, nullif(upper(regexp_replace(coalesce(p_reference, ''), '\s', '', 'g')), ''), private.my_person(), private.now()) returning id into new_id;
  exception when unique_violation then perform private.refuse('reference_used');
  end;
  return new_id;
end $$;

/* The resident agrees that no money left their account, so they can pay again. */
create function public.accept_missing(p_flat uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need(exists (select from private.my_flats() where flat_id = p_flat), 'not_allowed');
  perform private.lock(private.my_society());
  update public.payments set state = 'closed' where flat_id = p_flat and state = 'missing';
end $$;

/* Never for a flat the member belongs to. The amount is what reached the bank. */
create function public.check_payment(p_payment uuid, p_found boolean, p_amount bigint default null) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee(); p public.payments;
begin
  select * into p from public.payments where id = p_payment and society_id = s;
  perform private.need(found, 'no_such_payment');
  perform private.need(not private.in_flat(private.my_person(), p.flat_id), 'own_flat');
  perform private.need(p.state = 'waiting', 'already_answered');
  perform private.give_receipts(s, private.my_person()); -- The next answer closes Undo for the one before.
  update public.payments set state = case when p_found then 'found' else 'missing' end, found_amount = case when p_found then coalesce(p_amount, p.amount) end,
    checked_by = private.my_person(), checked_at = private.now() where id = p.id;
  if p_found then perform private.hold_late(p.id); end if;
end $$;

/* Only this person's own latest answer, and only until Undo closes. */
create function public.undo_check(p_payment uuid) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin
  perform private.drop_held(p_payment) where exists (select from public.payments where id = p_payment and society_id = s);
  update public.payments p set state = 'waiting', found_amount = null, checked_by = null, checked_at = null
    where p.id = p_payment and p.society_id = s and p.corrects is null and p.state in ('found', 'missing') and p.checked_by = private.my_person() and p.checked_at > private.now() - interval '5 minutes'
      and not exists (select from public.receipts r where r.payment_id = p.id)
      and not exists (select from public.payments q where q.checked_by = p.checked_by and q.checked_at > p.checked_at);
  perform private.need(found, 'too_late');
end $$;

/* The member has left the screen, so Undo closes and receipts go out. */
create function public.finish_checking() returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin perform private.give_receipts(s, private.my_person()); end $$;

/* Puts a wrong answer right after Undo has closed. Both records stay. */
create function public.correct_payment(p_payment uuid, p_amount bigint default null) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee(); p public.payments; now_found boolean; new_id uuid;
begin
  select * into p from public.payments where id = p_payment and society_id = s;
  perform private.need(found and p.state <> 'waiting' and not exists (select from public.payments c where c.corrects = p_payment), 'no_such_payment');
  perform private.need(not private.in_flat(private.my_person(), p.flat_id), 'own_flat');
  now_found := p.state <> 'found';
  perform private.drop_held(p.id);
  if p.state = 'missing' then update public.payments set state = 'closed' where id = p.id; end if;
  insert into public.payments (society_id, flat_id, amount, found_amount, sure, reported_by, reported_at, state, checked_by, checked_at, corrects)
    values (s, p.flat_id, p.amount, case when now_found then coalesce(p_amount, p.amount) end, p.sure, p.reported_by, p.reported_at, case when now_found then 'found' else 'missing' end, private.my_person(), private.now(), p.id) returning id into new_id;
  if now_found then perform private.hold_late(new_id); end if;
end $$;

/* The society has sent held credit back to whoever paid it. It then counts as money spent. Never by someone who lived in that flat. */
create function public.pay_back_credit(p_credit uuid, p_paid_on date) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee(); h public.held_credits;
begin
  select * into h from public.held_credits where id = p_credit and society_id = s and paid_back_on is null;
  perform private.need(found, 'already_answered');
  perform private.need(not exists (select from public.residences where person_id = private.my_person() and flat_id = h.flat_id), 'own_flat');
  perform private.need(p_paid_on between private.day(h.held_at) and private.today(), 'wrong_day');
  update public.held_credits set paid_back_on = p_paid_on, paid_back_by = private.my_person() where id = h.id;
end $$;

/* It was recorded by mistake. The record of changes keeps both. */
create function public.undo_pay_back(p_credit uuid) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin
  update public.held_credits set paid_back_on = null, paid_back_by = null where id = p_credit and society_id = s and paid_back_on is not null;
  perform private.need(found, 'already_answered');
end $$;

create function public.note_reminder(p_flat uuid) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin
  perform private.need_flat(s, p_flat);
  perform private.need(private.owed(p_flat) > 0 and not exists (select from public.payments where flat_id = p_flat and state = 'waiting'), 'nothing_to_remind');
  insert into public.reminders (society_id, flat_id, opened_by, opened_at) values (s, p_flat, private.my_person(), private.now());
end $$;

-- Accounts -------------------------------------------------------------------

/* The photo must already be in the society's own folder. */
create function public.add_expense(p_kind text, p_words text, p_amount bigint, p_paid_on date, p_photo text) returns uuid language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee(); new_id uuid;
begin
  perform private.need(p_paid_on <= private.today() and p_paid_on >= (private.month_of(private.today()) - interval '2 months')::date, 'wrong_day');
  perform private.need(exists (select from storage.objects where bucket_id = 'bills' and name = p_photo and name like s::text || '/%'), 'no_photo');
  insert into public.expenses (society_id, kind, words, amount, paid_on, bill_photo, added_by, added_at)
    values (s, p_kind, trim(coalesce(p_words, '')), p_amount, p_paid_on, p_photo, private.my_person(), private.now()) returning id into new_id;
  return new_id;
end $$;

create function public.cancel_expense(p_expense uuid, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin
  update public.expenses set cancelled_by = private.my_person(), cancelled_at = private.now(), cancel_reason = p_reason where id = p_expense and society_id = s and cancelled_at is null;
  perform private.need(found, 'already_answered');
end $$;

create function private.money_in(s uuid, p_month date) returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce(sum(p.found_amount), 0)::bigint from public.payments p where p.society_id = s and private.counts(p) and private.month_of(private.day(p.reported_at)) = p_month
$$;
create function private.money_out(s uuid, p_month date) returns bigint language sql stable security definer set search_path = '' as $$
  select (coalesce((select sum(amount) from public.expenses where society_id = s and cancelled_at is null and private.month_of(paid_on) = p_month), 0)
    + coalesce((select sum(amount) from public.held_credits where society_id = s and private.month_of(paid_back_on) = p_month), 0))::bigint
$$;

/* Totals only: nobody learns what another flat paid. */
create function public.month_totals(p_month date) returns table (received bigint, spent bigint) language sql stable security definer set search_path = '' as $$
  select private.money_in(s, p_month), private.money_out(s, p_month) from private.my_accounts() s where s is not null
$$;

create function public.write_opening(p_amount bigint) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin
  perform private.need(not exists (select from public.statements where society_id = s), 'already_published');
  update public.society_setup set opening_month = coalesce(opening_month, private.month_of(private.today())), opening_balance = p_amount, opening_by = private.my_person() where society_id = s;
end $$;

/* The next statement as it stands now. Changes to months already published come in as one correction. */
create function private.draft(s uuid) returns table (month date, opening bigint, received bigint, correction bigint, spent bigint, kinds jsonb) language sql stable security definer set search_path = '' as $$
  with last as (select * from public.statements where society_id = s order by month desc limit 1),
  next as (
    select coalesce((select (month + interval '1 month')::date from last), opening_month) as month, coalesce((select closing from last), opening_balance) as opening
    from public.society_setup where society_id = s
  )
  select n.month, n.opening, private.money_in(s, n.month),
    coalesce((select sum(private.money_in(s, t.month) - private.money_out(s, t.month) - (t.received - t.spent + t.correction)) from public.statements t where t.society_id = s), 0)::bigint,
    private.money_out(s, n.month),
    coalesce((select jsonb_agg(jsonb_build_object('kind', k.kind, 'amount', k.amount) order by k.amount desc) from (
      select e.kind, sum(e.amount) as amount from public.expenses e where e.society_id = s and e.cancelled_at is null and private.month_of(e.paid_on) = n.month group by e.kind
      union all select 'Credit paid back', sum(h.amount) from public.held_credits h where h.society_id = s and private.month_of(h.paid_back_on) = n.month having count(*) > 0) k), '[]')
  from next n where n.month is not null
$$;

create function public.draft_statement() returns table (month date, opening bigint, received bigint, correction bigint, spent bigint, kinds jsonb) language sql stable security definer set search_path = '' as $$
  select d.* from private.my_committee() s cross join lateral private.draft(s) d where s is not null
$$;

/* p_closing is the figure the member compared with the bank. If anything changed since, nothing is published. */
create function public.publish_statement(p_month date, p_other bigint, p_other_words text, p_closing bigint) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee(); d record; words text := trim(coalesce(p_other_words, '')); other bigint := coalesce(p_other, 0);
begin
  select * into d from private.draft(s);
  perform private.need(found and d.month = p_month and d.month < private.month_of(private.today()), 'wrong_month');
  perform private.need(d.opening + d.received + other + d.correction - d.spent = p_closing, 'figures_changed');
  insert into public.statements (society_id, month, opening, received, other, other_words, correction, spent, kinds, closing, published_by, published_at)
    values (s, d.month, d.opening, d.received, other, words, d.correction, d.spent, d.kinds, p_closing, private.my_person(), private.now());
end $$;

grant execute on function public.write_upi(text), public.answer_upi(uuid, boolean), public.set_monthly_amount(bigint), public.set_tenants_see_accounts(boolean), public.check_earlier_due(uuid, bigint),
  public.send_bills(date), public.my_dues(), public.society_dues(), public.report_payment(uuid, bigint, boolean, text), public.accept_missing(uuid), public.check_payment(uuid, boolean, bigint),
  public.undo_check(uuid), public.finish_checking(), public.correct_payment(uuid, bigint), public.pay_back_credit(uuid, date), public.undo_pay_back(uuid), public.note_reminder(uuid), public.add_expense(text, text, bigint, date, text), public.cancel_expense(uuid, text),
  public.month_totals(date), public.write_opening(bigint), public.draft_statement(), public.publish_statement(date, bigint, text, bigint) to authenticated;
