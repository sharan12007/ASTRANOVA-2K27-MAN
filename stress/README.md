# Stress test (k6), TEST environment only

These scripts load-test the **test** Railway project (noble-inspiration). **Never** point them at the live site.
The scripts refuse astranova2k27.com and the live backend.

| Script | What 1 user does |
|---|---|
| `0-seed.js` | **Run first, once.** Makes USERS/4 test teams `STRESS-1…` (players `t1@astra.test` …) through the real path: Google Form response → admin APPROVE. Gives every team the Hackathon Pass, and odd teams the Tech Pass too. Opens hackathon submissions. |
| `A-pages.js` | Opens the home page, then one more page (passes, about, committee or contact) |
| `B-public-api.js` | `/api/passes` (backend) and `/api/round` (hackathon site) |
| `C-signed-in.js` | A signed-in player: my registrations, my teams, my requests, the team page with its QR. Plus 20 gate scanners (`SCANNERS`). |
| `D-hackathon.js` | Hackathon: captains submit and edit, teammates check the page |
| `E-forms.js` | Google Form responses arriving at the backend (`RATE` per second, default 20). They stay pending. |
| `all.js` | Event day: all of the above at the same time |

Default load: **0 → USERS over 10 min, hold 10 min, down 2 min.**
A test **passes** when 95% of requests take under 1 second and fewer than 1% fail.

## 1. One-time setup (Railway → noble-inspiration only)

The test services deploy the **`stress`** branch:
- website and backend: repo ASTRANOVA-2K27-MAN, root `/frontend` and `/backend`;
- hackathon: repo astrahack-27-master.

**Backend variables:**

| Variable | Value |
|---|---|
| `DATABASE_URL` | reference to **noble-inspiration's** Postgres |
| `FORM_SECRET` | a test password |
| `STRESS_TEST_SECRET` | another test password, **at least 16 characters** |
| `ADMIN_EMAILS` | your Gmail |
| `ALLOWED_ORIGINS` | the test website address |
| `DB_POOL_MAX` | `20` (optional) |

**Hackathon variables:**

| Variable | Value |
|---|---|
| `DATABASE_URL` | same Postgres reference |
| `SHEET_WEBHOOK_URL`, `SHEET_SECRET` | the sheet's URL and password |
| `STRESS_TEST_SECRET` | **same** as the backend |

**Website variables:** `NEXT_PUBLIC_API_BASE` = test backend address, `NEXT_PUBLIC_SITE_URL` = test website address.

The backend log must show `STRESS TEST LOGIN IS ON`. **Never** set `STRESS_TEST_SECRET` on the live project.

## 2. Install k6 (Windows)

```
winget install k6 --source winget
k6 version
```

Download this `stress` folder: GitHub → ASTRANOVA-2K27-MAN → branch `stress` → Code → Download ZIP. Open PowerShell in the `stress` folder.

## 3. Set the addresses and passwords (PowerShell, this window only)

Type the passwords yourself. Never put them in a file or send them in chat.

```
$env:WEB="https://<test website>.up.railway.app"
$env:API="https://<test backend>.up.railway.app"
$env:HACK="https://<test hackathon>.up.railway.app"
$env:STRESS_KEY="<STRESS_TEST_SECRET>"
$env:FORM_SECRET="<FORM_SECRET>"
```

## 4. Run: start small, then go up

```
k6 run -e USERS=500 0-seed.js                     # makes 125 teams (about 1-2 min)
k6 run -e USERS=500 -e RAMP=2m -e HOLD=3m A-pages.js
k6 run -e USERS=500 -e RAMP=2m -e HOLD=3m B-public-api.js
k6 run -e USERS=500 -e RAMP=2m -e HOLD=3m C-signed-in.js
k6 run -e USERS=500 -e RAMP=2m -e HOLD=3m D-hackathon.js
k6 run -e RATE=10 E-forms.js
```

If those pass, seed 5000 people and go bigger:

```
k6 run -e USERS=5000 0-seed.js                    # makes 1250 teams (about 10 min)
k6 run -e USERS=2000 all.js
k6 run -e USERS=5000 all.js
```

