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

// Accepts what a scanner reads: "ASTRANOVA27:<code>" or just "<code>".
function codeFromScan(text) {
  const s = String(text || '').trim();
  return s.startsWith(PREFIX) ? s.slice(PREFIX.length) : s;
}

module.exports = { ticketQr, codeFromScan, PREFIX };
