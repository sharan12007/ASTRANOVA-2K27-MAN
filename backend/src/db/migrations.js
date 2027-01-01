/* ==================================================================
   One-time data migrations. Each runs once, in order, inside a
   transaction; the last one done is kept in app_settings.schema_version.
   Event sizes, rounds and times come from the ASTRANOVA 2K27 Technical
   and Non-Technical Events Workflow documents (website event list).
   After this, change anything directly in the database tables.
   ================================================================== */
const crypto = require('crypto');

const T = (day, hm) => `2027-01-${day}T${hm}:00+05:30`; // IST

// id: [min, max, max_entries, capacity, rounds: [name, start, end, max_qualifiers, online]]
const EVENT_SETUP = {
  // ---- Tech Pass ----
  'paper-presentation':      [1, 4, 1, null, [['PRESENTATION', T('08', '10:00'), null, null]]],      // runs until every team has presented
  'competitive-programming': [1, 1, 4, null, [['ROUND 1', T('08', '10:00'), T('08', '11:15'), 20], ['ROUND 2 · FINAL', T('09', '10:00'), T('09', '11:15'), null]]],
  'craziest-website-wins':   [2, 3, 1, null, [['ROUND 1', T('08', '10:00'), T('08', '10:55'), 8], ['ROUND 2 · FINAL TWIST', T('08', '11:05'), T('08', '12:05'), null]]],
  'syntax-speedway':         [2, 4, 1, null, [['QUALIFYING LAP', T('08', '12:35'), T('08', '14:05'), 10], ['GRAND FINAL LAP', T('08', '14:15'), T('08', '15:45'), null]]],
  'bomb-diffuse':            [3, 3, 1, null, [['ROUND 1', T('08', '14:15'), T('08', '14:54'), 10], ['ROUND 2', T('08', '15:05'), T('08', '15:45'), null]]],
  'capture-the-flag':        [2, 3, 1, null, [['ROUND 1', T('09', '10:00'), T('09', '11:30'), 10], ['ROUND 2', T('09', '11:40'), T('09', '13:10'), null]]],
  'imposter-the-code':       [4, 4, 1, null, [['GAME', T('09', '11:40'), T('09', '15:05'), null]]],
  'comic-codex':             [3, 3, 1, null, [['CHAPTERS', T('09', '14:15'), T('09', '15:45'), null]]],
  // ---- not in any pass yet (Flagship not decided) ----
  'workshop':                [1, 4, 1, null, [['WORKSHOP', T('09', '14:30'), T('09', '16:00'), null]]],
  // ---- Hackathon Pass ----
  'hackathon':               [1, 4, 1, null, [['ROUND 1 · ONLINE', '2027-01-03T09:00:00+05:30', '2027-01-03T21:00:00+05:30', 10, true], ['ROUND 2 · OFFLINE FINAL', T('09', '10:00'), T('09', '18:00'), null]]],
  // ---- Non-Tech Pass ----
  'carrom-challenge':        [1, 2, 1, 32, [['ROUND 1', T('08', '10:00'), T('08', '10:30'), 16], ['ROUND 2', T('08', '10:30'), T('08', '11:00'), 8], ['QUARTER-FINALS', T('08', '11:00'), T('08', '11:20'), 4], ['SEMI-FINALS', T('08', '11:20'), T('08', '11:40'), 2], ['FINAL', T('08', '11:40'), T('08', '12:00'), null]]],
  'rubber-band-mission':     [3, 3, 1, null, [['RUBBER BAND PYRAMID', T('08', '11:45'), T('08', '12:25'), 8], ['STRAW BALL RELAY', T('08', '12:35'), T('08', '13:15'), null]]],
  'escape-room':             [3, 4, 1, 24, [['SESSION', T('09', '09:00'), null, null]]],           // 15-minute booked sessions, 9 AM to 1 PM
  'guess-the-object':        [2, 3, 1, null, [['ROUND 1 · TOUCH', T('09', '11:30'), T('09', '12:00'), 10], ['ROUND 2 · SHAKE AND WEIGH', T('09', '12:00'), T('09', '12:20'), 4], ['ROUND 3 · DESCRIBE AND DRAW', T('09', '12:25'), T('09', '12:50'), null]]],
  'predators-pursuit':       [1, 4, 1, null, [['ROUND 1', null, null, null]]],
  'brain-glitch':            [1, 4, 1, null, [['ROUND 1', null, null, null]]],
  'treasure-hunt':           [1, 4, 1, null, [['ROUND 1', null, null, null]]],
  'free-fire':               [1, 4, 1, null, [['ROOM MATCH', null, null, null]]],
  'bgmi':                    [1, 4, 1, null, [['ROOM MATCH', null, null, null]]],
  'turf-football':           [1, 4, 1, null, [['ROUND 1', null, null, null]]]
};

const PASS_EVENTS = {
  tech: ['paper-presentation', 'competitive-programming', 'craziest-website-wins', 'syntax-speedway',
         'bomb-diffuse', 'capture-the-flag', 'imposter-the-code', 'comic-codex'],
  'non-tech': ['carrom-challenge', 'rubber-band-mission', 'escape-room', 'guess-the-object', 'predators-pursuit',
               'brain-glitch', 'treasure-hunt', 'free-fire', 'bgmi', 'turf-football'],
  hackathon: ['hackathon'],
  flagship: [] // not decided yet: hidden from sale
};

const randomCode = n => {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return [...crypto.randomBytes(n)].map(b => A[b % 32]).join('');
};

