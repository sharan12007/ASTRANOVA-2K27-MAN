/** 14x14 pixel icons used on event cards. `s` = silver, `m` = mint, `.` = empty. */
export type IconName = keyof typeof ICONS;

export const ICONS = {
  code:['..............','..........s...','....m.....s...','...mm....s..m.','..mm.....s..mm','.mm.....s....m','mm......s....m','.mm....s....mm','..mm...s...mm.','...mm.s...mm..','....m.s...m...','......s.......','.....s........','..............'],
  bolt:['.........mmm..','........mmm...','.......mmm....','......mmm.....','.....mmm......','....mmmmmmmm..','...mmmmmmmm...','........mmm...','.......mmm....','......mmm.....','.....mmm......','....mm........','...m..........','..............'],
  doc:['..............','..sssssss.....','..ss....ss....','..ss....s.s...','..ss....ssss..','..ss......ss..','..ss.mmmmmss..','..ss......ss..','..ss.mmmmmss..','..ss......ss..','..ss.mmm..ss..','..ss......ss..','..ssssssssss..','..............'],
  web:['..............','ssssssssssssss','ssmsmsmsssssss','ssssssssssssss','s............s','s.mmmmm.ssss.s','s.mmmmm......s','s.mmmmm.ssss.s','s.mmmmm......s','s.mmmmm.sss..s','s............s','s............s','ssssssssssssss','..............'],
  mask:['..............','.....ssss.....','...ssssssss...','..ssssssssss..','..ssssssssss..','.ssssssssssss.','.s.mmm..mmm.s.','.s.mmm..mmm.s.','.ssssssssssss.','..ssssssssss..','..sss....sss..','...ssssssss...','.....ssss.....','..............'],
  car:['..............','..............','..............','...s.ssss.....','...smmsmms....','..sssssssss...','.ssssssssssss.','smssssssssssms','ssssssssssssss','sssmmsssssmmss','..mmmm...mmmm.','..mmmm...mmmm.','...mm.....mm..','..............'],
  bomb:['............m.','..........mm.m','........sm..m.','........ss....','....sssss.....','...sssssss....','..ssmssssss...','..smsssssss...','..sssssssss...','..sssssssss...','..sssssssss...','...sssssss....','....sssss.....','..............'],
  flag:['..............','..s...........','..smmmmmmm....','..smmmmmmm....','..smmmmmm.m...','..smmmmmmm....','..smmmmmmm....','..smmmmmmmm...','..s...........','..s...........','..s...........','..s...........','.ssss.........','..............'],
  book:['..............','..............','.ssssssssssss.','.s....ss....s.','.s.mmmssmmm.s.','.s....ss....s.','.s.mmmssmmm.s.','.s....ss....s.','.s.mmmssmmm.s.','.s....ss....s.','.s....ss....s.','.ssssssssssss.','..............','..............'],
  smile:['..............','....ssssss....','...ss....ss...','..s........s..','.sssmm..smmss.','.s.mmm..mmm.s.','.s.mmm..mmm.s.','.s..........s.','.s..........s.','.ss.s....s.ss.','..s..ssss..s..','...ss....ss...','....ssssss....','..............'],
  board:['ssssssssssssss','ssssssssssssss','ssm........mss','ss..........ss','ss...mmmm...ss','ss..mm..mm..ss','ss..m.ss.m..ss','ss..m.ss.m..ss','ss..mm..mm..ss','ss...mmmm...ss','ss..........ss','ssm........mss','ssssssssssssss','ssssssssssssss'],
  cups:['..............','..............','.....msm......','.....sss......','.....sss......','..............','...msm.msm....','...sss.sss....','...sss.sss....','..............','.msm.msm.msm..','.sss.sss.sss..','.sss.sss.sss..','..............'],
  ball:['..............','..............','............s.','...........s..','.........ss...','........ss....','.......ss.....','......ss......','.....ss..mmm..','....ss..mmmmm.','...ss...mmmmm.','.sss....mmmmm.','.ss......mmm..','..............'],
  lock:['..............','....ssssss....','...s......s...','...s......s...','...s......s...','..ssssssssss..','..ssssssssss..','..sssssmmsss..','..sssssmmsss..','..ssssssmsss..','..ssssssmsss..','..ssssssssss..','..ssssssssss..','..............'],
  q:['..............','....ssssss....','..ssssssssss..','..ss......ss..','..ss......ss..','..........ss..','.........s....','.......ss.....','......ss......','......ss......','..............','......mm......','......mm......','..............'],
  eye:['..............','..............','..............','....ssssss....','..ss......ss..','.s....mm....s.','s....mmmm....s','s....mmmm....s','.s....mm....s.','..ss......ss..','....ssssss....','..............','..............','..............'],
  crown:['..............','......ss......','......ss......','.s....mm....s.','.m...mmmm...m.','.mm..mmmm..mm.','.mmmmmmmmmmmm.','.mmmmmmmmmmmm.','.mmsmmmsmmmsm.','.mmmmmmmmmmmm.','..............','.ssssssssssss.','.ssssssssssss.','..............'],
  bulb:['..............','.....ssss.....','...ss....ss...','...s.m.mm.s...','..s.mmmmmm.s..','..s.mmmmmm.s..','..s.mmmmmm.s..','..s.mmmmmm.s..','...s.mmmm.s...','...ss....ss...','.....ssss.....','.....ssss.....','......ss......','..............'],
  coin:['..............','....gggggg....','..gghhhhhhgg..','..ghggggggdg..','.ghggddddggdg.','.ghgggddgggdg.','.ghgggddgggdg.','.ghgggddgggdg.','.ghgggddgggdg.','.ghggddddggdg.','..ghggggggdg..','..ggddddddgg..','....gggggg....','..............'],
  team:['..............','...ss.........','..ssss....mm..','..ssss...mmmm.','...ss....mmmm.','..........mm..','.ssssss.......','ssssssss.mmmm.','ssssssss.mmmmm','ssssssss.mmmmm','ssssssss.mmmmm','ss.ss.ss.mm.mm','..............','..............']
} satisfies Record<string, string[]>;

/** Every icon is a square grid of this many cells. */
export const ICON_SIZE = 14;

export interface PixelRect { x: number; y: number; fill: string }

/** m = mint, s = silver; g, h, d = gold, its highlight and its shade (the coin). */
const FILL: Record<string, string> = { m: '#4ef0b4', s: '#dfe5e8', g: '#ffd27a', h: '#fff3d6', d: '#a37b2c' };

/** The filled cells of an icon, for rendering as <rect>s. */
export function iconRects(name: IconName): PixelRect[] {
  const rects: PixelRect[] = [];
  ICONS[name].forEach((row, y) =>
    [...row].forEach((c, x) => {
      if (c !== '.') rects.push({ x, y, fill: FILL[c] || '#dfe5e8' });
    }),
  );
  return rects;
}

/** Same icon as an SVG string (used by the event briefing dialog, which is built at runtime). */
export function iconSVG(name: IconName): string {
  const r = iconRects(name)
    .map((p) => `<rect x="${p.x}" y="${p.y}" width="1.02" height="1.02" fill="${p.fill}"/>`)
    .join('');
  return `<svg class="icon" viewBox="0 0 ${ICON_SIZE} ${ICON_SIZE}" shape-rendering="crispEdges" aria-hidden="true">${r}</svg>`;
}
