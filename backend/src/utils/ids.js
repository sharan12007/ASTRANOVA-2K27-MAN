/* Random ids. The 32-letter alphabet has no 0/O/1/I so people can read them aloud. */
const crypto = require('crypto');

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomCode(length) {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (const b of bytes) out += ALPHABET[b % 32]; // 256 is a multiple of 32, so every letter is equally likely
  return out;
}

module.exports = {
  newOrderId: () => 'AN27-' + randomCode(10),        // 15 chars
  newTeamId: () => 'AN27TM-' + randomCode(8),       // printed on the team page
  newEntryId: () => 'AN27E-' + randomCode(10),
  newRegistrationId: () => 'AN27R-' + randomCode(10), // one Google Form response
  newPaymentId: () => 'AN27P-' + randomCode(8),    // one UPI payment made on the site (also the UPI note)
  newInviteCode: () => crypto.randomBytes(12).toString('base64url'),  // 16-char secret in a team's invite link
  newQrCode: () => crypto.randomBytes(18).toString('base64url'),  // 24-char secret inside the team QR
  ORDER_ID_RE: /^AN27-[A-Z2-9]{10}$/,
  TEAM_ID_RE: /^AN27TM-[A-Z2-9]{8}$/,
  ENTRY_ID_RE: /^AN27E-[A-Z2-9]{10}$/,
  PAYMENT_ID_RE: /^AN27P-[A-Z2-9]{8}$/,
  REG_ID_RE: /^AN27R-[A-Z2-9]{10}$/,
  QR_CODE_RE: /^[A-Za-z0-9_-]{24}$/
};
