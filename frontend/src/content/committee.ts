/**
 * Organizing committee: one hanging ID card per person.
 * `photo` takes an image path under /public (e.g. '/img/crew/president.jpg').
 * The front shows the role; the back (tap / click to flip) shows the student details.
 */
export interface CrewMember {
  role: string;
  name: string;
  dept: string;
  year: string;
  roll: string;
  email: string;
  phone: string;
  photo: string;
}

export const COMMITTEE: CrewMember[] = [
  {
    role: 'PRESIDENT',
    name: 'PRASANNA ADITHYAA R',
    dept: 'DEPARTMENT',
    year: 'IV YEAR',
    roll: 'ROLL NO.',
    email: 'name@college.edu',
    phone: '+91 00000 00000',
    photo: '/img/president-prasanna.jpg',
  },
  {
    role: 'VICE PRESIDENT',
    name: 'FULL NAME',
    dept: 'DEPARTMENT',
    year: 'IV YEAR',
    roll: 'ROLL NO.',
    email: 'name@college.edu',
    phone: '+91 00000 00000',
    photo: '',
  },
  {
    role: 'TECH LEAD',
    name: 'FULL NAME',
    dept: 'DEPARTMENT',
    year: 'III YEAR',
    roll: 'ROLL NO.',
    email: 'name@college.edu',
    phone: '+91 00000 00000',
    photo: '',
  },
  {
    role: 'TECH LEAD',
    name: 'FULL NAME',
    dept: 'DEPARTMENT',
    year: 'III YEAR',
    roll: 'ROLL NO.',
    email: 'name@college.edu',
    phone: '+91 00000 00000',
    photo: '',
  },
  {
    role: 'NON-TECH LEAD',
    name: 'FULL NAME',
    dept: 'DEPARTMENT',
    year: 'III YEAR',
    roll: 'ROLL NO.',
    email: 'name@college.edu',
    phone: '+91 00000 00000',
    photo: '',
  },
  {
    role: 'NON-TECH LEAD',
    name: 'FULL NAME',
    dept: 'DEPARTMENT',
    year: 'III YEAR',
    roll: 'ROLL NO.',
    email: 'name@college.edu',
    phone: '+91 00000 00000',
    photo: '',
  },
  {
    role: 'WEB TEAM',
    name: 'FULL NAME',
    dept: 'DEPARTMENT',
    year: 'III YEAR',
    roll: 'ROLL NO.',
    email: 'name@college.edu',
    phone: '+91 00000 00000',
    photo: '',
  },
  {
    role: 'WEB TEAM',
    name: 'FULL NAME',
    dept: 'DEPARTMENT',
    year: 'II YEAR',
    roll: 'ROLL NO.',
    email: 'name@college.edu',
    phone: '+91 00000 00000',
    photo: '',
  },
  {
    role: 'DESIGN',
    name: 'FULL NAME',
    dept: 'DEPARTMENT',
    year: 'III YEAR',
    roll: 'ROLL NO.',
    email: 'name@college.edu',
    phone: '+91 00000 00000',
    photo: '',
  },
  {
    role: 'DESIGN',
    name: 'FULL NAME',
    dept: 'DEPARTMENT',
    year: 'II YEAR',
    roll: 'ROLL NO.',
    email: 'name@college.edu',
    phone: '+91 00000 00000',
    photo: '',
  },
  {
    role: 'TREASURER',
    name: 'FULL NAME',
    dept: 'DEPARTMENT',
    year: 'III YEAR',
    roll: 'ROLL NO.',
    email: 'name@college.edu',
    phone: '+91 00000 00000',
    photo: '',
  },
  {
    role: 'TREASURER',
    name: 'FULL NAME',
    dept: 'DEPARTMENT',
    year: 'III YEAR',
    roll: 'ROLL NO.',
    email: 'name@college.edu',
    phone: '+91 00000 00000',
    photo: '',
  },
  {
    role: 'TREASURER',
    name: 'FULL NAME',
    dept: 'DEPARTMENT',
    year: 'II YEAR',
    roll: 'ROLL NO.',
    email: 'name@college.edu',
    phone: '+91 00000 00000',
    photo: '',
  },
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
      ['DESIGN', 'DESIGN'],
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
