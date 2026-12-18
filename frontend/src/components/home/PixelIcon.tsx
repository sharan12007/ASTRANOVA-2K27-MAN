import { iconRects, type IconName } from '@/content/icons';

/** 8x8 pixel-art icon drawn with crisp SVG rects. */
export function PixelIcon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden="true">
      {iconRects(name).map((p) => (
        <rect key={`${p.x}-${p.y}`} x={p.x} y={p.y} width="1.02" height="1.02" fill={p.fill} />
      ))}
    </svg>
  );
}
