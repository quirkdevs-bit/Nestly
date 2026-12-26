-- Phone alerts. The phones that asked for them, and who gets one when a visitor waits.

-- The address Google gives a phone for alerts. Nobody can read these: only the server part that sends alerts gets them, one visit at a time.
create table private.alert_phones (
  token text primary key check (length(token) between 20 and 4096),
  person_id uuid not null references public.people on delete cascade,
  language text not null check (language in ('en', 'as', 'bn', 'hi')),
  saved_at timestamptz not null
);
create index on private.alert_phones (person_id);
alter table private.alert_phones enable row level security;

/* This phone, for whoever is signed in on it. Sent each time the app opens, so the language and the person stay right. A person keeps their newest 5 phones. */
create function public.save_alert_phone(p_token text, p_language text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.my_person();
begin
  perform private.need(me is not null, 'not_allowed');
  insert into private.alert_phones (token, person_id, language, saved_at) values (p_token, me, p_language, private.now())
    on conflict (token) do update set person_id = excluded.person_id, language = excluded.language, saved_at = excluded.saved_at;
  delete from private.alert_phones where token in (
    select token from private.alert_phones where person_id = me and token <> p_token order by saved_at desc offset 4);
end $$;

create function public.forget_alert_phone(p_token text) returns void language sql security definer set search_path = '' as $$
  delete from private.alert_phones where token = p_token and person_id = private.my_person()
$$;

-- A changed number or a move ends the sign-in on the old phone, so its alerts end too.
create function private.forget_alert_phones() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from private.alert_phones where person_id = old.person_id;
  return null;
end $$;
create trigger forget_alert_phones after delete or update of phone on public.sign_ins for each row execute function private.forget_alert_phones();

alter table public.visits add column alerted_at timestamptz;

/* The phones to alert for a visitor who is waiting now: everyone living in the flat. Once per visit, however often it is asked. */
create function public.take_alerts(p_visit uuid) returns table (token text, language text, name text, reason text) language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare v public.visits;
begin
  update public.visits set alerted_at = private.now()
    where id = p_visit and answer is null and alerted_at is null and logged_at > private.now() - interval '2 minutes' returning * into v;
  return query select a.token, a.language, v.name, v.reason
    from private.alert_phones a join public.residences r on r.person_id = a.person_id
    where r.flat_id = v.flat_id and r.lives_here and r.first_day <= private.today() and (r.ended_on is null or r.ended_on > private.today());
end $$;

/* Google says these phones no longer have the app. */
create function public.drop_alert_phones(p_tokens text[]) returns void language sql security definer set search_path = '' as $$
  delete from private.alert_phones where token = any (p_tokens)
$$;

grant execute on function public.save_alert_phone(text, text), public.forget_alert_phone(text) to authenticated;
-- Only for the server part in supabase/functions/alert, which holds the secret key.
grant execute on function public.take_alerts(uuid), public.drop_alert_phones(text[]) to service_role;
