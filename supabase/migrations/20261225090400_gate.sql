-- Shifts, visitors and guest codes. Wrong PINs and codes come back as a result, not an error: an error would also undo the count of tries.

/* The gate's open shift. Everyone else is refused. */
create function private.guard() returns public.shifts language plpgsql set search_path = '' as $$
declare h public.shifts;
begin
  select * into h from public.shifts where id = private.my_shift();
  perform private.need(found, 'no_shift');
  return h;
end $$;

/* 'ok', 'wrong' or 'locked'. Five wrong tries lock the guard for 15 minutes. */
create function public.start_shift(p_guard uuid, p_pin text) returns text language plpgsql security definer set search_path = '' as $$
declare g uuid := private.my_gate(); s uuid := private.gate_society(); k private.guard_pins;
begin
  perform private.need(g is not null and exists (select from public.guards where id = p_guard and society_id = s and ended_on is null), 'not_allowed');
  select * into k from private.guard_pins where guard_id = p_guard for update;
  if k.locked_until > private.now() then return 'locked'; end if;
  if extensions.crypt(p_pin, k.hash) is distinct from k.hash then
    update private.guard_pins set tries = case when k.tries >= 4 then 0 else k.tries + 1 end, locked_until = case when k.tries >= 4 then private.now() + interval '15 minutes' end where guard_id = p_guard;
    return case when k.tries >= 4 then 'locked' else 'wrong' end;
  end if;
  update private.guard_pins set tries = 0, locked_until = null where guard_id = p_guard;
  update public.shifts set ended_at = private.now() where gate_id = g and ended_at is null;
  insert into public.shifts (society_id, gate_id, guard_id, started_at) values (s, g, p_guard, private.now());
  return 'ok';
end $$;

create function public.end_shift() returns void language plpgsql security definer set search_path = '' as $$
begin update public.shifts set ended_at = private.now() where id = private.my_shift(); end $$;

/* p_entry is the phone's own number for this entry: sending it again gives back the same visit. */
create function public.log_visit(p_entry uuid, p_flat uuid, p_name text, p_phone text, p_reason text) returns uuid language plpgsql security definer set search_path = '' as $$
declare h public.shifts := private.guard(); v uuid;
begin
  perform private.need_flat(h.society_id, p_flat);
  perform private.need(p_phone ~ '^[6-9][0-9]{9}$', 'wrong_phone');
  insert into public.visits (society_id, flat_id, shift_id, phone_entry, name, phone, reason, logged_at)
    values (h.society_id, p_flat, h.id, p_entry, trim(p_name), p_phone, p_reason, private.now()) on conflict (society_id, phone_entry) do nothing;
  select id into v from public.visits where society_id = h.society_id and phone_entry = p_entry;
  return v;
end $$;

/* By someone who lives in the flat. The first answer stands, and is what comes back. */
create function public.answer_visit(p_visit uuid, p_let_in boolean) returns text language plpgsql security definer set search_path = '' as $$
declare v public.visits;
begin
  select * into v from public.visits where id = p_visit and private.mine_at_home(flat_id, logged_at) for update;
  perform private.need(found, 'not_allowed');
  if v.answer is not null then return v.answer; end if;
  update public.visits set answer = case when p_let_in then 'in' else 'out' end, answered_how = 'app', answered_by = private.my_person(), answered_at = private.now() where id = v.id;
  return case when p_let_in then 'in' else 'out' end;
end $$;

/* What the flat said by phone: after 60 seconds without an answer, or when the flat calls to change its answer. 'none' means nobody picked up. */
create function public.answer_by_phone(p_visit uuid, p_answer text) returns void language plpgsql security definer set search_path = '' as $$
declare h public.shifts := private.guard(); v public.visits;
begin
  select * into v from public.visits where id = p_visit and society_id = h.society_id and left_at is null for update;
  perform private.need(found, 'no_such_visit');
  perform private.need(case when v.answer is null then v.logged_at <= private.now() - interval '60 seconds' else v.answered_how <> 'code' and p_answer <> 'none' end, 'too_early');
  update public.visits set answer = p_answer, answered_how = 'phone', answered_by = null, answered_at = private.now() where id = v.id;
end $$;

/* One number to call, only while a visitor waits for that flat. */
create function public.number_to_call(p_visit uuid) returns table (name text, phone text) language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare h public.shifts := private.guard();
begin
  return query select p.name, right(i.phone, 10)
    from public.visits v join public.residences r on r.flat_id = v.flat_id and r.lives_here and r.ended_on is null join public.people p on p.id = r.person_id join public.sign_ins i on i.person_id = p.id
    where v.id = p_visit and v.society_id = h.society_id and v.answer is null and v.logged_at > private.now() - interval '1 hour'
    order by r.kind = 'family', r.first_day, p.id limit 1;
