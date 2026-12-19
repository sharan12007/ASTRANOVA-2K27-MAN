/**
 * Draws the front and back faces of each committee ID card (and the strap) onto canvases
 * that the lanyard uses as textures. The back shows name, role, year, roll no. and phone.
 */
const W = 1024, H = 1440, MINT = '#4ef0b4', MINT3 = '#0e5e46';
export const BG = '#081013';
const SILVER = '#e4e9eb', SILVER3 = '#5e6a6f', MUTED = '#8a989d';
export const PX = n => `${n}px "Press Start 2P", monospace`;
export const VT = n => `${n}px VT323, monospace`;
const ASTRO = [
  '....dddd....',
  '..dssssssd..',
  '.dsmmmmmmsd.',
  '.smbbbbbbms.',
  '.smbwbbbbms.',
  '.smbbbbbbms.',
  '.dsmmmmmmsd.',
  '..dssssssd..',
  '...dmssmd...',
  '.ddssmmssdd.',
  'dssssmmssssd',
  'dsssmsssmssd'
];
const AC = {s:SILVER, d:'#7d8a8f', m:MINT, b:'#04070a', w:'#c9ffe9'};

function fitText(g, text, font, max, start){
  let n = start; g.font = font(n);
  while (n > 10 && g.measureText(text).width > max){ n -= 2; g.font = font(n); }
  return n;
}
function base(g){
  g.fillStyle = BG; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(78,240,180,.045)';
  for (let x = 0; x < W; x += 32) g.fillRect(x, 0, 2, H);
  for (let y = 0; y < H; y += 32) g.fillRect(0, y, W, 2);
  g.fillStyle = '#0f1d21'; g.fillRect(0, 0, W, 170);       // band behind the strap slot
  g.fillStyle = MINT; g.fillRect(0, 170, W, 8);
  g.strokeStyle = MINT3; g.lineWidth = 10; g.strokeRect(28, 28, W - 56, H - 56);
  g.fillStyle = MINT; [[28, 28], [W - 52, 28], [28, H - 52], [W - 52, H - 52]].forEach(([x, y]) => g.fillRect(x, y, 24, 24));
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
}
export function front(m, i, photo){
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  base(g);
  g.fillStyle = SILVER; g.font = PX(58); g.fillText('ASTRANOVA', W / 2, 262);
  g.fillStyle = MINT; g.fillRect(W / 2 - 112, 290, 224, 70);
  g.fillStyle = BG; g.font = PX(40); g.fillText('2K27', W / 2, 345);
  g.fillStyle = MINT; g.font = PX(22); g.fillText('ORGANIZING COMMITTEE', W / 2, 420);
  // photo box
  const bx = 287, by = 460, bs = 450;
  g.fillStyle = '#0f1d21'; g.fillRect(bx, by, bs, bs);
  if (photo){
    const s = Math.max(bs / photo.width, bs / photo.height), pw = photo.width * s, ph = photo.height * s;
    g.save(); g.beginPath(); g.rect(bx, by, bs, bs); g.clip();
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.filter = 'contrast(1.08) saturate(1.15) brightness(1.04)'; // true-to-life colour on the card
    g.drawImage(photo, bx + (bs - pw) / 2, by + (bs - ph) / 2, pw, ph); g.restore();
  } else {
    const p = 30, ox = bx + (bs - 12 * p) / 2, oy = by + (bs - 12 * p) / 2 + 20;
    ASTRO.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.'){ g.fillStyle = AC[ch]; g.fillRect(ox + x * p, oy + y * p, p, p); } }));
  }
  g.strokeStyle = MINT; g.lineWidth = 8; g.strokeRect(bx, by, bs, bs);
  // name + role
  g.fillStyle = SILVER; fitText(g, m.name, PX, 860, 46); g.fillText(m.name, W / 2, 1010);
  g.fillStyle = MINT; g.fillRect(90, 1045, W - 180, 92);
  g.fillStyle = BG; fitText(g, m.role, PX, W - 240, 40); g.fillText(m.role, W / 2, 1111);
  g.fillStyle = MUTED; g.font = VT(54); g.fillText(`ID · AN27-${String(i + 1).padStart(3, '0')}`, W / 2, 1210);
  // barcode
  let x = 210, seed = (i + 1) * 9301;
  const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  g.fillStyle = MINT;
  while (x < W - 210){ const w = 4 + Math.floor(rnd() * 3) * 5; g.fillRect(x, 1240, w, 80); x += w + 6 + Math.floor(rnd() * 3) * 5; }
  g.fillStyle = SILVER3; g.font = PX(18); g.fillText('TAP TO FLIP  ↻', W / 2, 1372);
  return c;
}
export function back(m){
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  base(g);
  g.fillStyle = MINT; g.font = PX(38); g.fillText('STUDENT DETAILS', W / 2, 262);
  g.fillStyle = SILVER3; g.font = PX(18); g.fillText('ASTRANOVA 2K27 · CREW PASS', W / 2, 310);
  const rows = [['NAME', m.name], ['ROLE', m.role], ['YEAR', m.year], ['ROLL NO.', m.roll], ['PHONE', m.phone]];
  g.textAlign = 'left';
  rows.forEach(([k, v], n) => {
    const y = 420 + n * 170;
    g.fillStyle = MINT; g.font = PX(24); g.fillText('■ ' + k, 110, y);
    g.fillStyle = SILVER; fitText(g, v, VT, W - 220, 80); g.fillText(v, 110, y + 76);
    g.fillStyle = MINT3; for (let d = 110; d < W - 110; d += 24) g.fillRect(d, y + 106, 14, 4);
  });
  g.textAlign = 'center';
  g.fillStyle = MINT; g.fillRect(90, 1290, W - 180, 6);
  g.fillStyle = SILVER3; g.font = PX(16); g.fillText('IF FOUND, RETURN TO THE ASTRANOVA DESK', W / 2, 1352);
  return c;
}
export function strap(){
  const c = document.createElement('canvas'); c.width = 1400; c.height = 96; const g = c.getContext('2d');
  g.fillStyle = '#04070a'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = MINT3; g.fillRect(0, 6, c.width, 4); g.fillRect(0, c.height - 10, c.width, 4);
  g.fillStyle = MINT; g.font = PX(30); g.textBaseline = 'middle';
  g.fillText('ASTRANOVA 2K27  ✦  CREW  ✦  ', 20, c.height / 2 + 2);
  return c;
}
export const loadPhoto = url => !url ? Promise.resolve(null) : new Promise(r => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => r(im); im.onerror = () => r(null); im.src = url; });
