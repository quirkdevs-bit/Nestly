-- Faster reading. Nobody sees anything more or less than before.
-- Each rule asks first whether the row is one of this person's own flats, which is looked up once. Only those rows then get the slower question of whether it was made since they moved in.
-- Before, that question was asked for every row of every society.

alter policy "own flat, committee" on public.bills using (society_id = (select private.my_committee()) or flat_id in (select flat_id from private.my_flats()) and private.mine(flat_id, sent_at));
alter policy "own flat, committee" on public.payments using (society_id = (select private.my_committee()) or flat_id in (select flat_id from private.my_flats()) and private.mine(flat_id, reported_at));
alter policy "own flat, committee" on public.receipts using (society_id = (select private.my_committee()) or flat_id in (select flat_id from private.my_flats()) and private.mine(flat_id, given_at));
alter policy "own flat, committee" on public.problems using (society_id = (select private.my_committee()) or flat_id in (select flat_id from private.my_flats()) and private.mine(flat_id, reported_at));
alter policy "own flat, committee" on public.hall_bookings using (society_id = (select private.my_committee()) or flat_id in (select flat_id from private.my_flats()) and private.mine(flat_id, asked_at));
alter policy "home" on public.guest_codes using (flat_id in (select flat_id from private.my_flats()) and private.mine_at_home(flat_id, made_at));
alter policy "home, gate on shift" on public.visits using (
  (logged_at > private.now() - interval '90 days' and flat_id in (select flat_id from private.my_flats()) and private.mine_at_home(flat_id, logged_at))
  or (society_id = (select private.gate_society()) and (select private.my_shift()) is not null
    and (logged_at > private.now() - interval '24 hours' or (answer = 'in' and left_at is null))));
