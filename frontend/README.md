# Astranova 2K27 — website

The Astranova 2K27 site rebuilt as a **Next.js (React + TypeScript)** project. Same pages, same look,
same animations as the old HTML/CSS/JS site, plus full SEO. It builds to plain static HTML
(every page's text is in the HTML for Google) and is served by a tiny Node server, so it
deploys as **one service**.

## Before going live: your checklist

1. **Create the two mailboxes** on astranova2k27.com: `sponsors@astranova2k27.com` and `queries@astranova2k27.com`.
2. **Supabase (once):** SQL Editor → run `supabase/01_profiles.sql` and `supabase/02_registrations.sql`
   (details below), and set the Site URL / Redirect URLs.
3. **Deploy** to Railway (details below).
4. **Activate the Contact us form (once):** open https://astranova2k27.com/contact.html and send one test
   message. FormSubmit emails `queries@astranova2k27.com` an **Activate Form** link: click it. From then on every
   message from the form arrives in that inbox. (Optional: FormSubmit then gives you a random alias; put it in
   `src/content/contact.ts` instead of the address to hide it from bots.)
5. **Test the email buttons** on a computer and a phone: Become a Sponsor and the sponsor CONTACT buttons open an
   email to sponsors@, the footer/contact links open an email to queries@.
6. **SEO:** Google Search Console + sitemap (see "SEO: what you need to do" below), and post the listing text in
   `docs/listing-text.md` on event sites.

## Everything on the site (summary)

- **Home:** boot loader (plays on a new visit from a link and on refresh; not when moving between pages), pixel
  hero with event clock (counts to 8 Jan 2027 8:30 AM IST, then "LIVE NOW" to 9 Jan 7:00 PM IST, with full-screen
  MISSION START / MISSION COMPLETE animations), ticker, Player Briefing (CRT warp background), Choose your mission
  (10 tech + 7 non-tech events with briefings), arcade game, schedule (PRE / DAY 01 / DAY 02, each with TECH and
  NON-TECH timelines; strict Day 1 check-in; valedictory 4:15 PM), all-access pass + registration, Our sponsors
  (holo profile cards with logo, place, website and contact + Become a Sponsor paper-plane button), FAQ, footer with Neon Glyphs background and queries@ email.
- **About** (`/about.html`), **Crew** (`/committee.html`, 3D ID cards), **Contact us** (`/contact.html`, for
  participants), **Profile** (`/profile.html`, Google sign-in), **Privacy Policy** (`/privacy-policy/`).
- **Email:** every email link opens Gmail compose on computers and the mail app on phones (`src/lib/mail.ts`).
  Sponsors → sponsors@, participants → queries@. Addresses live in `src/content/sponsors.ts` and `src/content/contact.ts`.
- **Payments:** simulated for now (no gateway); see "Registrations" below. The old `backend/` Razorpay service is
  not needed for this site.
- **Preview a moment early:** add `?demo=start` or `?demo=end` to the home page URL to see the event start/end animation.

## What is in here

```
src/app/             pages (App Router). One root layout per page type:
  (home)/            /                    home page
  (site)/about       /about.html
  (site)/privacy-policy  /privacy-policy/
  (site)/profile     /profile.html        Google sign-in + player profile (React)
  (site)/contact     /contact.html        Contact us form (participants) → queries@
  (committee)/committee  /committee.html  3D hanging ID cards
  (legacy)/privacy   /privacy.html        old address, redirects to /privacy-policy/
  robots.ts, sitemap.ts                   /robots.txt and /sitemap.xml
src/components/      React components for every section (home/, committee/, profile/, shared/)
src/content/         ALL the text and data: events, schedule, FAQ, sponsors, committee, ticker, site facts
src/engine/          canvas/animation engines (loader, pixel hero, arcade game, Cosmo the cat,
                     3D lanyards…), carried over 1:1 so the motion is identical. React renders the
                     markup; these add the interaction once the page has loaded.
src/lib/             Supabase sign-in, registrations, SEO metadata, structured data
src/styles/          one stylesheet per page (same CSS as before, plus a few fixes at the end of home.css)
public/              logo, favicons, Open Graph image, web manifest, photos
supabase/            SQL to run once in Supabase
brand-assets/        logo files (symbol 512/1024, signature, Open Graph banner) for posters and listings
docs/                ready-to-paste text for event listing sites
previews/            screenshots of every page and feature
server.mjs           production server (no dependencies)
```

To change event details, prices, FAQ, sponsors or committee members, edit the files in `src/content/`.

## Run it on your computer

You need Node.js 20.9 or newer.

1. `npm install`
2. `npm run dev` and open http://localhost:5173 (live reload while you edit), **or**
   `npm run build` then `npm start` and open http://localhost:3000 (exactly what production serves).

Other commands: `npm run lint`, `npm run typecheck`, `npm run format`.

## Set up Supabase (once)

1. Supabase → SQL Editor → run `supabase/01_profiles.sql` (if not done already) and `supabase/02_registrations.sql`.
2. Authentication → URL Configuration: Site URL `https://astranova2k27.com`, and add
   `https://astranova2k27.com/profile.html` (and `http://localhost:5173/profile.html` for testing) to Redirect URLs.
3. If you use a different Supabase project, set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_KEY`
   (the **publishable** key) — see `.env.example`.

## Registrations (temporary payment mode)

There is no payment gateway yet. When a player registers and presses **PAY**, the payment is simulated:
the pass is issued, and the registration is saved to the Supabase table `registrations` with
`status = 'paid'` and `payment_mode = 'simulated'` (reference `SIM-…`). See them in
Supabase → Table Editor → registrations. To add a real gateway later, replace `simulatePayment()` in
`src/engine/home/registration.js` (or set `window.ASTRA_PAY`).

## Deploy (Railway, one service)

1. Put this folder in a GitHub repository (replace the old `frontend/` + `backend/` layout, or use a new repo).
2. Railway → your service → Settings → Source: that repository, root directory `/`.
   `railway.json` already tells Railway to run `npm run build` and then `npm start`.
3. Variables: none are required. Optionally set `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_KEY`.
4. Settings → Networking: keep the custom domain `astranova2k27.com` on this service (Cloudflare DNS stays as it is).
5. Deploy, then open https://astranova2k27.com and check /about.html, /committee.html, /contact.html, /profile.html.

Old URLs keep working: `/about.html`, `/committee.html`, `/profile.html`, `/privacy-policy/`;
`/about`, `/privacy.html` etc. answer with permanent (301) redirects.

## SEO: what is built in

- Title, description, canonical URL, Open Graph and Twitter cards on every page (logo image `public/img/og-image.jpg`).
- Favicons + app icons from the Astranova logo, web manifest.
- Structured data on the home page: WebSite, Organization (with logo), EducationEvent (dates, CIT address), FAQPage.
- `/sitemap.xml` and `/robots.txt` generated at build time; profile page is `noindex`.
- All event names, schedule and FAQ text are in the static HTML (not only drawn by JavaScript).

## SEO: what you need to do (only you can)

1. **Google Search Console**: add the property `astranova2k27.com` (Domain), verify with the TXT record in Cloudflare DNS,
   then Sitemaps → submit `https://astranova2k27.com/sitemap.xml`, and URL Inspection → `/` → Request indexing.
2. **Bing Webmaster Tools**: import from Search Console (also feeds DuckDuckGo/Yahoo).
3. **Cloudflare**: it currently serves its own managed robots.txt. Find the managed robots.txt setting
   (search "robots.txt" in the Cloudflare dashboard) and turn it off, so the site's own `/robots.txt`
   (with the sitemap line) is served. Check by opening https://astranova2k27.com/robots.txt.
4. **Links in**: link `https://astranova2k27.com` from the CIT website/department pages, Instagram and LinkedIn bios,
   event listing sites (Unstop, Knowafest, AllEvents) and WhatsApp/Telegram posters. Searches for
   "Astranova 2K27" rank this site first fastest when other sites link to it with that name.
5. Fill in the real social links and phone number in `src/components/home/Footer.tsx` (currently placeholders).
