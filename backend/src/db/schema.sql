-- ==================================================================
-- Astranova 2K27: payments, passes and tickets (Railway PostgreSQL)
--
-- The backend runs this file by itself every time it starts, so you
-- normally do NOT need to run it by hand. It is safe to run again:
-- it only creates what is missing and never deletes data.
--
-- To run it by hand: Railway → Postgres → Data → Query → paste → Run.
-- ==================================================================

-- 1. The four pass types. Change prices here or later in the table.
--    amount is in rupees with 2 decimals (1.00 = ₹1).
create table if not exists pass_types (
  id          text primary key,
  title       text not null,
  amount      numeric(10,2) not null check (amount > 0),
  active      boolean not null default true,
  sort_order  int not null default 0
);

-- 2. Every event of the symposium.
create table if not exists events (
  id        text primary key,
  title     text not null,
  category  text not null check (category in ('tech', 'non-tech', 'hackathon'))
);

-- 3. Which events each pass lets you into.
create table if not exists pass_events (
  pass_id   text not null references pass_types (id) on delete cascade,
  event_id  text not null references events (id) on delete cascade,
  primary key (pass_id, event_id)
);

-- 4. One row per signed-in Google user who started a payment.
--    A copy of their profile (name, college, phone) at that time.
create table if not exists participants (
  user_id     uuid primary key,          -- Supabase (Google sign-in) user id
  email       text not null,
  full_name   text not null,
  college     text not null,
  phone       text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists participants_email_idx on participants (lower(email));

-- 5. One order = one person buying one pass.
create table if not exists orders (
  id             text primary key,        -- e.g. AN27-7KQ2M9XW4P
  user_id        uuid not null references participants (user_id),
  email          text not null,
  pass_id        text not null references pass_types (id),
  amount         numeric(10,2) not null,  -- taken from pass_types, never from the browser
  status         text not null default 'pending' check (status in ('pending', 'paid', 'failed')),
  txnid          text,                    -- latest PayU transaction id for this order
  payu_mihpayid  text,                    -- PayU's own payment id
  payment_mode   text,
  paid_at        timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists orders_user_idx on orders (user_id);
create index if not exists orders_status_idx on orders (status);

-- 6. Every try to pay. A retry after a failure gets a NEW txnid.
create table if not exists payment_attempts (
  txnid            text primary key,
  order_id         text not null references orders (id),
  amount           numeric(10,2) not null,
  status           text not null default 'initiated' check (status in ('initiated', 'success', 'failure', 'pending')),
  mihpayid         text,
  mode             text,
  unmapped_status  text,
  error_message    text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists payment_attempts_order_idx on payment_attempts (order_id);
-- the website address the player paid from, so PayU sends them back there (same sign-in)
alter table payment_attempts add column if not exists return_origin text;

-- 7. Tickets: one for the captain (who paid) and one for each team member
--    who accepted. The QR code holds only `code`.
create table if not exists tickets (
  id             text primary key,         -- e.g. AN27T-4M8QZ2KD (printed on the ticket)
  code           text not null unique,     -- long random secret inside the QR
  order_id       text not null references orders (id),
  user_id        uuid not null,
  email          text not null,
  full_name      text not null,
  college        text not null,
  phone          text not null,
  pass_id        text not null references pass_types (id),
  status         text not null default 'valid' check (status in ('valid', 'cancelled')),
  checked_in_at  timestamptz,              -- for the scanner, later
  checked_in_by  text,
  created_at     timestamptz not null default now()
);
create index if not exists tickets_email_idx on tickets (lower(email));
create index if not exists tickets_pass_idx on tickets (pass_id);

-- Teams (added later): one ticket per person per order, with a role.
alter table tickets add column if not exists role text not null default 'captain' check (role in ('captain', 'member'));
alter table tickets drop constraint if exists tickets_order_id_key;
create unique index if not exists tickets_order_email_key on tickets (order_id, email);
create index if not exists tickets_user_idx on tickets (user_id);

-- 7b. Team requests. The captain (who paid the order) invites up to 3 people
--     by their Google email. They accept in the app after signing in.
create table if not exists team_members (
  order_id      text not null references orders (id),
  email         text not null,             -- lower-case Google email that was invited
  user_id       uuid,                      -- set when they accept
  status        text not null default 'invited' check (status in ('invited', 'accepted', 'declined', 'removed')),
  invited_at    timestamptz not null default now(),
  responded_at  timestamptz,
  primary key (order_id, email)
);
create index if not exists team_members_email_idx on team_members (email);

-- ------------------------------------------------------------------
-- Starting data. Added only once; your later edits are kept.
-- ------------------------------------------------------------------
insert into pass_types (id, title, amount, sort_order) values
  ('tech',      'TECH PASS',      1.00, 1),
  ('non-tech',  'NON-TECH PASS',  1.00, 2),
  ('hackathon', 'HACKATHON PASS', 1.00, 3),
  ('flagship',  'FLAGSHIP PASS',  1.00, 4)
on conflict (id) do nothing;

-- Starting list for a brand-new database only (migrations 2 and 4 then set the final events).
insert into events (id, title, category)
select v.id, v.title, v.category from (values
('paper-presentation',      'PAPER PRESENTATION',      'tech'),
  ('competitive-programming', 'COMPETITIVE PROGRAMMING', 'tech'),
  ('craziest-website-wins',   'CRAZIEST WEBSITE WINS',   'tech'),
  ('imposter-the-code',       'IMPOSTER: THE CODE',      'tech'),
  ('syntax-speedway',         'SYNTAX SPEEDWAY',         'tech'),
  ('bomb-diffuse',            'BOMB DIFFUSE',            'tech'),
  ('workshop',                'WORKSHOP',                'tech'),
  ('capture-the-flag',        'CAPTURE THE FLAG',        'tech'),
  ('comic-codex',             'COMIC CODEX',             'tech'),
  ('predators-pursuit',       'PREDATOR''S PURSUIT',     'non-tech'),
  ('rubber-band-mission',     'THE RUBBER BAND MISSION', 'non-tech'),
  ('brain-glitch',            'BRAIN GLITCH',            'non-tech'),
  ('escape-room',             'ESCAPE ROOM',             'non-tech'),
  ('treasure-hunt',           'TREASURE HUNT',           'non-tech'),
  ('free-fire',               'FREE FIRE · ROOM MATCH',  'non-tech'),
  ('bgmi',                    'BGMI · ROOM MATCH',       'non-tech'),
  ('carrom-challenge',        'CARROM CHALLENGE',        'non-tech'),
  ('guess-the-object',        'GUESS THE OBJECT',        'non-tech'),
  ('turf-football',           'TURF FOOTBALL',           'non-tech'),
  ('hackathon',               'HACKATHON',               'hackathon')
) as v(id, title, category)
where not exists (select 1 from events);

-- Which events each pass covers, team sizes and rounds are set by the
-- versioned migrations in db/migrations.js (each runs once).

-- ==================================================================
-- VERSION 2: team-centred model
--   A team = one captain (who pays) + up to 3 members, ONE team QR.
--   Every pass the captain buys joins the same team.
--   For each event, the team enters ONE entry (Competitive Programming:
--   one solo entry per member) sized to the event's limits.
--   Rounds, check-ins, results and staff roles live here too.
-- ==================================================================
create table if not exists app_settings (
  key    text primary key,
  value  text not null
);

alter table events add column if not exists min_size    int not null default 1;
alter table events add column if not exists max_size    int not null default 4;
alter table events add column if not exists max_entries int not null default 1;   -- entries per team for this event
alter table events add column if not exists capacity    int;                      -- max teams in the event (null = no limit)
alter table events add column if not exists sort_order  int not null default 0;

create table if not exists event_rounds (
  event_id        text not null references events (id) on delete cascade,
  round_no        int  not null check (round_no between 1 and 9),
  name            text not null,
  starts_at       timestamptz,
  ends_at         timestamptz,
  max_qualifiers  int,                     -- how many may go on to the next round (null = last round / no limit)
  online          boolean not null default false,  -- no QR check-in (e.g. Hackathon Round 1)
  published_at    timestamptz,             -- results visible to teams once published
  primary key (event_id, round_no)
);

create table if not exists teams (
  id                text primary key,                 -- e.g. AN27TM-4M8QZ2KD
  captain_user_id   uuid not null unique,             -- one team per captain
  name              text not null,
  qr_code           text not null unique,             -- secret inside the team QR
  defaults_applied  boolean not null default false,
  created_at        timestamptz not null default now()
);

alter table orders add column if not exists team_id text references teams (id);
create index if not exists orders_team_idx on orders (team_id);

create table if not exists team_people (
  team_id       text not null references teams (id) on delete cascade,
  email         text not null,                        -- lower-case Google email
  user_id       uuid,
  role          text not null check (role in ('captain', 'member')),
  status        text not null check (status in ('invited', 'accepted', 'declined', 'removed')),
  invited_at    timestamptz not null default now(),
  responded_at  timestamptz,
  primary key (team_id, email)
);
create index if not exists team_people_email_idx on team_people (email);
create index if not exists team_people_user_idx on team_people (user_id);

create table if not exists entries (
  id          text primary key,                       -- e.g. AN27E-XXXXXXXXXX
  team_id     text not null references teams (id) on delete cascade,
  event_id    text not null references events (id),
  label       text not null,                          -- A, B, C, D
  created_at  timestamptz not null default now(),
  unique (team_id, event_id, label)
);

create table if not exists entry_members (
  entry_id  text not null references entries (id) on delete cascade,
  team_id   text not null,
  event_id  text not null,
  email     text not null,
  primary key (entry_id, email),
  unique (team_id, event_id, email)                   -- a person plays an event once per team
);

create table if not exists entry_rounds (
  entry_id        text not null references entries (id) on delete cascade,
  round_no        int  not null,
  checked_in_at   timestamptz,
  checked_in_by   text,
  result          text check (result in ('qualified', 'not_qualified', 'disqualified')),
  result_by       text,
  result_at       timestamptz,
  primary key (entry_id, round_no)                    -- a round is played once
);

create table if not exists gate_checkins (
  email          text not null,
  day            text not null check (day in ('day1', 'day2')),
  team_id        text not null,
  checked_in_at  timestamptz not null default now(),
  checked_in_by  text not null,
  primary key (email, day)                            -- a person enters once per day
);

create table if not exists staff (
  email       text primary key,
  role        text not null check (role in ('admin', 'coordinator', 'volunteer')),
  events      text[] not null default '{}',           -- event ids and/or 'gate'
  added_by    text,
  created_at  timestamptz not null default now()
);

create table if not exists audit_log (
  id         bigserial primary key,
  at         timestamptz not null default now(),
  actor      text not null,
  action     text not null,
  details    jsonb not null default '{}'
);

-- Who may play which event (for the CTF site and other checks).
-- Example: select 1 from event_access where email = lower('a@gmail.com') and event_id = 'capture-the-flag';
-- Each person's details from the Google Form (used when they have no site profile).
alter table team_people add column if not exists full_name text;
alter table team_people add column if not exists phone text;
alter table team_people add column if not exists college text;
alter table team_people add column if not exists reg_no text;

drop view if exists event_access;
create view event_access as
select em.email,
       coalesce(tp.full_name, p.full_name) as full_name,
       coalesce(tp.college, p.college)     as college,
       t.id   as team_id,
       t.name as team_name,
       em.event_id,
       em.entry_id
from entry_members em
join teams t on t.id = em.team_id
join team_people tp on tp.team_id = t.id and tp.email = em.email and tp.status = 'accepted'
left join participants p on p.user_id = tp.user_id;
