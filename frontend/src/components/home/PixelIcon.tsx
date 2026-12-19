import { ICON_SIZE, iconRects, type IconName } from '@/content/icons';

/** 14x14 pixel-art icon drawn with crisp SVG rects. */
export function PixelIcon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox={`0 0 ${ICON_SIZE} ${ICON_SIZE}`} shapeRendering="crispEdges" aria-hidden="true">
      {iconRects(name).map((p) => (
        <rect key={`${p.x}-${p.y}`} x={p.x} y={p.y} width="1.02" height="1.02" fill={p.fill} />
      ))}
    </svg>
  );
}
