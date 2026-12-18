/** 8x8 pixel icons used on event cards. `s` = silver, `m` = mint, `.` = empty. */
export type IconName = keyof typeof ICONS;

export const ICONS = {
  code:['........','.m....m.','m..s...m','m..s...m','m...s..m','m...s..m','.m....m.','........'],
  chip:['.s.s.s..','ssssssss','.smmmms.','ssm..mss','.sm..ms.','ssmmmmss','ssssssss','.s.s.s..'],
  bot: ['...m....','..sss...','.s.m.ms.','.ssssss.','..s..s..','.ssssss.','.s....s.','ss....ss'],
  doc: ['.sssss..','.s...ss.','.s.mm.s.','.s....s.','.s.mmms.','.s....s.','.s.mm.s.','.ssssss.'],
  bolt:['....mm..','...mm...','..mm....','.mmmmmm.','....mm..','...mm...','..mm....','.m......'],
  q:   ['..ssss..','.s....s.','......s.','....ms..','...m....','...m....','........','...m....'],
  pad: ['........','.ssssss.','s.m..s.s','smmm..ss','s.m.s.ss','ssssssss','.s....s.','........'],
  star:['...m....','...m....','..mmm...','mmmmmmm.','..mmm...','...m....','...m....','........'],
  map: ['ssssssss','s.m....s','s..m...s','s...mm.s','s.....ms','s.mm...s','s...mm.s','ssssssss'],
  pen: ['......ss','.....sms','....sms.','...sms..','..sms...','.sms....','mm......','m.......'],
  brain:['..ssss..','.s.m..s.','s.mmm..s','s..m.m.s','s.m.mm.s','.s..m.s.','..s..s..','...ss...'],
  cloud:['........','...sss..','..s...s.','.ss...ss','s......s','s..mm..s','.ssssss.','........'],
  web: ['ssssssss','s.m.m..s','ssssssss','s......s','s.mm...s','s....m.s','s.mmm..s','ssssssss'],
  mask:['........','.ssssss.','ssssssss','smmssmms','ssssssss','.ssssss.','..s..s..','........'],
  car: ['........','..sss...','.s.m.s..','sssssssm','ssssssss','.mm..mm.','.mm..mm.','........'],
  bomb:['.....m.m','....s.m.','..ssss..','.ssssss.','ssmsssss','ssssssss','.ssssss.','..ssss..'],
  flag:['.s......','.smmmm..','.smmmmm.','.smmmm..','.s......','.s......','.s......','sss.....'],
  book:['.sss.sss','s.m.s.ms','s.m.s..s','s.m.s.ms','s...s..s','s.mms.ms','.sss.sss','........'],
  eye: ['........','..ssss..','.s....s.','s..mm..s','s..mm..s','.s....s.','..ssss..','........'],
  cups:['........','...mm...','...mm...','..s..s..','..s..s..','.ss..ss.','.ss..ss.','........'],
  smile:['..ssss..','.s....s.','s.m..m.s','s......s','s.m..m.s','s..mm..s','.s....s.','..ssss..'],
  lock:['..ssss..','.s....s.','.s....s.','ssssssss','sssmmsss','sssmmsss','ssssssss','........'],
  board:['ssssssss','m......m','s.s..s.s','s..mm..s','s..mm..s','s.s..s.s','m......m','ssssssss'],
  ball:['..ssss..','.s.mm.s.','s.mmmm.s','sm.mm.ms','s......s','sm....ms','.s.mm.s.','..ssss..']
} satisfies Record<string, string[]>;

export interface PixelRect { x: number; y: number; fill: string }

/** The filled cells of an icon, for rendering as <rect>s. */
export function iconRects(name: IconName): PixelRect[] {
  const rects: PixelRect[] = [];
  ICONS[name].forEach((row, y) =>
    [...row].forEach((c, x) => {
      if (c !== '.') rects.push({ x, y, fill: c === 'm' ? '#4ef0b4' : '#dfe5e8' });
    }),
  );
  return rects;
}

/** Same icon as an SVG string (used by the event briefing dialog, which is built at runtime). */
export function iconSVG(name: IconName): string {
  const r = iconRects(name)
    .map((p) => `<rect x="${p.x}" y="${p.y}" width="1.02" height="1.02" fill="${p.fill}"/>`)
    .join('');
  return `<svg class="icon" viewBox="0 0 8 8" shape-rendering="crispEdges" aria-hidden="true">${r}</svg>`;
}
