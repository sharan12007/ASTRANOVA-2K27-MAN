import type { Metadata } from 'next';

/**
 * /privacy.html — the old address of the privacy policy. The Node server answers it with a 301;
 * this page is the fallback for static hosts (meta refresh + canonical, kept out of the index).
 */
export const metadata: Metadata = {
  title: 'Privacy Policy · Astranova 2K27',
  robots: { index: false, follow: true },
  alternates: { canonical: 'https://astranova2k27.com/privacy-policy/' },
};

export default function LegacyPrivacyRedirect() {
  return (
    <>
      <meta httpEquiv="refresh" content="0; url=/privacy-policy/" />
      <p>
        The privacy policy has moved to <a href="/privacy-policy/">/privacy-policy</a>.
      </p>
    </>
  );
}
