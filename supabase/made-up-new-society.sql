-- A second made-up society, Palm Court, handed over but not set up yet. For trying the setup on the online project. Nobody here is real.
-- Run once: npx supabase@3.8.0 db query --remote -f supabase/made-up-new-society.sql
-- Farida (9800000004) sets it up. Rekha (9800000103) can join the committee and confirm the UPI ID. Each needs a test code first: see docs/03-server.md.
do $made_up$
declare flats jsonb;
begin
  if exists (select from public.societies where name = 'Palm Court') then raise exception 'Palm Court is here already. Nothing was changed.'; end if;

  -- A-101 to A-304 and B-101 to B-304: 24 flats.
  select jsonb_agg(b || '-' || (f * 100 + n) order by b, f, n) into flats
    from unnest(array['A', 'B']) b, generate_series(1, 3) f, generate_series(1, 4) n;

  perform public.hand_over_society(jsonb_build_object(
    'name', 'Palm Court', 'monthly_amount', 400000, 'first_phone', '9800000004', 'flats', flats,
    'gates', '[{"number": 1, "phone": "9800000006"}]'::jsonb,
    'earlier_dues', '[{"flat": "A-103", "amount": 500000}, {"flat": "A-302", "amount": 1250000}, {"flat": "B-104", "amount": 250000}]'::jsonb,
    'people', '[
      {"name": "Farida", "phone": "9800000004", "flat": "A-101", "kind": "owner"},
      {"name": "Bimal", "phone": "9800000102", "flat": "A-102", "kind": "owner"},
      {"name": "Rekha", "phone": "9800000103", "flat": "A-103", "kind": "owner"},
      {"name": "Joseph", "phone": "9800000104", "flat": "A-104", "kind": "tenant"},
      {"name": "Lakhi", "phone": "9800000105", "flat": "A-201", "kind": "owner"},
      {"name": "Paul", "phone": "9800000110", "flat": "A-302", "kind": "owner"},
      {"name": "Tapan", "phone": "9800000116", "flat": "B-104", "kind": "owner"}
    ]'::jsonb));
end $made_up$;