| Option | Meaning |
|---|---|
| `USERS` | number of players |
| `RAMP` / `HOLD` / `DOWN` | how long to grow / stay / shrink |
| `SCANNERS` | gate scanners in C and all (default 20) |
| `RATE` | form responses per second (E: 20, all: 5) |
| `P95` | target in ms (default 1000) |

**Your laptop:** 5000 users need about 4–8 GB of free memory. If k6 itself reports high CPU, or `dial: i/o timeout` errors, your laptop or Wi-Fi is the limit, not the site. Try 2000.

## 5. Reading the result

At the end k6 prints a summary:

- `http_req_failed`: share of failed requests. Should be under 1%.
- `http_req_duration ... p(95)`: 95% of requests were faster than this. Should be under 1000 ms.
- `checks`: share of answers that were right (200 OK and so on).
- A ✗ next to a threshold means the test failed. The lines tagged `name:` show which request was slow.

While it runs, watch **Railway → test project → each service → Metrics** (CPU, memory) and the **Postgres** metrics. Note which one maxes out first.

## 6. Clean up after testing

1. Railway → noble-inspiration → **Postgres → Data → Query**: paste and run `cleanup.sql`.
2. Test admin page → Hackathon → Submissions → **TIMER**.
3. Google Sheet → **Submissions** tab: sort by Team name and delete the rows starting with `STRESS-`.

## What is changed on this branch (stress only)

- **Test login:** `Authorization: Bearer stress-<n>` with `X-Stress-Key`. It's on **only** when `STRESS_TEST_SECRET` is set; a wrong key gets 401.
- **Sign-in memory:** each Google sign-in is checked with Supabase once a minute, not on every request. This is also good for the live site.
- **Database pool:** 5 → 20 connections (`DB_POOL_MAX`).
- **Hackathon site:** reads names and phones from the form details (team_people) for the sheet.

## Run inside Railway (no laptop or Wi-Fi limit)

1. Railway → **noble-inspiration** → **New → GitHub Repo → ASTRANOVA-2K27-MAN**. Then in **Settings**:
   - **Branch:** `stress`
   - **Root Directory:** `/stress`
   It builds from `stress/Dockerfile`.
2. **Variables** for this new service:

   | Variable | Value |
   |---|---|
   | `WEB` | `https://${{<website service>.RAILWAY_PUBLIC_DOMAIN}}` |
   | `API` | `https://${{<backend service>.RAILWAY_PUBLIC_DOMAIN}}` |
   | `HACK` | `https://${{<hackathon service>.RAILWAY_PUBLIC_DOMAIN}}` |
   | `STRESS_KEY` | `${{<backend service>.STRESS_TEST_SECRET}}` |
   | `FORM_SECRET` | `${{<backend service>.FORM_SECRET}}` |
   | `USERS` | `2000` |
   | `RAMP` / `HOLD` / `DOWN` | `5m` / `10m` / `1m` |
   | `SCAN_FOR` | `16m` |
   | `SCRIPTS` | `0-seed.js all.js` (or one test, e.g. `C-signed-in.js`; `none` = run nothing) |

   (You can also type the addresses and passwords instead of the `${{...}}` references.)
3. **Settings → Networking → Generate Domain**, port **5665**. Open it while the test runs to see the live dashboard. After the test, the same address shows the HTML reports.
4. The full summary is in **Deployments → View logs**.
5. **Every deploy runs the tests again.** When you're done, set `SCRIPTS` = `none` (or delete the service), then run `cleanup.sql`.

## Where to see the results (Railway)

Open the k6 service's address (Settings → Networking → Generate Domain, port 5665).
- While a test runs: the **live k6 dashboard** (real charts, updates every 5 s).
- Between and after tests: the **Stress test reports** page: PASSED / FAILED / ERROR for each test,
  with RESULT (numbers per request), CHARTS (the saved k6 dashboard) and LOG. Refresh the page when a test ends.
- If a test breaks, the error message is shown on that page. No need to open Deploy Logs.