const MIGRATIONS = [
  {
    version: 2,
    name: 'event sizes, rounds and pass contents from the event workflow documents',
    async run(c) {
      let order = 0;
      for (const [id, [min, max, entries, capacity, rounds]] of Object.entries(EVENT_SETUP)) {
        await c.query(
          `update events set min_size = $2, max_size = $3, max_entries = $4, capacity = $5, sort_order = $6 where id = $1`,
          [id, min, max, entries, capacity, ++order]);
        await c.query('delete from event_rounds where event_id = $1', [id]);
        for (let i = 0; i < rounds.length; i++) {
          const [name, start, end, maxQ, online] = rounds[i];
          await c.query(
            `insert into event_rounds (event_id, round_no, name, starts_at, ends_at, max_qualifiers, online)
             values ($1, $2, $3, $4, $5, $6, $7)`, [id, i + 1, name, start, end, maxQ, !!online]);
        }
      }
      await c.query('delete from pass_events');
      for (const [pass, list] of Object.entries(PASS_EVENTS)) {
        for (const ev of list) await c.query('insert into pass_events (pass_id, event_id) values ($1, $2)', [pass, ev]);
      }
      await c.query(`update pass_types set active = false where id = 'flagship'`);
      await c.query(
        `insert into app_settings (key, value) values ('planner_lock_at', '2027-01-07T23:59:00+05:30')
         on conflict (key) do nothing`);
    }
  },
  {
    version: 3,
    name: 'existing paid orders become teams with one team QR',
    async run(c) {
      const caps = await c.query(
        `select distinct o.user_id, o.email, p.full_name
           from orders o join participants p on p.user_id = o.user_id
          where o.status = 'paid'`);
      for (const cap of caps.rows) {
        const id = 'AN27TM-' + randomCode(8);
        await c.query(
          `insert into teams (id, captain_user_id, name, qr_code) values ($1, $2, $3, $4)
           on conflict (captain_user_id) do nothing`,
          [id, cap.user_id, (cap.full_name || 'Team').slice(0, 50) + '’s team', crypto.randomBytes(18).toString('base64url')]);
        const t = await c.query('select id from teams where captain_user_id = $1', [cap.user_id]);
        const teamId = t.rows[0].id;
        await c.query(
          `insert into team_people (team_id, email, user_id, role, status, responded_at)
           values ($1, $2, $3, 'captain', 'accepted', now()) on conflict (team_id, email) do nothing`,
          [teamId, cap.email, cap.user_id]);
        await c.query(`update orders set team_id = $1 where user_id = $2 and status = 'paid'`, [teamId, cap.user_id]);
        // requests made under the old per-order model
        const old = await c.query(
          `select m.email, m.user_id, m.status, m.invited_at, m.responded_at
             from team_members m join orders o on o.id = m.order_id
            where o.user_id = $1 and m.status in ('invited', 'accepted')`, [cap.user_id]);
        for (const m of old.rows) {
          await c.query(
            `insert into team_people (team_id, email, user_id, role, status, invited_at, responded_at)
             values ($1, $2, $3, 'member', $4, $5, $6) on conflict (team_id, email) do nothing`,
            [teamId, m.email, m.user_id, m.status, m.invited_at, m.responded_at]);
        }
      }
    }
  },
  {
    version: 4,
    name: 'final event list from the website (17 events): titles, sizes, rounds, passes',
    async run(c) {
      // [id, category, title, min, max, max_entries, capacity, rounds:[name, start, end, max_qualifiers, online]]
      const FINAL = [
        ['hackathon', 'hackathon', 'HACKATHON', 1, 4, 1, null, [['ROUND 1 · ONLINE', '2027-01-03T09:00:00+05:30', '2027-01-03T21:00:00+05:30', 10, true], ['ROUND 2 · OFFLINE FINAL', T('09', '09:00'), T('09', '17:30'), null]]],
        ['paper-presentation', 'tech', 'PAPER PRESENTATION', 1, 4, 1, null, [['PRESENTATION', T('08', '10:00'), null, null]]],
        ['competitive-programming', 'tech', 'COMPETITIVE PROGRAMMING', 1, 1, 4, null, [['ROUND 1', T('08', '10:00'), T('08', '11:15'), 20], ['ROUND 2 · FINAL', T('09', '10:00'), T('09', '11:15'), null]]],
        ['craziest-website-wins', 'tech', 'CRAZIEST WEBSITE WINS', 2, 3, 1, null, [['ROUND 1 · CHAOS BUILD', T('08', '10:00'), T('08', '10:55'), 8], ['ROUND 2 · FINAL TWIST', T('08', '11:05'), T('08', '12:05'), null]]],
        ['imposter-the-code', 'tech', 'IMPOSTER: CODE', 4, 4, 1, null, [['GAME', T('09', '11:40'), T('09', '15:05'), null]]],
        ['syntax-speedway', 'tech', 'SYNTAX SPEEDWAY', 2, 4, 1, null, [['QUALIFYING LAP', T('08', '12:35'), T('08', '14:05'), 10], ['GRAND FINAL LAP', T('08', '14:15'), T('08', '15:45'), null]]],
        ['bomb-diffuse', 'tech', 'BOMB DIFFUSE', 3, 3, 1, null, [['ROUND 1', T('08', '14:15'), T('08', '14:54'), 10], ['ROUND 2', T('08', '15:05'), T('08', '15:45'), null]]],
        ['workshop', 'tech', 'WORKSHOP', 1, 4, 1, null, [['WORKSHOP', T('09', '14:30'), T('09', '16:00'), null]]],
        ['capture-the-flag', 'tech', 'CAPTURE THE FLAG', 2, 3, 1, null, [['ROUND 1', T('09', '10:00'), T('09', '11:30'), 10], ['ROUND 2', T('09', '11:40'), T('09', '13:10'), null]]],
        ['comic-codex', 'tech', 'COMIC CODE', 3, 3, 1, null, [['CHAPTERS', T('09', '14:15'), T('09', '15:45'), null]]],
        ['anime-quiz', 'non-tech', 'ANIME QUIZ', 3, 3, 1, null, [['ROUND 1 · OPENING ARC', T('08', '10:00'), T('08', '10:35'), 8], ['ROUND 2 · CHARACTER REVEAL', T('08', '10:50'), T('08', '11:20'), null]]],
        ['carrom-challenge', 'non-tech', 'CARROM', 1, 2, 1, 32, [['ROUND 1', T('08', '10:00'), T('08', '10:30'), 16], ['ROUND 2', T('08', '10:30'), T('08', '11:00'), 8], ['QUARTER-FINALS', T('08', '11:00'), T('08', '11:20'), 4], ['SEMI-FINALS', T('08', '11:20'), T('08', '11:40'), 2], ['FINAL', T('08', '11:40'), T('08', '12:00'), null]]],
        ['rubber-band-mission', 'non-tech', 'SYNC AND CONQUER', 3, 3, 1, null, [['ROUND 1 · RUBBER BAND PYRAMID', T('08', '11:45'), T('08', '12:25'), 8], ['ROUND 2 · STRAW BALL RELAY', T('08', '12:35'), T('08', '13:15'), null]]],
        ['ipl-auction', 'non-tech', 'IPL AUCTION', 3, 3, 1, null, [['ROUND 1 · QUIZ', T('08', '13:30'), T('08', '14:00'), 20], ['ROUND 2 · LIVE AUCTION', T('08', '14:05'), T('08', '15:05'), 20], ['ROUND 3 · MATCH DAY', T('08', '15:15'), T('08', '15:45'), null]]],
        ['escape-room', 'non-tech', 'ESCAPE ROOM', 3, 4, 1, 24, [['SESSION', T('09', '09:00'), null, null]]],
        ['guess-the-object', 'non-tech', 'GUESS THE OBJECT', 2, 3, 1, null, [['ROUND 1 · TOUCH BOX', T('09', '11:30'), T('09', '11:50'), 10], ['ROUND 2 · SHAKE AND WEIGH', T('09', '12:00'), T('09', '12:20'), 4], ['ROUND 3 · DESCRIBE AND DRAW', T('09', '12:25'), T('09', '13:00'), null]]],
        ['blindfold-maze', 'non-tech', 'BLINDFOLD MAZE', 3, 3, 1, 4, [['GAME', T('09', '14:30'), T('09', '16:00'), null]]]
      ];
      const PASSES = {
        tech: ['paper-presentation', 'competitive-programming', 'craziest-website-wins', 'imposter-the-code',
               'syntax-speedway', 'bomb-diffuse', 'capture-the-flag', 'comic-codex'],
        'non-tech': ['anime-quiz', 'carrom-challenge', 'rubber-band-mission', 'ipl-auction', 'escape-room',
                     'guess-the-object', 'blindfold-maze'],
        hackathon: ['hackathon'],
        flagship: [] // not decided yet: hidden from sale
      };
      const keep = FINAL.map(e => e[0]);
      // events no longer on the website (only test data can point at them before launch)
      await c.query('delete from entries where event_id <> all($1)', [keep]);
      await c.query('delete from pass_events where event_id <> all($1)', [keep]);
      await c.query('delete from events where id <> all($1)', [keep]);
      let order = 0;
      for (const [id, cat, title, min, max, entries, capacity, rounds] of FINAL) {
        await c.query(
          `insert into events (id, title, category, min_size, max_size, max_entries, capacity, sort_order)
           values ($1, $2, $3, $4, $5, $6, $7, $8)
           on conflict (id) do update set title = excluded.title, category = excluded.category, min_size = excluded.min_size,
             max_size = excluded.max_size, max_entries = excluded.max_entries, capacity = excluded.capacity, sort_order = excluded.sort_order`,
          [id, title, cat, min, max, entries, capacity, ++order]);
        // keep rounds that already have check-ins or results; replace names/times/limits
        await c.query('delete from event_rounds where event_id = $1 and round_no > $2', [id, rounds.length]);
        for (let i = 0; i < rounds.length; i++) {
          const [name, start, end, maxQ, online] = rounds[i];
          await c.query(
            `insert into event_rounds (event_id, round_no, name, starts_at, ends_at, max_qualifiers, online)
             values ($1, $2, $3, $4, $5, $6, $7)
             on conflict (event_id, round_no) do update set name = excluded.name, starts_at = excluded.starts_at,
               ends_at = excluded.ends_at, max_qualifiers = excluded.max_qualifiers, online = excluded.online`,
            [id, i + 1, name, start, end, maxQ, !!online]);
        }
      }
      await c.query('delete from pass_events');
      for (const [pass, list] of Object.entries(PASSES)) {
        for (const ev of list) await c.query('insert into pass_events (pass_id, event_id) values ($1, $2)', [pass, ev]);
      }
      await c.query(`update pass_types set active = false where id = 'flagship'`);
    }
  },
  {
    version: 5,
    name: 'hackathon Round 1 tables (shared with the hackathon site) and its switches',
    async run(c) {
      await c.query(`
        create table if not exists hackathon_submissions (
          team_id             text primary key references teams (id) on delete cascade,
          statement_id        text not null,
          statement_title     text not null,
          project_title       text not null,
          live_url            text not null,
          repo_url            text not null,
          ppt_url             text not null,
          submitted_by        text not null,
          first_submitted_at  timestamptz not null default now(),
          updated_at          timestamptz not null default now(),
          edits               integer not null default 0,
          sheet_synced_at     timestamptz
        );
        create table if not exists hackathon_state (
          key         text primary key,
          value       text not null,
          updated_at  timestamptz not null default now()
        );`);
    }
  },
  {
    version: 6,
    name: 'Google Forms registrations: admin approves the payment, then the team and its QR are made',
    async run(c) {
      await c.query(`
        -- A team can now be made from a form, before its captain ever signs in.
        alter table teams alter column captain_user_id drop not null;
        alter table teams add column if not exists form_team_id text;          -- e.g. TP-001 from the Google Sheet
        create unique index if not exists teams_form_team_idx on teams (form_team_id) where form_team_id is not null;

        -- An approved registration becomes a 'paid' order with no signed-in user.
        alter table orders alter column user_id drop not null;
        alter table orders add column if not exists registration_id text;

        -- One row per Google Form response. Pending until an admin approves or rejects it.
        create table if not exists registrations (
          id                text primary key,                       -- AN27R-XXXXXXXXXX
          source            text not null unique,                   -- sheet tab + row, e.g. FR_TECH#12
          pass_id           text not null references pass_types (id),
          form_team_id      text,                                   -- Team ID the sheet gave (TP-001 …)
          existing_team_id  text,                                   -- Team ID the team typed (second pass)
          team_name         text not null,
          captain_email     text not null,
          people            jsonb not null,                         -- [{role, name, email, phone, college, reg_no}]
          lineup            jsonb not null default '{}',            -- {"Paper Presentation": ["Captain", "Member 2"]}
          utr               text not null,
          screenshot_url    text,
          form_email        text,                                   -- the Google account that filled the form
          submitted_at      timestamptz not null default now(),
          updated_at        timestamptz not null default now(),
          status            text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
          decided_by        text,
          decided_at        timestamptz,
          reason            text,                                   -- why it was rejected
          notes             text,                                   -- what approval could not apply (line-ups)
          edited_after      timestamptz,                            -- the form was edited after the decision
          team_id           text references teams (id),
          order_id          text references orders (id)
        );
        create index if not exists registrations_status_idx on registrations (status, submitted_at);
        create index if not exists registrations_captain_idx on registrations (captain_email);
        create index if not exists registrations_utr_idx on registrations (upper(utr));`);
      // The flagship pass is sold through its form now. Starting prices (DUMMY): change them in pass_types.
      await c.query(`update pass_types set active = true where id = 'flagship'`);
      for (const [id, amount] of [['tech', 300], ['non-tech', 200], ['hackathon', 400], ['flagship', 500]]) {
        await c.query(`update pass_types set amount = $2 where id = $1 and amount = 1.00`, [id, amount]);
      }
    }
  },
  {
    version: 7,
    name: 'arcade leaderboard for registered players; Capture The Flag is for teams of exactly 2',
    async run(c) {
      await c.query(`
        -- Astro Dodge (home page arcade): one best score per registered player.
        create table if not exists arcade_scores (
          email       text primary key,                 -- lower-case Google email
          user_id     uuid,
          name        text not null,                    -- shown on the leaderboard as "FIRST L."
          best        int  not null default 0 check (best >= 0),
          plays       int  not null default 0,
          updated_at  timestamptz not null default now()
        );
        create index if not exists arcade_scores_best_idx on arcade_scores (best desc, updated_at);`);
      await c.query(`update events set min_size = 2, max_size = 2 where id = 'capture-the-flag'`);
    }
  },
  {
    version: 8,
    name: 'six passes, prices per person: Workshop Pass and Tech + Non-Tech Pass; the workshop only in its own pass',
    async run(c) {
      // Prices are PER PERSON now (an approved form's order = price x people on the form).
      const PASSES = [
        ['tech', 'TECH PASS', 249, 1],
        ['non-tech', 'NON-TECH PASS', 199, 2],
        ['tech-non-tech', 'TECH + NON-TECH PASS', 349, 3],
        ['workshop', 'WORKSHOP PASS', 149, 4],
        ['hackathon', 'HACKATHON PASS', 249, 5],
        ['flagship', 'FLAGSHIP PASS', 200, 6]
      ];
      for (const [id, title, amount, sort] of PASSES) {
        await c.query(
          `insert into pass_types (id, title, amount, active, sort_order) values ($1, $2, $3, true, $4)
           on conflict (id) do update set title = excluded.title, amount = excluded.amount, active = true,
             sort_order = excluded.sort_order`, [id, title, amount, sort]);
      }
      // The workshop is in the Workshop Pass only (not in Non-Tech, Tech or Tech + Non-Tech).
      await c.query(`delete from pass_events where event_id = 'workshop'`);
      await c.query(`insert into pass_events (pass_id, event_id) values ('workshop', 'workshop') on conflict do nothing`);
      // Tech + Non-Tech = every event of both passes.
      await c.query(`delete from pass_events where pass_id = 'tech-non-tech'`);
      await c.query(
        `insert into pass_events (pass_id, event_id)
         select distinct 'tech-non-tech', event_id from pass_events where pass_id in ('tech', 'non-tech')
         on conflict do nothing`);
    }
  },
  {
    version: 9,
    name: 'teams form on the site before payment; passes bought on the site (UPI + UTR + screenshot), checked by hand',
    async run(c) {
      await c.query(`
        -- A team made on the website (captain signs in, sends requests, then pays).
        alter table teams add column if not exists site_made boolean not null default false;

        -- A member is "paid" once a payment covering them is submitted (under review) or approved.
        -- Every paid member holds every pass the team bought.
        alter table team_people add column if not exists paid boolean not null default false;
        update team_people tp set paid = true
         where tp.status = 'accepted'
           and exists (select 1 from orders o where o.team_id = tp.team_id and o.status = 'paid');

        -- Orders can now be under review (events open) or failed (payment rejected).
        alter table orders drop constraint if exists orders_status_check;
        alter table orders add constraint orders_status_check
          check (status in ('pending', 'review', 'paid', 'failed'));
        alter table orders add column if not exists payment_id text;

        -- One UPI payment made on the site: one or more passes for every paid member,
        -- or the team's passes for members who joined later.
        create table if not exists payments (
          id              text primary key,                    -- AN27P-XXXXXXXX (also the UPI note)
          team_id         text not null references teams (id) on delete cascade,
          kind            text not null check (kind in ('passes', 'members')),
          pass_ids        text[] not null,
          emails          text[] not null,                     -- the members this payment covers
          per_person      numeric(10,2) not null,              -- sum of the pass prices
          base_amount     numeric(10,2) not null,              -- per_person x members
          amount          numeric(10,2) not null,              -- base + a few random paise, so each payment is unique
          status          text not null default 'awaiting'
                          check (status in ('awaiting', 'review', 'approved', 'rejected', 'cancelled')),
          utr             text,
          screenshot      bytea,
          screenshot_type text,
          screenshot_hash text,                                -- sha256 of the stored image
          file_hash       text,                                -- sha256 of the screenshot file (from the sheet's script)
          screenshot_url  text,                                -- the screenshot in Google Drive (payment form)
          source          text unique,                         -- the payment form's sheet row, e.g. PAYMENTS#12
          form_email      text,                                -- the Google account that filled the payment form
          form_error      text,                                -- why the last form response could not be used
          edited_after    timestamptz,                         -- the form was edited after the decision
          created_by      text not null,
          created_at      timestamptz not null default now(),
          submitted_at    timestamptz,
          decided_by      text,
          decided_at      timestamptz,
          reason          text
        );
        create index if not exists payments_team_idx on payments (team_id);
        create index if not exists payments_status_idx on payments (status, submitted_at);
        create index if not exists payments_utr_idx on payments (upper(utr));

        -- Deadlines: the Hackathon closes on 2 January 2027, 6 PM IST.
        alter table pass_types add column if not exists sale_until timestamptz;
        alter table events add column if not exists register_until timestamptz;

        -- The Flagship event (3-4 players).
        alter table events drop constraint if exists events_category_check;
        alter table events add constraint events_category_check
          check (category in ('tech', 'non-tech', 'hackathon', 'flagship'));`);

      await c.query(`update pass_types set sale_until = '2027-01-02T18:00:00+05:30' where id = 'hackathon'`);
      await c.query(`update events set register_until = '2027-01-02T18:00:00+05:30' where id = 'hackathon'`);

      const order = (await c.query('select coalesce(max(sort_order), 0) + 1 as n from events')).rows[0].n;
      await c.query(
        `insert into events (id, title, category, min_size, max_size, max_entries, capacity, sort_order)
         values ('flagship', 'FLAGSHIP EVENT', 'flagship', 3, 4, 4, null, $1)
         on conflict (id) do nothing`, [order]);
      await c.query(
        `insert into event_rounds (event_id, round_no, name, starts_at, ends_at, max_qualifiers, online)
         values ('flagship', 1, 'FLAGSHIP', null, null, null, false) on conflict do nothing`);
      await c.query(`insert into pass_events (pass_id, event_id) values ('flagship', 'flagship') on conflict do nothing`);

      // Team sizes (20 Dec 2026): Imposter: Code 3-4, Syntax Speedway 3-4, Hackathon 2-4, Flagship 3-4.
      for (const [id, min, max] of [['imposter-the-code', 3, 4], ['syntax-speedway', 3, 4], ['hackathon', 2, 4], ['flagship', 3, 4]]) {
        await c.query('update events set min_size = $2, max_size = $3 where id = $1', [id, min, max]);
      }
      // A team may register again with its remaining members (no one twice): up to 4 entries per event.
      await c.query('update events set max_entries = 4');

      // One team per person, as a database rule, where the data already allows it.
      const dup = await c.query(
        `select email from team_people where status = 'accepted' group by email having count(*) > 1 limit 1`);
      if (!dup.rows.length) {
        await c.query(`create unique index if not exists team_people_one_team on team_people (email) where status = 'accepted'`);
      } else {
        console.warn('[db] some people are in two teams: one-team rule enforced by the site only until that is fixed');
      }

      await c.query(`insert into app_settings (key, value) values ('upi_id', '') on conflict (key) do nothing`);
      await c.query(`insert into app_settings (key, value) values ('upi_name', 'ASTRANOVA 2K27') on conflict (key) do nothing`);
      await c.query(`insert into app_settings (key, value) values ('pay_form_url', '') on conflict (key) do nothing`);
    }
  },
  {
    version: 10,
    name: 'pay on the site (UTR + screenshot), events open after approval, one QR per pass',
    async run(c) {
      // One QR per approved pass of a team. The scanner finds the team and the pass from it.
      await c.query(`
        create table if not exists team_pass_qr (
          team_id text not null references teams(id) on delete cascade,
          pass_id text not null,
          qr_code text not null unique,
          created_at timestamptz not null default now(),
          primary key (team_id, pass_id)
        )`);
      // The Google Sheet's copy of each site payment (row written + screenshot saved to Drive).
      // Everyone who has signed in on the website (captains can send requests only to them).
      await c.query(`
        create table if not exists site_users (
          email text primary key,
          user_id uuid not null,
          first_seen timestamptz not null default now(),
          last_seen timestamptz not null default now()
        )`);
      await c.query(`insert into site_users (email, user_id) select lower(email), user_id from participants on conflict (email) do nothing`);
      await c.query(`alter table payments add column if not exists sheet_synced_at timestamptz`);
      await c.query(`alter table payments add column if not exists sheet_status text`);
      // team_people.paid now means "a payment covering this person is APPROVED" (can play).
      // Older teams from the per-pass Google Forms keep what they had.
      await c.query(`
        update team_people tp set paid = exists (
            select 1 from payments p where p.team_id = tp.team_id and p.status = 'approved' and tp.email = any(p.emails))
          from teams t
         where t.id = tp.team_id and t.site_made`);
    }
  },
  {
    version: 11,
    name: 'play alone (solo) or with a team',
    async run(c) {
      // A solo player is a team of one that sends no requests. Alone (solo, or a team of one so far)
      // only passes with an event playable by one person can be bought.
      await c.query(`alter table teams add column if not exists solo boolean not null default false`);
    }
  },
  {
    version: 12,
    name: 'non-tech times from the 20 Dec schedule; Escape Room: 22 teams in two sessions',
    async run(c) {
      // [event, round 1 start, round 1 end]: the event's new slot. Later rounds keep their names but lose
      // their old times (only the event's slot is known now), so the team page shows no wrong time.
      const SLOTS = [
        ['rubber-band-mission', T('08', '14:00'), T('08', '16:00')],
        ['anime-quiz', T('08', '10:00'), T('08', '12:00')],
        ['escape-room', T('09', '09:00'), T('09', '16:00')],
        ['blindfold-maze', T('09', '09:00'), T('09', '12:00')],
        ['guess-the-object', T('09', '14:00'), T('09', '16:00')]
      ];
      for (const [id, start, end] of SLOTS) {
        await c.query('update event_rounds set starts_at = $2, ends_at = $3 where event_id = $1 and round_no = 1', [id, start, end]);
        await c.query('update event_rounds set starts_at = null, ends_at = null where event_id = $1 and round_no > 1', [id]);
      }
      await c.query(`update events set capacity = 22 where id = 'escape-room'`);
    }
  },
  {
    version: 13,
    name: 'indexes for the busiest lookups (team page, inbox, scanner, payments)',
    async run(c) {
      await c.query(`
        create index if not exists orders_team_status_idx on orders (team_id, status);
        create index if not exists orders_payment_idx on orders (payment_id);
        create index if not exists orders_pass_status_idx on orders (pass_id, status);
        create index if not exists team_people_team_status_idx on team_people (team_id, status);
        create index if not exists team_people_email_status_idx on team_people (email, status);
        create index if not exists entries_event_idx on entries (event_id);
        create index if not exists entry_members_email_idx on entry_members (email);
        create index if not exists pass_events_event_idx on pass_events (event_id);
        create index if not exists gate_checkins_team_day_idx on gate_checkins (team_id, day);
        create index if not exists gate_checkins_day_email_idx on gate_checkins (day, email);
        create index if not exists payments_emails_idx on payments using gin (emails);
        create index if not exists payments_amount_open_idx on payments (amount) where status in ('awaiting', 'review');
        create index if not exists site_users_user_idx on site_users (user_id);`);
    }
  },
  {
    version: 14,
    name: 'live updates: every change to a team, payment, entry, check-in or result is announced (pg_notify)',
    async run(c) {
      // One small message per changed row on channel astra_live, sent when the change is committed:
      // { t: table, team: team id (if any), emails: [people it concerns] }. The API passes it on to the
      // open pages (GET /api/live), which then load their data again: no refresh needed.
      await c.query(`
        create or replace function astra_live_notify() returns trigger language plpgsql as $fn$
        declare
          r jsonb;
          team text;
          emails jsonb := '[]'::jsonb;
        begin
          r := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
          team := case when tg_table_name = 'teams' then r->>'id' else r->>'team_id' end;
          if team is null and r ? 'entry_id' then
            select e.team_id into team from entries e where e.id = r->>'entry_id';
          end if;
          if r ? 'email' then emails := jsonb_build_array(r->>'email'); end if;
          if tg_table_name = 'payments' and jsonb_typeof(r->'emails') = 'array' then emails := r->'emails'; end if;
          if tg_table_name = 'registrations' then
            emails := coalesce((select jsonb_agg(distinct lower(x->>'email')) from jsonb_array_elements(
                        case when jsonb_typeof(r->'people') = 'array' then r->'people' else '[]'::jsonb end) x
                        where x->>'email' is not null), '[]'::jsonb)
                      || jsonb_build_array(lower(coalesce(r->>'captain_email', ''))) || jsonb_build_array(lower(coalesce(r->>'form_email', '')));
          end if;
          perform pg_notify('astra_live', left(jsonb_build_object('t', tg_table_name, 'team', team, 'emails', emails)::text, 7900));
          return null;
        end $fn$`);
      const TABLES = ['teams', 'team_people', 'orders', 'payments', 'entries', 'entry_members', 'entry_rounds',
        'gate_checkins', 'team_pass_qr', 'hackathon_submissions', 'hackathon_state', 'registrations', 'event_rounds',
        'events', 'pass_types', 'pass_events', 'app_settings', 'staff', 'arcade_scores'];
      for (const t of TABLES) {
        const { rows } = await c.query('select to_regclass($1) as r', ['public.' + t]);
        if (!rows[0].r) continue; // a table this database does not have
        await c.query(`drop trigger if exists astra_live on ${t}`);
        await c.query(`drop trigger if exists astra_live_upd on ${t}`);
        await c.query(`create trigger astra_live after insert or delete on ${t} for each row execute function astra_live_notify()`);
        // an update that changes nothing (e.g. "save the same value again") announces nothing
        await c.query(`create trigger astra_live_upd after update on ${t} for each row
                         when (old.* is distinct from new.*) execute function astra_live_notify()`);
      }
    }
  },
  {
    version: 15,
    name: 'the captain can buy an individual pass (the Workshop Pass) for members who do not hold it',
    async run(c) {
      await c.query(`alter table payments drop constraint if exists payments_kind_check`);
      await c.query(`alter table payments add constraint payments_kind_check check (kind in ('passes', 'members', 'individual'))`);
    }
  },
  {
    version: 16,
    name: 'the Flagship event is Predator’s Pursuit: Round 1 The Oxygen Rush (Day 1), final for the top 6 (Day 2)',
    async run(c) {
      await c.query(`update events set title = 'PREDATOR’S PURSUIT' where id = 'flagship'`);
      for (const [no, name, start, end, maxQ] of [
        [1, 'THE OXYGEN RUSH', T('08', '10:30'), T('08', '12:20'), 6],
        [2, 'FINAL', T('09', '10:30'), T('09', '12:30'), null]
      ]) {
        await c.query(
          `insert into event_rounds (event_id, round_no, name, starts_at, ends_at, max_qualifiers, online)
           values ('flagship', $1, $2, $3, $4, $5, false)
           on conflict (event_id, round_no) do update set name = excluded.name, starts_at = excluded.starts_at,
             ends_at = excluded.ends_at, max_qualifiers = excluded.max_qualifiers`,
          [no, name, start, end, maxQ]);
      }
    }
  },
  {
    version: 17,
    name: 'launch: the arcade leaderboard starts empty (every score so far was a test run)',
    async run(c) {
      await c.query(`delete from arcade_scores`);
    }
  },
  {
    version: 18,
    name: 'invite links: a secret per team that lets a friend join from WhatsApp or a QR',
    async run(c) {
      await c.query(`alter table teams add column if not exists invite_code text`);
      await c.query(`create unique index if not exists teams_invite_code_idx on teams (invite_code) where invite_code is not null`);
    }
  },
  {
    version: 19,
    name: 'Predator’s Pursuit times (22 Dec): Round 1 Day 1 in two sessions 10:00 AM-12:30 PM and 2:00-4:30 PM; final Day 2 1:30-4:15 PM',
    async run(c) {
      // Round 1 spans both sessions (like the Escape Room), so its timer and clash check cover the whole day.
      await c.query(`update event_rounds set starts_at = $1, ends_at = $2 where event_id = 'flagship' and round_no = 1`, [T('08', '10:00'), T('08', '16:30')]);
      await c.query(`update event_rounds set starts_at = $1, ends_at = $2 where event_id = 'flagship' and round_no = 2`, [T('09', '13:30'), T('09', '16:15')]);
    }
  },
  {
    version: 20,
    name: 'Astro Dodge leaderboard starts again, now for pass holders only (the old scores are kept in arcade_scores_backup_20261223)',
    async run(c) {
      await c.query('lock table arcade_scores in exclusive mode'); // no score can slip in between the copy and the clear
      await c.query('create table arcade_scores_backup_20261223 as table arcade_scores');
      const { rowCount } = await c.query('delete from arcade_scores');
      console.log(`[db] arcade leaderboard: ${rowCount} scores copied to arcade_scores_backup_20261223 and cleared`);
    }
  },
  {
    version: 21,
    name: 'the Flagship event is now called Survival Syndicate; its Round 2 is Predator’s Pursuit',
    async run(c) {
      await c.query(`update events set title = 'SURVIVAL SYNDICATE' where id = 'flagship'`);
      await c.query(`update event_rounds set name = 'PREDATOR’S PURSUIT' where event_id = 'flagship' and round_no = 2`);
    }
  },
  {
    version: 22,
    name: 'the Hackathon and the Flagship are for teams of 3 or 4 (teams, payments and entries made before stay as they are)',
    async run(c) {
      await c.query(`update events set min_size = 3, max_size = 4 where id in ('hackathon', 'flagship')`);
      // Nothing is changed for them: they keep their pass and can still add members. Only counted here.
      const { rows } = await c.query(
        `select o.pass_id, o.status, count(distinct o.team_id)::int as n from orders o
          where o.pass_id in ('hackathon', 'flagship') and o.status in ('paid', 'review')
            and (select count(*) from team_people tp where tp.team_id = o.team_id and tp.status = 'accepted') < 3
          group by 1, 2 order by 1, 2`);
      console.log('[db] teams under 3 people that already have the pass: ' + (rows.map(r => `${r.pass_id} ${r.status} ${r.n}`).join(', ') || 'none'));
    }
  },
  {
    version: 23,
    name: 'two workshops at the same time, Rs 150 each, one per person: Docker & Kubernetes, and LLMs & Agentic AI',
    async run(c) {
      const old = (await c.query(`select sort_order from events where id = 'workshop'`)).rows[0];
      const sort = old ? old.sort_order : 0;
      // room for a second workshop in the lists
      await c.query('update events set sort_order = sort_order + 1 where sort_order > $1', [sort]);
      await c.query('update pass_types set sort_order = sort_order + 1 where sort_order > 4');
      for (const [i, [id, title]] of [
        ['workshop-docker', 'DOCKER & KUBERNETES WORKSHOP'],
        ['workshop-ai', 'LLMS & AGENTIC AI WORKSHOP']
      ].entries()) {
        await c.query(
          `insert into events (id, title, category, min_size, max_size, max_entries, capacity, sort_order)
           values ($1, $2, 'tech', 1, 4, 4, null, $3) on conflict (id) do nothing`, [id, title, sort + i]);
        await c.query(
          `insert into event_rounds (event_id, round_no, name, starts_at, ends_at, max_qualifiers, online)
           values ($1, 1, 'WORKSHOP', $2, $3, null, false) on conflict do nothing`, [id, T('09', '14:30'), T('09', '16:00')]);
        await c.query(
          `insert into pass_types (id, title, amount, active, sort_order) values ($1, $2, 150, true, $3)
           on conflict (id) do nothing`, [id, title + ' PASS', 4 + i]);
        // the older single Workshop Pass opens either workshop: its holder is registered for one of them
        await c.query(`insert into pass_events (pass_id, event_id) values ($1, $1), ('workshop', $1) on conflict do nothing`, [id]);
      }
      // The single Workshop Pass is no longer sold. Payments and orders for it stay valid.
      await c.query(`update pass_types set active = false where id = 'workshop'`);
      const { rows } = await c.query(
        `select status, count(*)::int as n from payments where 'workshop' = any(pass_ids) and status <> 'cancelled' group by 1 order by 1`);
      console.log('[db] payments for the single Workshop Pass: ' + (rows.map(r => `${r.status} ${r.n}`).join(', ') || 'none'));

      // The single workshop event goes: desk staff of it get both, and a line-up for it is taken out
      // (its players keep their pass and register for one of the two). A checked-in one would stay.
      await c.query(
        `update staff set events = array_remove(events, 'workshop') || array['workshop-docker', 'workshop-ai'] where 'workshop' = any(events)`);
      const gone = await c.query(
        `delete from entries e where e.event_id = 'workshop'
            and not exists (select 1 from entry_rounds r where r.entry_id = e.id and r.checked_in_at is not null)
          returning e.team_id`);
      if (gone.rowCount) {
        await c.query(`insert into audit_log (actor, action, details) values ('migration 23', 'workshop entries to register again', $1)`,
          [JSON.stringify({ team_ids: gone.rows.map(r => r.team_id) })]);
      }
      console.log(`[db] line-ups of the single workshop to register again: ${gone.rowCount}`);
      await c.query(`delete from events where id = 'workshop' and not exists (select 1 from entries where event_id = 'workshop')`);
    }
  },
  {
    version: 24,
    name: 'Capture The Flag: the top 20 teams of Round 1 play Round 2 (it was 10)',
    async run(c) {
      await c.query(`update event_rounds set max_qualifiers = 20 where event_id = 'capture-the-flag' and round_no = 1`);
    }
  },
  {
    version: 25,
    name: 'Syntax Speedway is for teams of 2 to 4 (it was 3 or 4); no other event changes',
    async run(c) {
      await c.query(`update events set min_size = 2, max_size = 4 where id = 'syntax-speedway'`);
    }
  },
  {
    version: 26,
    name: 'Syntax Speedway race site: race state, cars, questions (samples only) and the race log',
    async run(c) {
      await c.query(`
        create table if not exists speedway_race (
          id          int primary key default 1 check (id = 1),
          heat        int not null default 0,          -- goes up each time a round is opened
          round_no    int not null default 0,          -- 0 none yet, 1 Qualifying Lap, 2 Grand Final Lap
          status      text not null default 'closed' check (status in ('closed', 'lobby', 'running', 'paused', 'finished')),
          minutes     int not null default 70,
          starts_at   timestamptz,
          ends_at     timestamptz,
          paused_at   timestamptz,
          cut_done    boolean not null default false,  -- the Grand Final teams are chosen
          shop_open   boolean not null default false,
          rehearsal   boolean not null default false,  -- this round runs on sample questions
          sales       jsonb not null default '[]',     -- the flash sales of this lap: [{ at, end, on }]
          test        boolean not null default true,   -- a team test: only the testers race, registered teams wait
          testers     jsonb not null default '[]'      -- [{ id: 'TEST-1', name, emails }]
        );
        insert into speedway_race (id) values (1) on conflict do nothing;

        create table if not exists speedway_cars (
          entry_id       text primary key,              -- the entry, or TEST-1, TEST-2… for a car of the team test
          real_entry     text generated always as (case when entry_id like 'TEST-%' then null else entry_id end) stored
                           references entries (id) on delete cascade,
          no             int not null unique,           -- the car number everyone sees
          seen_heat      int not null default -1,       -- the last heat its team opened the page in: in the pits when it is the heat of now
          grid           int,                           -- place on the Grand Final grid; null = the box with its number
          cleared        int not null default 0,        -- checkpoints cleared in this lap
          score          int not null default 0 check (score >= 0),
          r1_score       int,
          coins          int not null default 20 check (coins >= 0), -- buy cards and clues
          r1_coins       int,
          hand           text[] not null default '{}',  -- at most 2 cards
          pit_until      timestamptz,
          frozen_until   timestamptz,
          reverse_until  timestamptz,
          oil            boolean not null default false,
          dbl            boolean not null default false,
          played         boolean not null default false, -- a card was played since the last checkpoint
          last_target    int,
          last_ok_at     timestamptz,                   -- last correct answer: decides ties
          finish_pos     int,
          qualified      boolean,
          dq             boolean not null default false,
          shop_used      boolean not null default false,
          question_at    timestamptz,                    -- when its question appeared; null = at the start of the lap
          road           text check (road in ('detour', 'gamble')), -- the Crossroads: the road taken on this question
          clue           boolean not null default false, -- the clue of this question was bought
          detour_id      bigint,
          detours        bigint[] not null default '{}', -- detours driven in this lap
          choices        text[],                         -- the four answers of a gamble, in the order shown
          lost           int not null default 0,         -- gambles lost in this lap
          boosted        boolean not null default false, -- the last checkpoint was cleared by a Boost
          thaw_until     timestamptz,                    -- can not be frozen again before this
          bonus          int not null default 0,         -- finish bonus of this lap
          created_at     timestamptz not null default now()
        );

        create table if not exists speedway_questions (
          id          bigserial primary key,
          round_no    int not null check (round_no between 0 and 2),
          slot        int check (slot between 1 and 30), -- the checkpoint; null = spare
          level       int not null default 2 check (level between 1 and 3), -- easy, medium, hard: decides the points
          kind        text not null default 'output' check (kind in ('output', 'bug', 'logic', 'puzzle', 'numbers', 'picture', 'computer', 'network', 'data', 'ai', 'tech')),
          title       text not null default '',
          prompt      text not null,
          figure      text not null default '',          -- a table as plain text, or an SVG picture
          code_c      text not null default '',
          code_py     text not null default '',
          answers     text[] not null,                   -- never sent to a player
          clue        text not null default '',
          wrong       text[] not null default '{}',      -- three wrong answers for the Gamble
          detour      boolean not null default false,    -- an easy question for the Detour; slot = the order they come in
          exact       boolean not null default false,    -- capital letters matter
          sample      boolean not null default false,
          updated_at  timestamptz not null default now()
        );
        create unique index if not exists speedway_questions_slot on speedway_questions (round_no, detour, slot) where slot is not null;

        create table if not exists speedway_log (
          id        bigserial primary key,
          at        timestamptz not null default now(),
          heat      int not null,
          round_no  int not null,
          car_no    int,
          kind      text not null,
          public    boolean not null default true,       -- shown in the race feed
          data      jsonb not null default '{}'
        );
        create index if not exists speedway_log_heat on speedway_log (heat, id);`);
      for (const q of require('./speedway-samples')) {
        await c.query(
          `insert into speedway_questions (round_no, slot, level, kind, title, prompt, figure, code_c, code_py, answers, clue, wrong, detour, sample)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, true)`,
          [q.round_no, q.slot, q.level, q.kind, q.title, q.prompt, q.figure || '', q.code_c || '', q.code_py || '', q.answers, q.clue || '', q.wrong || [], !!q.detour]);
      }
    }
  },
  {
    version: 27,
    name: 'Syntax Speedway: a slide on oil, Steal takes coins, Reverse sends attacks back, waits that end by themselves',
    async run(c) {
      await c.query(`
        alter table speedway_cars
          add column if not exists slip_until     timestamptz,                     -- slid off on oil until then
          add column if not exists loot_until     timestamptz,                     -- safe from Steal until then
          add column if not exists last_target_at timestamptz,
          add column if not exists frozen_by      int,                             -- car numbers: a Reverse sends it back
          add column if not exists oil_by         int,
          add column if not exists half           boolean not null default false   -- the next right answer brings no coins (first: half of them)`);
    }
  },
  {
    version: 28,
    name: 'Syntax Speedway: a card costs more each time the same team buys it; no practice lap',
    async run(c) {
      await c.query(`alter table speedway_cars add column if not exists bought jsonb not null default '{}'`); // card → times bought in this lap
      await c.query(`delete from speedway_questions where round_no = 0`);
      await c.query(`update speedway_race set status = 'closed', starts_at = null, ends_at = null, paused_at = null, rehearsal = false where round_no = 0`);
    }
  },
  {
    version: 29,
    name: 'the Hackathon is one round, 8 Jan 9 AM to 5 PM; problem statement files an admin publishes; 1st, 2nd and 3rd place instead of qualifiers',
    async run(c) {
      await c.query(
        `update event_rounds set name = 'HACKATHON', starts_at = $1, ends_at = $2, online = false, max_qualifiers = null, published_at = null
          where event_id = 'hackathon' and round_no = 1`, [T('08', '09:00'), T('08', '17:00')]);
      await c.query(`delete from event_rounds where event_id = 'hackathon' and round_no > 1`);
      // The hackathon site makes these tables too, so either service may start first.
      await c.query(`
        create table if not exists hackathon_statements (
          id           text primary key,                -- PS-01, PS-02…
          title        text not null,
          theme        text not null default '',
          sponsor      text not null default '',
          description  text not null default '',
          file_name    text not null,
          file_type    text not null,
          file_size    integer not null,
          created_by   text not null,
          created_at   timestamptz not null default now(),
          updated_at   timestamptz not null default now()
        );
        -- The file itself apart, so lists and live updates never carry it.
        create table if not exists hackathon_statement_files (
          statement_id  text primary key references hackathon_statements (id) on delete cascade,
          data          bytea not null
        );
        -- The winners; teams and visitors see them once hackathon_state 'winners_at' is set (ANNOUNCE).
        create table if not exists hackathon_winners (
          place       int primary key check (place between 1 and 3),
          team_id     text not null unique references teams (id) on delete cascade,
          updated_at  timestamptz not null default now()
        );
        drop trigger if exists astra_live on hackathon_winners;
        create trigger astra_live after insert or update or delete on hackathon_winners
          for each row execute function astra_live_notify();
        drop trigger if exists astra_live on hackathon_statements;
        create trigger astra_live after insert or update or delete on hackathon_statements
          for each row execute function astra_live_notify();
        insert into hackathon_state (key, value) values ('submit_mode', 'auto'), ('statements_mode', 'hidden')
          on conflict (key) do update set value = excluded.value, updated_at = now();`);
    }
  },
  {
    version: 30,
    name: 'registration for everything, the Hackathon included, closes on 7 January 2027, 11:59 PM IST',
    async run(c) {
      const at = '2027-01-07T23:59:00+05:30';
      await c.query(`update pass_types set sale_until = $1 where id = 'hackathon'`, [at]);
      await c.query(`update events set register_until = $1 where id = 'hackathon'`, [at]);
      await c.query(
        `insert into app_settings (key, value) values ('planner_lock_at', $1)
         on conflict (key) do update set value = excluded.value`, [at]);
    }
  }
];

async function runMigrations(client) {
  await client.query(`insert into app_settings (key, value) values ('schema_version', '1') on conflict (key) do nothing`);
  const cur = Number((await client.query(`select value from app_settings where key = 'schema_version'`)).rows[0].value);
  for (const m of MIGRATIONS) {
    if (m.version <= cur) continue;
    await client.query('BEGIN');
    try {
      await m.run(client);
      await client.query(`update app_settings set value = $1 where key = 'schema_version'`, [String(m.version)]);
      await client.query('COMMIT');
      console.log(`[db] migration ${m.version} done: ${m.name}`);
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    }
  }
}

module.exports = { runMigrations };