end $$;

create function public.record_exit(p_visit uuid, p_left boolean default true) returns void language plpgsql security definer set search_path = '' as $$
declare h public.shifts := private.guard();
begin
  update public.visits set left_at = case when p_left then private.now() end
    where id = p_visit and society_id = h.society_id and answer = 'in' and (left_at is null or left_at > private.now() - interval '1 hour');
  perform private.need(found, 'no_such_visit');
end $$;

/* Days and how many visitors, for the whole society. The committee gets nothing finer. */
create function public.visit_counts(p_from date, p_to date) returns table (day date, visits bigint) language sql stable security definer set search_path = '' as $$
  select private.day(v.logged_at), count(*) from public.visits v where v.society_id = private.my_committee() and private.day(v.logged_at) between p_from and p_to group by 1 order by 1
$$;

create function private.hash_code(s uuid, p_code text) returns text language sql stable security definer set search_path = '' as $$
  select encode(extensions.hmac(p_code, salt, 'sha256'), 'hex') from private.salts where society_id = s
$$;

/* Six digits for one guest, today only. The code is shown once and kept scrambled. */
create function public.make_guest_code(p_flat uuid, p_name text) returns table (id uuid, code text) language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare s uuid := private.my_society(); new_id uuid; c text; n int;
begin
  perform private.need(private.mine_at_home(p_flat, private.now()), 'not_allowed');
  perform private.lock(s);
  perform private.need((select count(*) < 20 from public.guest_codes g where g.flat_id = p_flat and g.day = private.today()), 'too_many');
  insert into public.guest_codes (society_id, flat_id, name, day, made_by, made_at) values (s, p_flat, trim(p_name), private.today(), private.my_person(), private.now()) returning guest_codes.id into new_id;
  loop
    c := (100000 + ('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint % 900000)::text;
    insert into private.guest_code_hashes (code_id, society_id, day, hash) values (new_id, s, private.today(), private.hash_code(s, c)) on conflict do nothing;
    get diagnostics n = row_count;
    exit when n = 1;
  end loop;
  return query select new_id, c;
end $$;

create function public.cancel_guest_code(p_code uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.guest_codes set cancelled_at = private.now() where id = p_code and private.mine_at_home(flat_id, made_at) and used_at is null and cancelled_at is null;
  perform private.need(found, 'too_late');
end $$;

/* Checked and used in one step. The result is 'in', 'wrong', 'old', 'used' or 'locked'. Five wrong tries stop this gate's codes for 5 minutes. */
create function public.use_guest_code(p_code text) returns table (result text, visit uuid, name text, flat_id uuid) language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare h public.shifts := private.guard(); t private.gate_tries; g public.guest_codes; v uuid;
begin
  insert into private.gate_tries (gate_id) values (h.gate_id) on conflict do nothing;
  select * into t from private.gate_tries where gate_id = h.gate_id for update;
  if t.locked_until > private.now() then return query select 'locked', null::uuid, null::text, null::uuid; return; end if;
  select c.* into g from public.guest_codes c join private.guest_code_hashes k on k.code_id = c.id
    where k.society_id = h.society_id and k.hash = private.hash_code(h.society_id, p_code) order by c.day desc limit 1 for update of c;
  if g.id is null or g.cancelled_at is not null or g.day <> private.today() or g.used_at is not null then
    update private.gate_tries set tries = case when t.tries >= 4 then 0 else t.tries + 1 end, locked_until = case when t.tries >= 4 then private.now() + interval '5 minutes' end where gate_id = h.gate_id;
    return query select case when g.id is null or g.cancelled_at is not null then 'wrong' when g.used_at is not null then 'used' else 'old' end, null::uuid, null::text, null::uuid;
    return;
  end if;
  update private.gate_tries set tries = 0, locked_until = null where gate_id = h.gate_id;
  update public.guest_codes set used_at = private.now() where id = g.id;
  insert into public.visits (society_id, flat_id, shift_id, phone_entry, name, reason, code_id, logged_at, answer, answered_how, answered_by, answered_at)
    values (h.society_id, g.flat_id, h.id, gen_random_uuid(), g.name, 'Guest', g.id, private.now(), 'in', 'code', g.made_by, private.now()) returning visits.id into v;
  return query select 'in', v, g.name, g.flat_id;
end $$;

grant execute on function public.start_shift(uuid, text), public.end_shift(), public.log_visit(uuid, uuid, text, text, text), public.answer_visit(uuid, boolean), public.answer_by_phone(uuid, text),
  public.number_to_call(uuid), public.record_exit(uuid, boolean), public.visit_counts(date, date), public.make_guest_code(uuid, text), public.cancel_guest_code(uuid), public.use_guest_code(text) to authenticated;
