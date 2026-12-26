-- Nestly tables. Amounts are whole paise. Every record carries its society.
-- The rules come from "Data and access rules" (linked in README.md).

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema private; -- Never exposed through the API.

-- Start closed: nothing made from here on is open to anyone unless a migration says so.
alter default privileges in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges in schema public revoke all on functions from anon, authenticated, service_role;
alter default privileges revoke execute on functions from public;
revoke all on schema private from public;

-- People ---------------------------------------------------------------------

create table public.societies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name <> ''),
  opened_at timestamptz
);

create table public.flats (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies,
  block text not null check (block <> ''),
  number int not null check (number > 0),
  name text not null generated always as (block || '-' || number::text) stored,
  unique (society_id, block, number),
  unique (id, society_id)
);

create table public.people (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies,
  name text not null check (name <> ''),
  unique (id, society_id)
);

create table public.gates (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies,
  number int not null check (number > 0),
  unique (society_id, number),
  unique (id, society_id)
);

-- One phone number is one person or one gate, in the whole of Nestly. Written as Supabase does: 91 and ten digits.
create table public.sign_ins (
  phone text primary key check (phone ~ '^91[6-9][0-9]{9}$'),
  society_id uuid not null references public.societies,
  person_id uuid unique,
  gate_id uuid unique,
  check (num_nonnulls(person_id, gate_id) = 1),
  foreign key (person_id, society_id) references public.people (id, society_id),
  foreign key (gate_id, society_id) references public.gates (id, society_id)
);

-- Access starts on first_day and is gone from ended_on.
create table public.residences (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies,
  person_id uuid not null,
  flat_id uuid not null,
  kind text not null check (kind in ('owner', 'tenant', 'family')),
  lives_here boolean not null,
  first_day date not null,
  ended_on date,
  foreign key (person_id, society_id) references public.people (id, society_id),
  foreign key (flat_id, society_id) references public.flats (id, society_id)
);
create unique index residences_one_active on public.residences (person_id, flat_id) where ended_on is null;
create index on public.residences (flat_id);

create table public.committee_members (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies,
  person_id uuid not null,
  first_day date not null,
  ended_on date,
  foreign key (person_id, society_id) references public.people (id, society_id)
);
create unique index committee_one_active on public.committee_members (person_id) where ended_on is null;

/* Once a society is open, joining the committee needs a yes from a second member, in another flat. */
create table public.committee_asks (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies,
  person_id uuid not null,
  asked_by uuid not null,
  asked_at timestamptz not null,
  state text not null default 'waiting' check (state in ('waiting', 'agreed', 'refused', 'withdrawn')),
  answered_by uuid,
  answered_at timestamptz,
  foreign key (person_id, society_id) references public.people (id, society_id),
  foreign key (asked_by, society_id) references public.people (id, society_id),
  foreign key (answered_by, society_id) references public.people (id, society_id)
);
create unique index ask_one_waiting on public.committee_asks (person_id) where state = 'waiting';

create table public.guards (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies,
  name text not null check (name <> ''),
  first_day date not null,
  ended_on date,
  unique (id, society_id)
);

create table private.guard_pins (
  guard_id uuid primary key references public.guards,
  hash text not null,
  tries int not null default 0,
  locked_until timestamptz
);

create table public.shifts (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies,
  gate_id uuid not null,
  guard_id uuid not null,
  started_at timestamptz not null,
  ended_at timestamptz,
  foreign key (gate_id, society_id) references public.gates (id, society_id),
  foreign key (guard_id, society_id) references public.guards (id, society_id)
);
create unique index shifts_one_open on public.shifts (gate_id) where ended_at is null;

-- Settings -------------------------------------------------------------------

-- What residents may see too. This row is also locked while money or people change, one change at a time.
create table public.society_settings (
  society_id uuid primary key references public.societies,
  monthly_amount bigint not null check (monthly_amount > 0),
  upi_id text,
  tenants_see_accounts boolean not null default false,
  hall_on boolean not null default false,
  hall_charge bigint not null default 0 check (hall_charge >= 0)
);

-- What only the committee sees.
create table public.society_setup (
  society_id uuid primary key references public.societies,
  first_person uuid not null,
  flats_checked boolean not null default false,
  people_checked boolean not null default false,
  opening_month date check (extract(day from opening_month) = 1),
  opening_balance bigint check (opening_balance >= 0),
  opening_by uuid,
  check (num_nonnulls(opening_month, opening_balance, opening_by) in (0, 3)),
  foreign key (first_person, society_id) references public.people (id, society_id),
  foreign key (opening_by, society_id) references public.people (id, society_id)
);

create table public.upi_changes (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies,
  old_id text,
  new_id text not null check (new_id ~* '^[a-z0-9._-]{2,255}@[a-z][a-z0-9]{1,63}$'),
  entered_by uuid not null,
  entered_at timestamptz not null,
  state text not null default 'waiting' check (state in ('waiting', 'confirmed', 'refused', 'replaced')),
  answered_by uuid,
  answered_at timestamptz,
  foreign key (entered_by, society_id) references public.people (id, society_id),
  foreign key (answered_by, society_id) references public.people (id, society_id)
);
create unique index upi_one_waiting on public.upi_changes (society_id) where state = 'waiting';

