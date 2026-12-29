/** The five worlds of a lap. Every colour of the page and of the 3D track comes from here. */
export interface WorldLook {
  name: string;
  /** the word that explodes across the screen when this checkpoint is cleared */
  shout: string;
  /** sky top, sky at the horizon, sun, ray colour */
  sky: [string, string, string, string];
  /** two ground bands, road, kerb */
  ground: [string, string, string, string];
  /** glyphs along the track: [sign, colours] ordered from near and small to far and tall */
  flora: [string, string[]][];
  /** page: panel, text on panel, accent, text on accent, second accent */
  ui: [string, string, string, string, string];
}

export const WORLDS: WorldLook[] = [
  {
    name: 'Semicolon Sunrise',
    shout: 'SEMICOLOSSALICIOUS',
    sky: ['#ff4d6d', '#ffc247', '#fff3c4', '#ff8a3c'],
    ground: ['#c2255c', '#a61e4d', '#4a1035', '#ffe066'],
    flora: [[';', ['#fff3c4', '#ffd43b', '#ff922b']], [':', ['#ffa8c5', '#ff6b9a']], [';', ['#ff6b35', '#ffe066']]],
    ui: ['#3b0a2a', '#fff4dc', '#ffcb3d', '#3b0a2a', '#ff5d7d'],
  },
  {
    name: 'The Curly Reef',
    shout: 'BRACETACULARIFIC',
    sky: ['#0b4f8a', '#2fd6c4', '#e6fff6', '#1fa6b8'],
    ground: ['#0f8b8d', '#0b7a80', '#06364d', '#ff7f6b'],
    flora: [['{', ['#ff7f6b', '#ff5fa2', '#ffc14d']], ['}', ['#ff9f7a', '#d65db1', '#ffe27a']], ['{', ['#ffe27a', '#ff5fa2']]],
    ui: ['#052a40', '#e6fff9', '#ff8f7a', '#2c0a10', '#4ff0d2'],
  },
  {
    name: 'Hashtag Heights',
    shout: 'HASHTRAVAGANZALICIOUS',
    sky: ['#1a0b52', '#7b2ff7', '#ffe45c', '#2c1280'],
    ground: ['#25107a', '#1d0c63', '#0d0633', '#36e0ff'],
    flora: [['#', ['#36e0ff', '#ff4fd8']], ['+', ['#ffe45c', '#ff9d2e']], ['#', ['#5a4bff', '#8f5bff', '#36e0ff']]],
    ui: ['#140744', '#f3efff', '#ffe45c', '#1b0a4d', '#36e0ff'],
  },
  {
    name: 'Asterisk Orchard',
    shout: 'ASTERISTUPENDIFEROUS',
    sky: ['#21b573', '#eaff8f', '#ffffff', '#6fdc8c'],
    ground: ['#2f9e44', '#278a3a', '#1c4532', '#ff66c4'],
    flora: [['*', ['#ff66c4', '#ffffff', '#ff4d4d']], ['&', ['#0f7a3d', '#ffb300']], ['*', ['#ffd60a', '#ff66c4', '#b14dff']]],
    ui: ['#0c3322', '#f6ffe3', '#ff7fd0', '#3a0528', '#d6ff57'],
  },
  {
    name: 'Infinite Loop Carnival',
    shout: 'INFINILOOPTASTICALIDOCIOUS',
    sky: ['#d00036', '#ff8a00', '#fff1a8', '#a8002f'],
    ground: ['#fff1c9', '#f03e3e', '#5c0018', '#ffffff'],
    flora: [['@', ['#ffd60a', '#ffffff', '#19c5ff']], ['%', ['#ffffff', '#ffd60a']], ['@', ['#7a00d6', '#19c5ff', '#ffd60a']]],
    ui: ['#4a0014', '#fff6dc', '#ffd60a', '#4a0014', '#35d0ff'],
  },
];

/** checkpoints of a scored lap (the server decides; this places the gates) */
export const CHECKPOINTS = 30;
/** the world after so many cleared checkpoints of `n`: the lap runs through all five */
export const worldOf = (cleared: number, n = CHECKPOINTS) => Math.max(0, Math.min(WORLDS.length - 1, Math.floor((cleared * WORLDS.length) / n)));

/**
 * The paint of a car, the same on the track, the map, the scores and race control. Twelve colours that differ in
 * hue or brightness, five patterns: no two of the first 60 cars look alike, and neighbours never share a colour.
 */
const PAINT = ['#e8202e', '#1f6bff', '#ffd000', '#f4f4f4', '#0c8a45', '#00b8c4', '#ff5fb8', '#17181f', '#7a2df0', '#8ce000', '#7a1230', '#ff7a00'];
const SECOND = [ // what goes well on each of them, one for each pattern
  '#ffffff', '#ffd000', '#17181f', '#ffd000', '#1f3fae',
  '#ffffff', '#ff7a00', '#ffd000', '#0b1e5c', '#8ce000',
  '#17181f', '#e8202e', '#1f6bff', '#7a2df0', '#0c8a45',
  '#e8202e', '#1f6bff', '#17181f', '#ff5fb8', '#0c8a45',
  '#ffffff', '#ffd000', '#17181f', '#ff7a00', '#ff5fb8',
  '#ffffff', '#ff5fb8', '#17181f', '#ffd000', '#e8202e',
  '#ffffff', '#17181f', '#7a2df0', '#1f6bff', '#ffd000',
  '#ff7a00', '#e8202e', '#ffffff', '#00b8c4', '#ff5fb8',
  '#ffffff', '#8ce000', '#ffd000', '#ff7a00', '#00b8c4',
  '#17181f', '#7a2df0', '#ffffff', '#e8202e', '#1f6bff',
  '#ffd000', '#ffffff', '#ff5fb8', '#8ce000', '#00b8c4',
  '#17181f', '#ffffff', '#1f6bff', '#7a2df0', '#ffd000',
];
export interface Livery { a: string; b: string; /** 0 stripes, 1 cut in two at a slant, 2 checks, 3 hoops, 4 two-tone */ pattern: number }
export function livery(no: number): Livery {
  const i = Math.max(0, no - 1) % 60, c = i % 12, pattern = (c + Math.floor(i / 12)) % 5;
  return { a: PAINT[c], b: SECOND[c * 5 + pattern], pattern };
}
/** The same pattern as a CSS background, for the number badges. */
export function liveryCss(no: number): string {
  const { a, b, pattern } = livery(no);
  return [
    `linear-gradient(90deg,${a} 18%,${b} 18% 36%,${a} 36% 64%,${b} 64% 82%,${a} 82%)`,
    `linear-gradient(115deg,${a} 50%,${b} 50%)`,
    `repeating-conic-gradient(${a} 0 25%,${b} 0 50%) 0 0/12px 12px`,
    `repeating-linear-gradient(0deg,${a} 0 6px,${b} 6px 11px)`,
    `linear-gradient(0deg,${b} 42%,${a} 42%)`,
  ][pattern];
}
