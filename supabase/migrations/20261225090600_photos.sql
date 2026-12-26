-- Private photos, and who may sign up at all.

-- bills/<society>/<file> and problems/<society>/<flat>/<file>. Nobody can change or delete a photo from the app.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('bills', 'bills', false, 10485760, array['image/jpeg', 'image/png', 'image/webp']),
  ('problems', 'problems', false, 10485760, array['image/jpeg', 'image/png', 'image/webp']);

create policy "committee adds bills" on storage.objects for insert to authenticated
  with check (bucket_id = 'bills' and (storage.foldername(name))[1] = (select private.my_committee())::text);
create policy "a flat adds photos of its problems" on storage.objects for insert to authenticated
  with check (bucket_id = 'problems' and (storage.foldername(name))[1] = (select private.my_society())::text and (storage.foldername(name))[2] in (select flat_id::text from private.my_flats()));

-- A photo opens for whoever can read the record it belongs to: the rules of that table apply inside.
create policy "see bills" on storage.objects for select to authenticated using (bucket_id = 'bills' and name in (select bill_photo from public.expenses));
create policy "see problem photos" on storage.objects for select to authenticated using (bucket_id = 'problems' and name in (select photo from public.problems));

/* Supabase calls this before it makes a sign-in. A number on no list gets no account.
   Turn it on under Authentication, Hooks, "Before User Created". */
create function private.before_user_created(event jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if exists (select from public.sign_ins where phone = ltrim(event #>> '{user,phone}', '+')) then return '{}'; end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'not_listed'));
end $$;
grant usage on schema private to supabase_auth_admin;
grant execute on function private.before_user_created(jsonb) to supabase_auth_admin;
