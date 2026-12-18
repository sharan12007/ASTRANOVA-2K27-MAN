/**
 * Google Fonts used by the pixel design. Loaded by name (not next/font) because the
 * canvas engines draw text with these exact family names, e.g. '20px "Press Start 2P"'.
 */
export function Fonts() {
  return (
    <>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
      {/* eslint-disable-next-line @next/next/no-page-custom-font -- one shared font stylesheet for every page */}
      <link
        href="https://fonts.googleapis.com/css2?family=Press+Start+2P&family=VT323&family=Chakra+Petch:wght@400;500;600;700&display=swap"
        rel="stylesheet"
      />
    </>
  );
}
