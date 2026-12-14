// The handwriting pad: a canvas over the letter cells. app.ts keeps the strokes in pad units (0–1 across
// and down), so after a redraw (next phase, a turned phone) they come back in the same place.
import type { Stroke } from './state.ts';

export const padCanvas = (root: ParentNode) => root.querySelector<HTMLCanvasElement>('canvas[data-pad]');

/** Where a pointer is on the pad, 0–1 across and down. */
export function padPoint(c: HTMLCanvasElement, e: { clientX: number; clientY: number }): [number, number] {
  const r = c.getBoundingClientRect();
  return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
}

/** Sizes the canvas to its box (sharp on high-density screens) and draws the strokes in the text colour. */
export function drawPad(c: HTMLCanvasElement, strokes: readonly Stroke[]): void {
  const dpr = window.devicePixelRatio || 1;
  const w = Math.round(c.clientWidth * dpr);
  const h = Math.round(c.clientHeight * dpr);
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  const g = c.getContext('2d');
  if (!g) return;
  g.clearRect(0, 0, w, h);
  const ink = getComputedStyle(c).color;
  const width = Math.max(2, Math.min(w, h) * 0.024);
  g.strokeStyle = ink;
  g.fillStyle = ink;
  g.lineWidth = width;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const s of strokes) {
    if (!s.length) continue;
    if (s.length === 1) {
      // A tap: a dot (the dots of ё, й's breve).
      g.beginPath();
      g.arc(s[0][0] * w, s[0][1] * h, width / 2, 0, Math.PI * 2);
      g.fill();
      continue;
    }
    g.beginPath();
    g.moveTo(s[0][0] * w, s[0][1] * h);
    for (const [x, y] of s.slice(1)) g.lineTo(x * w, y * h);
    g.stroke();
  }
}
