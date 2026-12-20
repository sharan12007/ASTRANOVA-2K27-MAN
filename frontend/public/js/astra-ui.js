/* Small helpers shared by the passes, team, scanner, results and admin pages. */
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const IST = { timeZone: 'Asia/Kolkata' };
  const time = ts => ts ? new Date(ts).toLocaleTimeString('en-IN', { ...IST, hour: 'numeric', minute: '2-digit' }) : '';
  const dateTime = ts => ts ? new Date(ts).toLocaleString('en-IN', { ...IST, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
  const day = ts => ts ? new Date(ts).toLocaleDateString('en-IN', { ...IST, day: 'numeric', month: 'short' }) : '';
  const rupees = a => { const n = Number(a); return '₹' + n.toLocaleString('en-IN', Number.isInteger(n) ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  function msg(el, text, kind) { el.textContent = text || ''; el.className = 'msg ' + (kind || ''); el.hidden = !text; }
  const upper = s => String(s || 'Something went wrong').toUpperCase();
  window.AstraUI = { esc, time, dateTime, day, rupees, msg, upper };
})();
