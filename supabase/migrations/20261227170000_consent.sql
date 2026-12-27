-- Who agreed to the privacy page: which version, in which language, when, and when they stopped agreeing. It is the proof, so a row is only ever closed, never changed or removed.
-- The page itself is in the app (src/data/privacy.ts). The app opens nothing else until the newest version is agreed to.

create table public.consents (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies,
  person_id uuid,
  guard_id uuid,
  version int not null check (version > 0),
  language text not null check (language in ('en', 'as', 'bn', 'hi')),
  agreed_at timestamptz not null,
  withdrawn_at timestamptz,
  check (num_nonnulls(person_id, guard_id) = 1),
  foreign key (person_id, society_id) references public.people (id, society_id),
  foreign key (guard_id, society_id) references public.guards (id, society_id)
);
create unique index on public.consents (person_id, version) where withdrawn_at is null;
create unique index on public.consents (guard_id, version) where withdrawn_at is null;
create index on public.consents (society_id);
alter table public.consents enable row level security;
revoke all on public.consents from anon, authenticated, service_role;
grant select on public.consents to authenticated;
-- The committee sees who agreed and who stopped. A gate phone sees its guards' only.
create policy "own, committee, guards at the gate" on public.consents for select to authenticated using (
  person_id = (select private.my_person()) or society_id = (select private.my_committee())
  or (guard_id is not null and society_id = (select private.gate_society())));

/* For everyone, the server's master key included: only closing a row is allowed. */
create function private.keep_consent() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.withdrawn_at is null and new.withdrawn_at is not null and to_jsonb(new) - 'withdrawn_at' = to_jsonb(old) - 'withdrawn_at' then return new; end if;
  raise exception 'never_changes';
end $$;
revoke all on function private.keep_consent() from public, anon, authenticated;
create trigger never_changes before update or delete on public.consents for each row execute function private.keep_consent();
create trigger never_emptied before truncate on public.consents for each statement execute function private.refuse_change();

/* The guard on shift at this gate phone. */
create function private.guard_here() returns uuid language sql stable security definer set search_path = '' as $$
  select guard_id from public.shifts where id = private.my_shift()
$$;
revoke all on function private.guard_here() from public, anon, authenticated;

/* For whoever is signed in, or the guard on shift. Agreeing twice is no mistake. */
create function public.agree(p_version int, p_language text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.my_person(); g uuid := private.guard_here();
begin
  perform private.need(me is not null or g is not null, 'not_allowed');
  insert into public.consents (society_id, person_id, guard_id, version, language, agreed_at)
    values (coalesce(private.my_society(), private.gate_society()), me, case when me is null then g end, p_version, p_language, private.now()) on conflict do nothing;
end $$;

/* As easy as agreeing. What was kept only because they agreed is erased at once: alerts and the number for an emergency. The society's accounts stay. */
create function public.stop_agreeing() returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.my_person(); g uuid := private.guard_here();
begin
  perform private.need(me is not null or g is not null, 'not_allowed');
  update public.consents set withdrawn_at = private.now() where withdrawn_at is null and (person_id = me or (me is null and guard_id = g));
  delete from private.alert_phones where person_id = me;
  delete from public.emergency_contacts where person_id = me;
end $$;

grant execute on function public.agree(int, text), public.stop_agreeing() to authenticated;
