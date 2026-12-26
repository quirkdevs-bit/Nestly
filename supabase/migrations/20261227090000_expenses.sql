-- Plumbing and gardening as kinds of expense, and expenses that have no bill. A missing bill shows to everyone who sees the accounts.

alter table public.expenses drop constraint expenses_kind_check;
alter table public.expenses add constraint expenses_kind_check
  check (kind in ('Security guards', 'Cleaning', 'Lights and lifts', 'Water tankers', 'Lift service', 'Plumbing', 'Gardening', 'Repairs', 'Something else'));
alter table public.expenses alter column bill_photo drop not null;

-- As before, but the photo may be missing. One that is given must still be this society's own.
create or replace function public.add_expense(p_kind text, p_words text, p_amount bigint, p_paid_on date, p_photo text) returns uuid language plpgsql security definer set search_path = '' as $$
declare s uuid := private.committee(); new_id uuid;
begin
  perform private.need(p_paid_on <= private.today() and p_paid_on >= (private.month_of(private.today()) - interval '2 months')::date, 'wrong_day');
  perform private.need(p_photo is null or exists (select from storage.objects where bucket_id = 'bills' and name = p_photo and name like s::text || '/%'), 'no_photo');
  insert into public.expenses (society_id, kind, words, amount, paid_on, bill_photo, added_by, added_at)
    values (s, p_kind, trim(coalesce(p_words, '')), p_amount, p_paid_on, p_photo, private.my_person(), private.now()) returning id into new_id;
  return new_id;
end $$;
