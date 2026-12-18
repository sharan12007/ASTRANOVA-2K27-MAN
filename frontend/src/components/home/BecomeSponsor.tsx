'use client';

import { useRef } from 'react';
import FoldSend from '@/components/reactbits/FoldSend';
import { SPONSOR_EMAIL, sponsorMail } from '@/content/sponsors';
import { mailAnchor } from '@/lib/mail';

/**
 * "Become a Sponsor": the React Bits FoldSend button. Press it and the paper plane folds, takes off
 * and a check mark appears; then the ready-made enquiry email opens through a real link (Gmail
 * compose on computers, the mail app on phones). The address under the button is the same link,
 * so the email can always be opened even where a browser blocks the automatic tab.
 */
export function BecomeSponsor() {
  const link = useRef<HTMLAnchorElement>(null);
  const mail = sponsorMail('YOUR LOGO HERE');
  const anchor = mailAnchor(SPONSOR_EMAIL, mail.subject, mail.body);
  return (
    <div className="spon-cta">
      <FoldSend
        className="spon-fold"
        onSend={undefined}
        onSuccess={() => link.current?.click()}
        onError={undefined}
        label="Become a Sponsor"
        pendingLabel="Preparing your email"
        successLabel="Opening Gmail"
        retryLabel="Try again"
        background="#242426"
        color="#fafafa"
        successColor="#8cd8b6"
        errorColor="#f29b91"
        width={230}
        height={54}
        radius={15}
        foldDuration={480}
        flightDuration={570}
        resetDelay={2600}
        disabled={false}
      />
      <span className="spon-cta-note">
        Email us at{' '}
        <a ref={link} {...anchor}>
          {SPONSOR_EMAIL}
        </a>
      </span>
    </div>
  );
}
