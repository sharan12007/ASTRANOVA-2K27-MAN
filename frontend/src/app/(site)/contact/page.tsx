import { pageMetadata } from '@/lib/seo';
import { SimpleHeader } from '@/components/shared/SimpleHeader';
import { ContactForm } from '@/components/contact/ContactForm';
import { QUERIES_EMAIL } from '@/content/contact';
import { mailAnchor } from '@/lib/mail';
import '@/styles/contact.css';

export const metadata = pageMetadata({
  title: 'Contact Us · Astranova 2K27',
  description:
    'Questions about Astranova 2K27 events, registration or the schedule? Send the organising team a message.',
  path: '/contact.html',
});

export default function ContactPage() {
  return (
    <>
      <SimpleHeader current="contact" />
      <main className="contact">
        <div className="sky" aria-hidden="true">
          {Array.from({ length: 24 }, (_, i) => (
            <i key={i} />
          ))}
        </div>
        <p className="kicker">{'// SEND A SIGNAL'}</p>
        <h1>
          Contact <em>us</em>
        </h1>
        <p className="lead">
          Questions about events, registration, the schedule or rules? Send us a message and the team will reply to your
          email.
        </p>
        <div className="grid">
          <div className="box panel">
            <div className="panel-bar" aria-hidden="true">
              <i />
              <i />
              <i />
              <span>TRANSMITTER · ONLINE</span>
            </div>
            <ContactForm />
          </div>
          <aside className="side">
            <div className="box mini">
              <b>EMAIL US</b>
              <a {...mailAnchor(QUERIES_EMAIL, 'ASTRANOVA 2K27 query')}>{QUERIES_EMAIL}</a>
            </div>
            <div className="box mini">
              <b>FOR PARTICIPANTS</b>
              <p>This form is for participants. Sponsors, please use the Become a Sponsor button.</p>
              <a href="/#sponsors">BECOME A SPONSOR ▸</a>
            </div>
          </aside>
        </div>
      </main>
    </>
  );
}
