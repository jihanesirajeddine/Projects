type Point = [number, number];
export function progress(
  line: Point[],
  p: Point,
  steps: { distance: number }[],
) {
  const x = 111320 * Math.cos((p[1] * Math.PI) / 180),
    y = 111320;
  let gap = Infinity,
    along = 0,
    total = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1],
      b = line[i];
    const dx = (b[0] - a[0]) * x,
      dy = (b[1] - a[1]) * y;
    const px = (p[0] - a[0]) * x,
      py = (p[1] - a[1]) * y;
    const size = Math.hypot(dx, dy);
    if (!size) continue;
    const t = Math.max(0, Math.min(1, (px * dx + py * dy) / (size * size)));
    const d = Math.hypot(px - t * dx, py - t * dy);
    if (d < gap) {
      gap = d;
      along = total + t * size;
    }
    total += size;
  }
  const fraction = total ? along / total : 0;
  let index = 0,
    remaining = fraction * steps.reduce((s, v) => s + v.distance, 0);
  while (index < steps.length - 1 && remaining >= steps[index].distance) {
    remaining -= steps[index++].distance;
  }
  return {
    gap,
    index,
    fraction,
    next: Math.max(0, (steps[index]?.distance || 0) - remaining),
  };
}
