import type { ShowcaseClass } from '../showcase';

/** Placement of one cutout, read by `.showcase-cutout`. Shared by the server and the browser. */
export function cutoutStyle(cls: Pick<ShowcaseClass, 'focus' | 'adjust' | 'accent'>): string {
  const { focus, adjust, accent } = cls;
  return `--fx:${focus.x - adjust.x / 100};--fy:${adjust.y}%;--zoom:${adjust.scale};--rim:${accent}`;
}
