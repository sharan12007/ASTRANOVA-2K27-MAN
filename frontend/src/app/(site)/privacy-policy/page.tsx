import { pageMetadata } from '@/lib/seo';
import { SimpleHeader } from '@/components/shared/SimpleHeader';
import { PageFx } from '@/components/shared/PageFx';
import { mailAnchor } from '@/lib/mail';
import { COORDINATORS, QUERIES_EMAIL, telHref } from '@/content/contact';
import { GA_ON } from '@/lib/analytics';
import '@/styles/privacy.css';

export const metadata = pageMetadata({
  title: 'Privacy Policy · Astranova 2K27',
  description:
    'How Astranova 2K27, the student technical symposium at Coimbatore Institute of Technology, collects, uses and protects the personal data of participants.',
  path: '/privacy-policy/',
});

export default function PrivacyPolicyPage() {
  return (
    <>
      <SimpleHeader current="privacy" />
      <PageFx selector="main .box, main .toc li, main h2, main h2 ~ p, main h2 ~ ul" />
      <main className="policy">
        <p className="kicker">{'// TERMS OF PLAY'}</p>
        <h1>
          Privacy <em>Policy</em>
        </h1>
        <p className="updated">LAST UPDATED: 19 DECEMBER 2026</p>

        <div className="box">
          <p>
            Astranova 2K27 is a two‑day student technical symposium organised by students of Coimbatore Institute of
            Technology (CIT), Coimbatore, on 8–9 January 2027. This policy explains what personal data we collect when
            you use this website and take part in the symposium, why we collect it, and the choices you have.
            <strong>We collect only what we need to run the event, and we never sell your data.</strong>
          </p>
        </div>

        <ul className="toc">
          <li>
            <a href="#collect">WHAT WE COLLECT</a>
          </li>
          <li>
            <a href="#use">HOW WE USE IT</a>
          </li>
          <li>
            <a href="#payments">PAYMENTS</a>
          </li>
          <li>
            <a href="#sharing">WHO SEES IT</a>
          </li>
          <li>
            <a href="#media">PHOTOS</a>
          </li>
          <li>
            <a href="#storage">COOKIES</a>
          </li>
          <li>
            <a href="#retention">RETENTION</a>
          </li>
          <li>
            <a href="#rights">YOUR RIGHTS</a>
          </li>
          <li>
            <a href="#contact">CONTACT</a>
          </li>
        </ul>

        <h2 id="collect">
          <b>01</b> What we collect
        </h2>
        <ul>
          <li>
            <strong>When you sign in with Google:</strong> your name, email address and profile picture. We never see
            your Google password and get no other access to your Google account.
          </li>
          <li>
            <strong>Your player profile:</strong> your full name, college name and phone number.
          </li>
          <li>
            <strong>When you register for an event:</strong> your name, email, phone number, college, college register
            number, the events you choose and the same details for the team members you enter.
          </li>
          <li>
            <strong>About your registration:</strong> your Team ID, the UPI transaction ID and payment screenshot you
            upload, the payment status, your team&apos;s entry pass (QR code) and whether you checked in at the venue.
          </li>
          <li>
            <strong>Competition records:</strong> your event submissions, scores, results and certificates.
          </li>
          <li>
            <strong>Arcade leaderboard (registered players only):</strong> if you play Astro Dodge while signed in with
            a registered account, your best score and your name are saved so you can compete with other registered
            players.
          </li>
        </ul>
        <p>
          We do not ask for, and you should not send us, sensitive information such as Aadhaar numbers, bank details or
          passwords.
        </p>

        <h2 id="use">
          <b>02</b> How we use it
        </h2>
        <ul>
          <li>To create your account, register you for events and issue your entry pass.</li>
          <li>To verify participants at the venue and keep the event safe.</li>
          <li>
            To contact you about the events you registered for, such as schedules, venue changes, results and
            certificates.
          </li>
          <li>To run competitions fairly, including judging, leaderboards and prize distribution.</li>
          <li>To issue participation and merit certificates in your name.</li>
        </ul>
        <p>
          We do not use your data for advertising, and we do not send you marketing messages from sponsors or anyone
          else.
        </p>

        <h2 id="payments">
          <b>03</b> Payments
        </h2>
        <p>
          Registration fees are paid by UPI directly to the organising team. You register through our Google Forms, where
          you give the UPI transaction ID and a screenshot of the payment so we can confirm it. We never ask for your card,
          UPI PIN or bank details. Questions about payments or refunds can be sent to the contact below.
        </p>

        <h2 id="sharing">
          <b>04</b> Who can see your data
        </h2>
        <ul>
          <li>
            <strong>The organising committee</strong> and faculty coordinators of Astranova 2K27, only as needed to run
            the events you registered for.
          </li>
          <li>
            <strong>Event judges</strong>, who may see your name, college and submissions for the events they judge.
          </li>
          <li>
            <strong>Service providers</strong> that run this website for us: Google (sign‑in and web fonts), Supabase
            (accounts database), Google Forms and Google Sheets (registrations and payment checks), FormSubmit (delivers Contact us messages to our inbox) and our web hosting providers. They process data only to provide
            their service.
          </li>
          <li>
            <strong>Other registered players</strong>, who see your name (first name and initial) and best score on the
            arcade leaderboard if you play while signed in.
          </li>
          <li>
            <strong>The public</strong>, only for winners&apos; names and colleges if we announce results on the website
            or our social media.
          </li>
        </ul>
        <p>
          We do not share your contact details with sponsors. We share data with authorities only if the law requires
          it.
        </p>

        <h2 id="media">
          <b>05</b> Photos and videos
        </h2>
        <p>
          The symposium will be photographed and filmed. Photos and videos may be used on the Astranova and CIT websites
          and social media to report on and promote the event. If you would prefer not to appear, tell the photographer
          or the registration desk on the day, or write to us afterwards and we will remove a published photo of you
          where we can.
        </p>

        <h2 id="storage">
          <b>06</b> Cookies and browser storage
        </h2>
        <p>
          {GA_ON
            ? 'We do not use advertising cookies. We use Google Analytics to count visits and see which pages and buttons are used, so we can improve the site; it sets its own cookies and Google processes this data under its privacy policy (policies.google.com/privacy). We do not send your name, email, phone number or team details to it, and you can block it with any ad or tracker blocker. The site also stores a few'
            : 'We do not use advertising or tracking cookies, and we do not run third‑party analytics. The site stores a few'}{' '}
          things in your own browser to work properly: your sign‑in session, your recent registrations so you can view
          your pass, and your best score in the arcade game (saved only on your device unless you are a registered player
          and signed in). You can clear these at any time from your browser settings.
        </p>

        <h2 id="retention">
          <b>07</b> How long we keep it
        </h2>
        <p>
          We keep registration data until the symposium is over, results and certificates are issued and accounts are
          settled, and then delete it, normally within six months of the event. Payment records may be kept longer where
          the law or the college&apos;s accounting rules require it.
        </p>

        <h2 id="security">
          <b>08</b> Keeping it safe
        </h2>
        <p>
          Your data is stored with access controls so that each participant can read and edit only their own profile,
          and only authorised organisers can see registration lists. The site is served over HTTPS. No system is
          perfectly secure, but if we learn of a breach that affects you, we will let you know.
        </p>

        <h2 id="rights">
          <b>09</b> Your rights
        </h2>
        <p>
          You can ask us at any time to show you the data we hold about you, correct it, or delete it. You can also
          withdraw your consent, but we may then be unable to keep you registered for events. We will reply within a
          reasonable time and handle your data in line with applicable Indian law, including the Digital Personal Data
          Protection Act, 2023.
        </p>
        <p>
          Astranova 2K27 is meant for college students. If you are under 18, please register only with the consent of a
          parent or guardian.
        </p>

        <h2 id="changes">
          <b>10</b> Changes to this policy
        </h2>
        <p>
          We may update this policy as the event plans change. The date at the top shows the latest version. If we make
          an important change, we will tell registered participants by email.
        </p>

        <h2 id="contact">
          <b>11</b> Contact
        </h2>
        <div className="box">
          <p>
            <strong>Astranova 2K27 Organising Committee</strong>
            <br />
            Coimbatore Institute of Technology, Coimbatore, Tamil Nadu
            <br />
            Email: <a {...mailAnchor(QUERIES_EMAIL, 'ASTRANOVA 2K27 privacy request')}>{QUERIES_EMAIL}</a>
            <br />
            Student coordinators:{' '}
            {COORDINATORS.map((c, i) => (
              <span key={c.phone}>
                {i > 0 && ', '}
                {c.name} (<a href={telHref(c.phone)}>{c.phone}</a>)
              </span>
            ))}
          </p>
        </div>
      </main>

      <footer>© 2027 ASTRANOVA · DREAM IT. CODE IT. LAUNCH IT.</footer>
    </>
  );
}
