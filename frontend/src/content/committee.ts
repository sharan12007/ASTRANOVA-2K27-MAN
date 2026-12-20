/**
 * Organizing committee: one hanging ID card per person.
 * `photo` takes an image path under /public (e.g. '/img/crew/president.jpg').
 * The front shows the role; the back (tap / click to flip) shows the student details (name, role, year, phone).
 * Year and phone are placeholders until the real details are filled in.
 */
export interface CrewMember {
  role: string;
  name: string;
  year: string;
  phone: string;
  photo: string;
}

export const COMMITTEE: CrewMember[] = [
  { role: 'PRESIDENT', name: 'MOHAMED SHAHEETH', year: 'III YEAR', phone: '+91 74189 93206', photo: '/img/president-shaheeth.jpg' },
  { role: 'VICE PRESIDENT', name: 'KAVIYA', year: 'III YEAR', phone: '+91 63851 43537', photo: '/img/crew-kaviya.jpg' },
  { role: 'TECH LEAD', name: 'SABARI', year: 'III YEAR', phone: '+91 90950 60359', photo: '/img/crew-sabari.jpg' },
  { role: 'TECH LEAD', name: 'AMUTHA', year: 'III YEAR', phone: '+91 93616 81281', photo: '/img/crew-amutha.jpg' },
  { role: 'NON-TECH LEAD', name: 'SANTHOSH A', year: 'III YEAR', phone: '+91 99444 99797', photo: '/img/crew-santhosh.jpg' },
  { role: 'NON-TECH LEAD', name: 'HEMA', year: 'III YEAR', phone: '+91 80121 35977', photo: '/img/crew-hema.jpg' },
  { role: 'WEB TEAM', name: 'LAKSHMI SURYA', year: 'III YEAR', phone: '+91 63699 13406', photo: '/img/crew-lakshmi-surya.jpg' },
  { role: 'WEB TEAM', name: 'SHARAN ESHWAR', year: 'III YEAR', phone: '+91 63816 07802', photo: '/img/crew-sharan.jpg' },
  { role: 'WEB TEAM', name: 'G P HARISH', year: 'III YEAR', phone: '+91 90924 13432', photo: '/img/crew-harish.jpg' },
  { role: 'DESIGN', name: 'PRATHAP', year: 'III YEAR', phone: '+91 90803 66689', photo: '/img/crew-prathap.jpg' },
  { role: 'DESIGN', name: 'DHARANEESH', year: 'III YEAR', phone: '+91 63831 22851', photo: '/img/crew-dharaneesh.jpg' },
  { role: 'DESIGN', name: 'DINESH', year: 'III YEAR', phone: '+91 93440 63139', photo: '/img/crew-dinesh.jpg' },
  { role: 'SOCIAL MEDIA', name: 'KAVIN', year: 'III YEAR', phone: '+91 63800 76200', photo: '/img/crew-kavin.jpg' },
  { role: 'SOCIAL MEDIA', name: 'NIRANJAN BALAJI', year: 'III YEAR', phone: '+91 98439 07675', photo: '/img/crew-niranjan.jpg' },
  { role: 'SOCIAL MEDIA', name: 'RAGU S', year: 'III YEAR', phone: '+91 72001 28138', photo: '/img/crew-ragu.jpg' },
  { role: 'TREASURER', name: 'PRASANNA ADITHYAA', year: 'III YEAR', phone: '+91 96008 34588', photo: '/img/crew-prasanna.jpg' },
  { role: 'TREASURER', name: 'PRAANESH', year: 'III YEAR', phone: '+91 90037 00333', photo: '/img/crew-praanesh.jpg' },
  { role: 'TREASURER', name: 'SWETHA', year: 'III YEAR', phone: '+91 73973 79773', photo: '/img/crew-swetha.jpg' },
];

/** Hierarchy: one tier per level; groups of the same role sit side by side. */
export const TREE: { title: string; groups: [label: string, role: string][] }[] = [
  { title: 'PRESIDENT', groups: [['PRESIDENT', 'PRESIDENT']] },
  { title: 'VICE PRESIDENT', groups: [['VICE PRESIDENT', 'VICE PRESIDENT']] },
  {
    title: 'LEADS',
    groups: [
      ['TECH LEADS', 'TECH LEAD'],
      ['NON-TECH LEADS', 'NON-TECH LEAD'],
    ],
  },
  {
    title: 'TEAMS',
    groups: [
      ['WEB TEAM', 'WEB TEAM'],
      ['DESIGN TEAM', 'DESIGN'],
      ['SOCIAL MEDIA TEAM', 'SOCIAL MEDIA'],
    ],
  },
  { title: 'TREASURERS', groups: [['TREASURERS', 'TREASURER']] },
];

/** TREE plus a tier for any role not listed in it, so new roles never disappear. */
export function crewTiers() {
  const known = new Set(TREE.flatMap((t) => t.groups.map((g) => g[1])));
  const extra = [...new Set(COMMITTEE.map((m) => m.role).filter((r) => !known.has(r)))];
  const tiers = [...TREE];
  if (extra.length) tiers.push({ title: 'CREW', groups: extra.map((r) => [r, r] as [string, string]) });
  return tiers
    .map((t) => ({
      title: t.title,
      groups: t.groups
        .map(([label, role]) => ({
          label,
          ids: COMMITTEE.map((m, i) => (m.role === role ? i : -1)).filter((i) => i >= 0),
        }))
        .filter((g) => g.ids.length),
      showLabels: t.groups.length > 1,
    }))
    .filter((t) => t.groups.length);
}
