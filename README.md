# Astranova 2K27 · Google Forms registration + team QR

Same website, teams, team QR, scanner, results and admin as the PayU version — but **no online payment**.
Teams register through **four Google Forms** (Tech, Non-Tech, Hackathon, Flagship) and pay by UPI.
An **admin approves each payment** on `admin.html`; only then is the team made and its **QR generated**.

```
Google Form ─▶ Google Sheet ─(Apps Script, FORM_SECRET)─▶ backend: PENDING registration
                                                            │
                         admin.html → PAYMENTS → APPROVE ───┘
                                                            ▼
            team (found or new) + ONE team QR + people from the form + pass events unlocked
            + the form's line-up as entries   → team.html shows the QR (sign in with the form's Gmail)
                                            → scanner.html / results.html work as before
```

| Folder | What | Deploy as |
|---|---|---|
| `frontend/` | Website (Next.js static export; team, scanner, results and admin pages are React and update live), `npm run build && npm start` | Railway service 1 |
| `backend/` | API (Node + Express + PostgreSQL), `npm start`, health `/api/health` | Railway service 2 (+ Postgres) |
| `sheet/` | Apps Script: `astranova_forms.gs` (makes the 4 forms) + `site-sync.gs` (sends responses to the backend) | Google Apps Script |
| `supabase/` | `01_profiles.sql` for Google sign-in profiles (already done if you use the same Supabase project), then `02_phone_10_digits.sql` (10-digit phone rule) | Supabase SQL editor |

## How approval works

1. A team fills its pass's form: team name, captain + up to 3 members (name, email, phone, college, register no.),
   who plays which event, UPI transaction ID (UTR) and a payment screenshot. The sheet gives it a Team ID (`TP-001`…).
2. `site-sync.gs` sends the row to `POST /api/forms/submission` → a **pending registration**. No team, no QR yet.
   Editing the form while pending updates it; editing after a decision is only flagged.
3. **admin.html → PAYMENTS**: each response with its people, line-up, UTR, screenshot link and warnings
   (UTR used in another form, no screenshot, form edited after the decision). **APPROVE** or **REJECT (with a reason)**.
4. APPROVE, in one transaction:
   - finds the team (Team ID typed in the form → the sheet's Team ID → same captain email) or makes a new one with its QR;
   - adds everyone from the form (accepted, with their details);
   - adds a paid order for the pass, so its events unlock;
   - turns the form's line-up into entries where it fits the event's size rules (the rest is left for the captain on `team.html`).
5. Seconds after a decision the backend calls the sheet's web app (`SHEET_WEBHOOK_URL`, `doPost` in `site-sync.gs`), which pulls decisions back (`GET /api/forms/decisions`): Payment status, Verified by/on. A 5-minute timer is the fallback.
6. Players sign in on the site **with the Gmail they gave in the form** → `passes.html` shows *payment under review*,
   *rejected (reason)* or their team → **TEAM QR**. A second pass (same Team ID or captain email) joins the same team and QR.

Only admins (`ADMIN_EMAILS` or staff role `admin`) approve. Coordinators and volunteers keep their scanner/results access.

## Setup

1. **Railway → New project → Add PostgreSQL.**
2. **Backend service** (root `backend/`): set the variables in `backend/.env.example`. Log shows `[db] tables ready`.
3. **Website service** (root `frontend/`): set the variables in `frontend/.env.example` (`NEXT_PUBLIC_*` are read at build time).
4. **Supabase → Authentication → URL Configuration → Redirect URLs**: add `<NEXT_PUBLIC_SITE_URL>/profile.html`.
5. **Apps Script** (the project that made the forms): add `sheet/site-sync.gs` as a second file; Script Properties
   `SITE_API_URL` = backend address, `SITE_SECRET` = same as `FORM_SECRET`; run `setupSiteSync()`, then `sendAllToSite()`.
6. Sign in on the site with an `ADMIN_EMAILS` account → `admin.html` → PAYMENTS.

Prices are DUMMY: site text in `frontend/src/content/passes.ts`, amounts in the `pass_types` table (₹300/200/400/500).
The flagship pass has no events yet: add rows to `events` and `pass_events` when it is decided.

## API (new or changed)

| Route | Who | What |
|---|---|---|
| `POST /api/forms/submission` | Apps Script (`X-Form-Secret`) | one form response → pending registration |
| `GET /api/forms/decisions` | Apps Script (`X-Form-Secret`) | approved / rejected, for the sheet |
| `GET /api/me/registrations` | signed in | my forms and their status |
| `GET /api/live` | anyone (sign-in token optional) | live updates (Server-Sent Events): "these tables changed", pages load again at once. Staff hear every change, a player only their own teams |
| `GET /api/admin/registrations?status=` | admin | pending / approved / rejected / all |
| `POST /api/admin/registrations/:id/approve` · `/reject` `{reason}` · `/reopen` | admin | decide |

Removed: `/api/orders*`, `/api/payu/*`. Everything else (teams, planner, scanner, results, admin, hackathon switches) is unchanged.

## Database changes (migration 6, automatic)

- `registrations` table (one row per form response).
- `teams.captain_user_id` may be empty (form teams), `teams.form_team_id` (TP-001…).
- `orders.user_id` may be empty (approved forms), `orders.registration_id`.
- `team_people.full_name, phone, college, reg_no` (from the form); names everywhere fall back to them.