-- Money ----------------------------------------------------------------------

-- Dues from before Nestly, until they are billed.
create table public.earlier_dues (
  flat_id uuid primary key,
  society_id uuid not null references public.societies,
  amount bigint not null check (amount >= 0),
  checked_by uuid,
  foreign key (flat_id, society_id) references public.flats (id, society_id),
  foreign key (checked_by, society_id) references public.people (id, society_id)
);

-- Without a month, a bill holds the dues from before Nestly.
create table public.bills (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies,
  flat_id uuid not null,
  month date check (extract(day from month) = 1),
  amount bigint not null check (amount > 0),
  due_by date not null,
  sent_by uuid not null,
  sent_at timestamptz not null,
  unique nulls not distinct (flat_id, month),
  foreign key (flat_id, society_id) references public.flats (id, society_id),
  foreign key (sent_by, society_id) references public.people (id, society_id)
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  place bigint generated always as identity, -- the order they came in
  society_id uuid not null references public.societies,
  flat_id uuid not null,
  amount bigint not null check (amount > 0),      -- what the resident says they paid
  found_amount bigint check (found_amount > 0),   -- what reached the bank
  sure boolean not null,
  reference text check (reference <> ''),
  reported_by uuid not null,
  reported_at timestamptz not null,
  -- closed: it was not found, and the flat has since answered.
  state text not null default 'waiting' check (state in ('waiting', 'found', 'missing', 'closed')),
  checked_by uuid,
  checked_at timestamptz,
  -- A wrong answer is put right by a second record with the opposite answer. The first one stays but no longer counts.
  corrects uuid unique references public.payments,
  check ((state = 'found') = (found_amount is not null)),
  foreign key (flat_id, society_id) references public.flats (id, society_id),
  foreign key (reported_by, society_id) references public.people (id, society_id),
  foreign key (checked_by, society_id) references public.people (id, society_id)
);
create unique index payments_one_waiting on public.payments (flat_id) where state = 'waiting';
create unique index payments_reference_once on public.payments (society_id, reference) where state in ('waiting', 'found');
create index on public.payments (flat_id);

create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies,
  flat_id uuid not null,
  payment_id uuid not null unique references public.payments,
  number int not null,
  amount bigint not null,
  credit_left bigint not null,
  given_at timestamptz not null,
  unique (society_id, number),
  foreign key (flat_id, society_id) references public.flats (id, society_id)
);

-- Credit of someone who moved out. It no longer counts for the flat, and waits here until the society pays it back.
create table public.held_credits (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies,
  flat_id uuid not null,
  payment_id uuid not null unique references public.payments, -- who paid it is there
  amount bigint not null check (amount > 0),
  held_at timestamptz not null,
  phone text, -- how to reach them, as their number leaves the list; empty if they had already left
  paid_back_on date,
  paid_back_by uuid,
  check (num_nonnulls(paid_back_on, paid_back_by) in (0, 2)),
  foreign key (flat_id, society_id) references public.flats (id, society_id),
  foreign key (paid_back_by, society_id) references public.people (id, society_id)
);
create index on public.held_credits (flat_id);

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies,
  flat_id uuid not null,
  opened_by uuid not null,
  opened_at timestamptz not null,
  foreign key (flat_id, society_id) references public.flats (id, society_id),
  foreign key (opened_by, society_id) references public.people (id, society_id)
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies,
  kind text not null check (kind in ('Security guards', 'Cleaning', 'Lights and lifts', 'Water tankers', 'Lift service', 'Repairs', 'Something else')),
  words text not null default '' check (kind <> 'Something else' or words <> ''),
  amount bigint not null check (amount > 0),
  paid_on date not null,
  bill_photo text not null unique,
  added_by uuid not null,
  added_at timestamptz not null,
  cancelled_by uuid,
  cancelled_at timestamptz,
  cancel_reason text check (cancel_reason in ('The amount was wrong', 'It was added twice', 'Something else')),
  check (num_nonnulls(cancelled_by, cancelled_at, cancel_reason) in (0, 3)),
  foreign key (added_by, society_id) references public.people (id, society_id),
  foreign key (cancelled_by, society_id) references public.people (id, society_id)
);
create index on public.expenses (society_id, paid_on);

create table public.statements (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies,
  month date not null check (extract(day from month) = 1),
  opening bigint not null,
  received bigint not null,
  other bigint not null default 0 check (other >= 0),
  other_words text not null default '' check ((other > 0) = (other_words <> '')),
  correction bigint not null,
  spent bigint not null,
  kinds jsonb not null,
  closing bigint not null,
  published_by uuid not null,
  published_at timestamptz not null,
  unique (society_id, month),
  check (closing = opening + received + other + correction - spent),
  foreign key (published_by, society_id) references public.people (id, society_id)
);

-- Gate -----------------------------------------------------------------------

