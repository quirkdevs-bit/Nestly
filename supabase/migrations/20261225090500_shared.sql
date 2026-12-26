-- Broken things, notices, the community hall and safety dates.

create function private.problem_state(p_problem uuid) returns text language sql stable security definer set search_path = '' as $$
  select state from public.problem_steps where problem_id = p_problem and undone_at is null order by id desc limit 1
$$;

create function public.report_problem(p_flat uuid, p_kind text, p_place text, p_words text, p_photo text default null) returns uuid language plpgsql security definer set search_path = '' as $$
declare s uuid := private.my_society(); p uuid;
begin
  perform private.need(exists (select from private.my_flats() where flat_id = p_flat), 'not_allowed');
  perform private.need(p_photo is null or exists (select from storage.objects where bucket_id = 'problems' and name = p_photo and name like s::text || '/' || p_flat::text || '/%'), 'no_photo');
  insert into public.problems (society_id, flat_id, reported_by, reported_at, kind, place, words, photo)
    values (s, p_flat, private.my_person(), private.now(), p_kind, p_place, trim(coalesce(p_words, '')), p_photo) returning id into p;
  insert into public.problem_steps (society_id, problem_id, state, by_person, at) values (s, p, 'new', private.my_person(), private.now());
  return p;
end $$;

/* The committee says someone is coming or it is fixed. The flat says it is fixed, or broken again. */
create function public.answer_problem(p_problem uuid, p_state text) returns void language plpgsql security definer set search_path = '' as $$
declare p public.problems; own boolean; committee boolean; was text;
begin
  select * into p from public.problems where id = p_problem and society_id = private.my_society() for update;
  own := found and private.mine(p.flat_id, p.reported_at);
  committee := p.society_id is not distinct from private.my_committee() and p.id is not null;
  perform private.need(own or committee, 'not_allowed');
  was := private.problem_state(p.id);
  perform private.need(case when was = 'fixed' then own and p_state = 'again'
    when committee and was in ('new', 'again') then p_state in ('coming', 'fixed') else p_state = 'fixed' end, 'already_answered');
  insert into public.problem_steps (society_id, problem_id, state, by_person, at) values (p.society_id, p.id, p_state, private.my_person(), private.now());
  update public.problems set seen = own where id = p.id;
end $$;

/* Takes back this person's own last answer. The step stays on record as undone. */
create function public.undo_problem_answer(p_problem uuid) returns void language plpgsql security definer set search_path = '' as $$
declare p public.problems; last public.problem_steps;
begin
  select * into p from public.problems where id = p_problem and society_id = private.my_society() for update;
  select * into last from public.problem_steps where problem_id = p.id and undone_at is null order by id desc limit 1;
  perform private.need(last.by_person = private.my_person() and last.state <> 'new', 'too_late');
  update public.problem_steps set undone_at = private.now() where id = last.id;
  update public.problems set seen = true where id = p.id;
end $$;

create function public.see_problem(p_problem uuid) returns void language sql security definer set search_path = '' as $$
  update public.problems set seen = true where id = p_problem and not seen and private.mine(flat_id, reported_at)
$$;

create function public.send_notice(p_words text) returns uuid language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee(); n uuid;
begin
  insert into public.notices (society_id, words, written_by, written_at) values (s, trim(p_words), private.my_person(), private.now()) returning id into n;
  insert into public.notice_reads values (n, private.my_person(), s);
  return n;
end $$;

create function public.take_down_notice(p_notice uuid) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin update public.notices set taken_down_by = private.my_person(), taken_down_at = private.now() where id = p_notice and society_id = s and taken_down_at is null; end $$;

create function public.read_notices() returns void language sql security definer set search_path = '' as $$
  insert into public.notice_reads select n.id, private.my_person(), n.society_id from public.notices n where n.society_id = private.my_society() and n.taken_down_at is null on conflict do nothing
$$;

create function public.set_hall(p_on boolean, p_charge bigint) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin update public.society_settings set hall_on = p_on, hall_charge = p_charge where society_id = s; end $$;

/* Day and time only, for everyone: never who asked, or why. */
create function public.hall_times() returns table (day date, part text, state text) language sql stable security definer set search_path = '' as $$
  select b.day, b.part, b.state from public.hall_bookings b where b.society_id = private.my_society() and b.day >= private.today() and b.state in ('asked', 'booked') order by b.day, b.part
$$;

/* A request holds its time until it is answered. */
create function public.ask_for_hall(p_flat uuid, p_day date, p_part text, p_reason text) returns uuid language plpgsql security definer set search_path = '' as $$
declare s uuid := private.my_society(); b uuid;
begin
  perform private.need(exists (select from private.my_flats() where flat_id = p_flat), 'not_allowed');
  perform private.lock(s);
  perform private.need((select hall_on from public.society_settings where society_id = s), 'not_turned_on');
  perform private.need(p_day >= private.today() and p_day < (private.month_of(private.today()) + interval '3 months')::date, 'wrong_day');
  perform private.need(not exists (select from public.hall_bookings where society_id = s and day = p_day and state in ('asked', 'booked') and (part = p_part or 'whole' in (part, p_part))), 'taken');
  insert into public.hall_bookings (society_id, flat_id, asked_by, asked_at, day, part, reason, charge)
    select s, p_flat, private.my_person(), private.now(), p_day, p_part, p_reason, hall_charge from public.society_settings where society_id = s returning id into b;
  return b;
end $$;

create function public.answer_hall(p_booking uuid, p_yes boolean) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee(); b public.hall_bookings;
begin
  select * into b from public.hall_bookings where id = p_booking and society_id = s;
  perform private.need(b.state = 'asked', 'already_answered');
  perform private.need(not private.in_flat(private.my_person(), b.flat_id), 'own_flat');
  update public.hall_bookings set state = case when p_yes then 'booked' else 'refused' end, answered_by = private.my_person() where id = b.id;
end $$;

create function public.cancel_hall(p_booking uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.hall_bookings set state = 'cancelled' where id = p_booking and
    ((private.mine(flat_id, asked_at) and state in ('asked', 'booked')) or (society_id = private.my_committee() and state = 'booked'));
  perform private.need(found, 'already_answered');
end $$;

create function public.add_safety_item(p_kind text, p_place text, p_due_on date) returns uuid language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee(); i uuid;
begin
  insert into public.safety_items (society_id, kind, place, due_on) values (s, p_kind, trim(p_place), p_due_on) returning id into i;
  return i;
end $$;

create function public.renew_safety_item(p_item uuid, p_due_on date) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin
  perform private.need(p_due_on > private.today(), 'wrong_day');
  update public.safety_items set due_on = p_due_on, renewed_by = private.my_person(), renewed_on = private.today() where id = p_item and society_id = s and removed_at is null;
  perform private.need(found, 'no_such_item');
end $$;

create function public.remove_safety_item(p_item uuid) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee();
begin update public.safety_items set removed_at = private.now() where id = p_item and society_id = s and removed_at is null; end $$;

grant execute on function public.report_problem(uuid, text, text, text, text), public.answer_problem(uuid, text), public.undo_problem_answer(uuid), public.see_problem(uuid), public.send_notice(text),
  public.take_down_notice(uuid), public.read_notices(), public.set_hall(boolean, bigint), public.hall_times(), public.ask_for_hall(uuid, date, text, text), public.answer_hall(uuid, boolean),
  public.cancel_hall(uuid), public.add_safety_item(text, text, date), public.renew_safety_item(uuid, date), public.remove_safety_item(uuid) to authenticated;
