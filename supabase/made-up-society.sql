-- One made-up society for trying the app on the online project. Nobody here is real.
-- Run once on an empty project: npx supabase@3.8.0 db query --remote -f supabase/made-up-society.sql
-- It uses the same actions as the app, so every rule is kept. If any step fails, nothing is saved.
do $made_up$
declare
  s uuid; das uuid := gen_random_uuid(); anita uuid := gen_random_uuid(); flats jsonb;
begin
  if exists (select from public.societies) then raise exception 'This project already has a society. Nothing was changed.'; end if;

  -- A-101 to A-804, B-101 to B-1004, C-101 to C-1204: 120 flats.
  select jsonb_agg(b.name || '-' || (f * 100 + n) order by b.name, f, n) into flats
    from (values ('A', 8), ('B', 10), ('C', 12)) b(name, floors), generate_series(1, b.floors) f, generate_series(1, 4) n;

  s := public.hand_over_society(jsonb_build_object(
    'name', 'Green View', 'monthly_amount', 500000, 'first_phone', '9800000200', 'flats', flats,
    'gates', '[{"number": 1, "phone": "9800000003"}]'::jsonb,
    'people', '[
      {"name": "Mr Das", "phone": "9800000200", "flat": "A-401", "kind": "owner"},
      {"name": "Sarah", "phone": "9800000001", "flat": "B-402", "kind": "owner"},
      {"name": "Anita", "phone": "9800000002", "flat": "B-203", "kind": "owner"},
      {"name": "Tapan", "phone": "9800000005", "flat": "C-204", "kind": "tenant"},
      {"name": "Omar", "phone": "9800000201", "flat": "A-102", "kind": "tenant"},
      {"name": "Dev", "phone": "9800000202", "flat": "B-104", "kind": "owner"},
      {"name": "Mitali", "phone": "9800000203", "flat": "B-104", "kind": "family"},
      {"name": "Kabir", "phone": "9800000204", "flat": "A-301", "kind": "owner"},
      {"name": "Meera", "phone": "9800000205", "flat": "B-503", "kind": "tenant"},
      {"name": "Rina", "phone": "9800000206", "flat": "C-1103", "kind": "owner"}
    ]'::jsonb));

  -- The actions ask who is signed in. These two accounts exist only while this runs.
  insert into auth.users (id, phone, phone_confirmed_at) values (das, '919800000200', now()), (anita, '919800000002', now());

  -- As if both had signed in with a code. Removed again with them, below.
  insert into auth.sessions (id, user_id) values (das, das), (anita, anita);
  insert into auth.mfa_amr_claims (id, session_id, authentication_method, created_at, updated_at) values (gen_random_uuid(), das, 'otp', now(), now()), (gen_random_uuid(), anita, 'otp', now(), now());

  perform set_config('request.jwt.claims', jsonb_build_object('sub', das, 'session_id', das)::text, true);
  perform public.confirm_flats();
  perform public.set_committee((select person_id from public.sign_ins where phone = '919800000002'), true);
  perform public.write_upi('greenview@madeup');
  perform public.add_guard('Ramesh', '1234');
  perform public.add_guard('Bikram', '1234');
  perform public.confirm_people();
  perform public.open_society();

  perform set_config('request.jwt.claims', jsonb_build_object('sub', anita, 'session_id', anita)::text, true);
  perform public.answer_upi((select id from public.upi_changes where society_id = s and state = 'waiting'), true);
  perform public.send_bills(date_trunc('month', private.today())::date);

  perform set_config('request.jwt.claims', '', true);
  delete from auth.users where id in (das, anita);
end $made_up$;