create table public.guest_codes (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies,
  flat_id uuid not null,
  name text not null check (name <> ''),
  day date not null,
  made_by uuid not null,
  made_at timestamptz not null,
  used_at timestamptz,
  cancelled_at timestamptz,
  foreign key (flat_id, society_id) references public.flats (id, society_id),
  foreign key (made_by, society_id) references public.people (id, society_id)
);

create table private.guest_code_hashes (
  code_id uuid primary key references public.guest_codes on delete cascade,
  society_id uuid not null,
  day date not null,
  hash text not null,
  unique (society_id, day, hash)
);
create table private.salts (society_id uuid primary key references public.societies, salt text not null);
create table private.gate_tries (gate_id uuid primary key references public.gates, tries int not null default 0, locked_until timestamptz);

create table public.visits (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies,
  flat_id uuid not null,
  shift_id uuid not null references public.shifts,
  phone_entry uuid not null, -- the gate phone's own number for this entry, so sending it twice makes one visit
  name text not null check (name <> ''),
  phone text check (phone ~ '^[6-9][0-9]{9}$'),
  reason text not null check (reason in ('Guest', 'Delivery', 'Repair', 'Cab')),
  code_id uuid unique references public.guest_codes,
  logged_at timestamptz not null,
  answer text check (answer in ('in', 'out', 'none')),
  answered_how text check (answered_how in ('app', 'phone', 'code')),
  answered_by uuid,
  answered_at timestamptz,
  left_at timestamptz,
  unique (society_id, phone_entry),
  check (num_nonnulls(answer, answered_how, answered_at) in (0, 3)),
  foreign key (flat_id, society_id) references public.flats (id, society_id),
  foreign key (answered_by, society_id) references public.people (id, society_id)
);
create index on public.visits (flat_id, logged_at);
create index on public.visits (society_id, logged_at);

-- Problems, notices, hall and safety -----------------------------------------

create table public.problems (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies,
  flat_id uuid not null,
  reported_by uuid not null,
  reported_at timestamptz not null,
  kind text not null check (kind in ('Water', 'Lights', 'The lift', 'Cleaning', 'Something else')),
  place text not null check (place in ('flat', 'shared')),
  words text not null default '' check (place = 'flat' or words <> ''),
  photo text unique,
  seen boolean not null default true, -- the flat has read the latest answer
  unique (id, society_id),
  foreign key (flat_id, society_id) references public.flats (id, society_id),
  foreign key (reported_by, society_id) references public.people (id, society_id)
);

create table public.problem_steps (
  id bigint generated always as identity primary key,
  society_id uuid not null,
  problem_id uuid not null,
  state text not null check (state in ('new', 'coming', 'fixed', 'again')),
  by_person uuid not null,
  at timestamptz not null,
  undone_at timestamptz,
  foreign key (problem_id, society_id) references public.problems (id, society_id),
  foreign key (by_person, society_id) references public.people (id, society_id)
);
create index on public.problem_steps (problem_id);

create table public.notices (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies,
  words text not null check (words <> '' and length(words) <= 300),
  written_by uuid not null,
  written_at timestamptz not null,
  taken_down_by uuid,
  taken_down_at timestamptz,
  foreign key (written_by, society_id) references public.people (id, society_id),
  foreign key (taken_down_by, society_id) references public.people (id, society_id)
);

create table public.notice_reads (
  notice_id uuid references public.notices,
  person_id uuid references public.people,
  society_id uuid not null references public.societies,
  primary key (notice_id, person_id)
);

create table public.hall_bookings (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies,
  flat_id uuid not null,
  asked_by uuid not null,
  asked_at timestamptz not null,
  day date not null,
  part text not null check (part in ('morning', 'evening', 'whole')),
  reason text not null check (reason in ('Family function', 'Birthday', 'Puja or prayer', 'Meeting', 'Something else')),
  charge bigint not null check (charge >= 0),
  state text not null default 'asked' check (state in ('asked', 'booked', 'refused', 'cancelled')),
  answered_by uuid,
  foreign key (flat_id, society_id) references public.flats (id, society_id),
  foreign key (asked_by, society_id) references public.people (id, society_id),
  foreign key (answered_by, society_id) references public.people (id, society_id)
);
create index on public.hall_bookings (society_id, day);

create table public.safety_items (
  id uuid primary key default gen_random_uuid(),
  society_id uuid not null references public.societies,
  kind text not null check (kind in ('Fire extinguisher', 'Fire alarm', 'Fire pump and hoses', 'Lift', 'Generator', 'Electrical check', 'Water tank cleaning', 'First aid box', 'Something else')),
  place text not null check (place <> ''),
  due_on date not null,
  renewed_by uuid,
  renewed_on date,
  removed_at timestamptz,
  foreign key (renewed_by, society_id) references public.people (id, society_id)
);

-- Record of changes ----------------------------------------------------------

create table public.changes (
  id bigint generated always as identity primary key,
  society_id uuid not null,
  at timestamptz not null,
  person_id uuid,
  gate_id uuid,
  record text not null,
  action text not null,
  old jsonb,
  new jsonb
);
create index on public.changes (society_id, at);
