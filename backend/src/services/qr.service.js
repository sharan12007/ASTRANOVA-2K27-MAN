/* QR codes for tickets. The QR holds only "ASTRANOVA27:<code>"; the scanner
   looks the code up in the database, so nothing private is inside the picture. */
const { HttpError } = require('../utils/errors');

const PREFIX = 'ASTRANOVA27:';
let QRCode = null;

async function ticketQr(code) {
  if (!QRCode) {
    try {
      QRCode = require('qrcode');
    } catch (err) {
      console.error('[qr] "qrcode" package failed to load. Run "npm install" in the backend folder:', err.message);
      throw new HttpError(500, 'ticket QR is not available right now');
    }
  }
  return QRCode.toDataURL(PREFIX + code, { errorCorrectionLevel: 'M', margin: 2, width: 360 });
}

// The one team QR: the first line is "ASTRANOVA27:<code>" (what the scanner looks up), then the
// team's details as text lines, so any phone camera shows them too.
async function teamTicketQr(code, lines) {
  await ticketQr(code); // loads the library (or throws the helpful error)
  const text = [PREFIX + code].concat((lines || []).map(l => String(l).replace(/\s+/g, ' ').trim().slice(0, 300))).join('\n');
  return QRCode.toDataURL(text, { errorCorrectionLevel: 'M', margin: 2, width: 420 });
}

// A QR of a web link (the team's invite link), for a friend's phone camera.
async function linkQr(url) {
  await ticketQr('x'); // loads the library (or throws the helpful error)
  return QRCode.toDataURL(String(url), { errorCorrectionLevel: 'M', margin: 2, width: 320 });
}

// Accepts what a scanner reads: "ASTRANOVA27:<code>" (with or without detail lines after it) or just "<code>".
function codeFromScan(text) {
  const s = String(text || '').trim();
  const m = /ASTRANOVA27:([A-Za-z0-9_-]{24})/.exec(s);
  if (m) return m[1];
  return s.startsWith(PREFIX) ? s.slice(PREFIX.length) : s;
}

module.exports = { ticketQr, teamTicketQr, linkQr, codeFromScan, PREFIX };
