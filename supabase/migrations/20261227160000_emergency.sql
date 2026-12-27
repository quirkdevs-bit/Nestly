-- Who a person wants to call in an emergency. Theirs alone: nobody else reads it, not the family they live with, the committee or the gate.
-- Changes are not kept in the record of changes, so that a number that was replaced or removed is really gone.

create table public.emergency_contacts (
  person_id uuid primary key,
  society_id uuid not null references public.societies,
  name text not null check (name <> '' and length(name) <= 60),
  phone text not null check (phone ~ '^[6-9][0-9]{9}$'),
  written_at timestamptz not null,
  foreign key (person_id, society_id) references public.people (id, society_id)
);
alter table public.emergency_contacts enable row level security;
revoke all on public.emergency_contacts from anon, authenticated, service_role;
grant select on public.emergency_contacts to authenticated;
create policy "own" on public.emergency_contacts for select to authenticated using (person_id = (select private.my_person()));

/* One for each person. A new one replaces the old. */
create function public.set_emergency_contact(p_name text, p_phone text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.my_person();
begin
  perform private.need(me is not null, 'not_allowed');
  perform private.need(p_phone ~ '^[6-9][0-9]{9}$', 'wrong_phone');
  insert into public.emergency_contacts (person_id, society_id, name, phone, written_at) values (me, private.my_society(), trim(p_name), p_phone, private.now())
    on conflict (person_id) do update set name = excluded.name, phone = excluded.phone, written_at = excluded.written_at;
end $$;

/* Removing it twice is no mistake. */
create function public.remove_emergency_contact() returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need(private.my_person() is not null, 'not_allowed');
  delete from public.emergency_contacts where person_id = private.my_person();
end $$;

grant execute on function public.set_emergency_contact(text, text), public.remove_emergency_contact() to authenticated;

-- Someone who moves out loses their sign-in, and this number goes with it. A new phone number of their own changes nothing here.
create function private.forget_emergency_contact() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.emergency_contacts where person_id = old.person_id;
  return null;
end $$;
revoke all on function private.forget_emergency_contact() from public, anon, authenticated;
create trigger forget_emergency_contact after delete on public.sign_ins for each row execute function private.forget_emergency_contact();
