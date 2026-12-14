// Celebrations: a burst of sparkles where you got one right, hearts when you tap the mascot, and confetti
// at the end of a session. One canvas over everything that never takes taps; its loop runs only while
// something is flying. With "reduce motion" on, nothing is drawn. Decorative only.

type Shape = 'star' | 'dot' | 'heart' | 'ribbon';

interface Bit {
  x: number;
  y: number;
  /** Speed in px per ms; gravity in px per ms². */
  vx: number;
  vy: number;
  g: number;
  drag: number;
  size: number;
  rot: number;
  spin: number;
  age: number;
  life: number;
  color: string;
  shape: Shape;
  /** Confetti sways and flips as it falls. */
  sway: number;
  phase: number;
}

const COLORS = ['#FF9EC7', '#C3A6FF', '#8FCBFF', '#FFD66E', '#8EE0BC', '#FFB59E'];
const HEARTS = ['#FF8DBF', '#FF6FAE', '#FFB0D2', '#C3A6FF'];

let canvas: HTMLCanvasElement | undefined;
let ctx: CanvasRenderingContext2D | null = null;
let bits: Bit[] = [];
let frame = 0;
let last = 0;
let dpr = 1;

const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];

function ready(): boolean {
  if (reduceMotion()) return false;
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.className = 'fx';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.append(canvas);
    ctx = canvas.getContext('2d');
    fit();
    addEventListener('resize', fit);
  }
  return !!ctx;
}

function fit(): void {
  if (!canvas) return;
  dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
}

function run(): void {
  if (frame) return;
  last = performance.now();
  frame = requestAnimationFrame(tick);
}

function tick(now: number): void {
  const c = ctx;
  if (!c) return;
  const dt = Math.min(40, now - last);
  last = now;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, innerWidth, innerHeight);
  bits = bits.filter((b) => (b.age += dt) < b.life && b.y < innerHeight + 80);
  for (const b of bits) {
    b.vy += b.g * dt;
    b.vx *= b.drag;
    b.vy *= b.drag;
    b.phase += dt * 0.006;
    b.x += b.vx * dt + Math.sin(b.phase) * b.sway;
    b.y += b.vy * dt;
    b.rot += b.spin * dt;
    const t = b.age / b.life;
    c.globalAlpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
    draw(c, b);
  }
  c.globalAlpha = 1;
  frame = bits.length ? requestAnimationFrame(tick) : 0;
}

function draw(c: CanvasRenderingContext2D, b: Bit): void {
  c.save();
  c.translate(b.x, b.y);
  c.rotate(b.rot);
  c.fillStyle = b.color;
  const s = b.size;
  if (b.shape === 'dot') {
    c.beginPath();
    c.arc(0, 0, s / 2, 0, Math.PI * 2);
    c.fill();
  } else if (b.shape === 'ribbon') {
    c.scale(1, Math.cos(b.phase * 1.7)); // turning over as it falls
    c.fillRect(-s / 2, -s / 4, s, s / 2);
  } else if (b.shape === 'heart') {
    c.beginPath();
    c.moveTo(0, s * 0.35);
    c.bezierCurveTo(-s * 0.9, -s * 0.2, -s * 0.35, -s * 0.85, 0, -s * 0.35);
    c.bezierCurveTo(s * 0.35, -s * 0.85, s * 0.9, -s * 0.2, 0, s * 0.35);
    c.fill();
  } else {
    // A four-point sparkle, like the one in the icons.
    const r = s / 2;
    const k = r * 0.28;
    c.beginPath();
    c.moveTo(0, -r);
    c.quadraticCurveTo(k, -k, r, 0);
    c.quadraticCurveTo(k, k, 0, r);
    c.quadraticCurveTo(-k, k, -r, 0);
    c.quadraticCurveTo(-k, -k, 0, -r);
    c.fill();
  }
  c.restore();
}

/** Sparkles bursting from a point (the middle of `at`). `big` is for "Easy" and the end of a run. */
export function sparkle(at: DOMRect | undefined, big = false): void {
  if (!at || !ready()) return;
  const x = at.left + at.width / 2;
  const y = at.top + at.height / 2;
  const n = big ? 38 : 24;
  for (let i = 0; i < n; i++) {
    const a = rand(0, Math.PI * 2);
    const v = rand(0.12, big ? 0.62 : 0.46);
    bits.push({
      x: x + Math.cos(a) * rand(0, at.width / 4),
      y: y + Math.sin(a) * rand(0, at.height / 4),
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 0.12,
      g: 0.0006,
      drag: 0.985,
      size: rand(7, big ? 18 : 14),
      rot: rand(0, Math.PI),
      spin: rand(-0.006, 0.006),
      age: 0,
      life: rand(650, 1100),
      color: pick(COLORS),
      shape: Math.random() < 0.7 ? 'star' : 'dot',
      sway: 0,
      phase: 0,
    });
  }
  run();
}

/** Hearts floating up from the mascot. */
export function hearts(at: DOMRect | undefined): void {
  if (!at || !ready()) return;
  const x = at.left + at.width / 2;
  const y = at.top + at.height * 0.35;
  for (let i = 0; i < 12; i++) {
    bits.push({
      x: x + rand(-at.width / 3, at.width / 3),
      y,
      vx: rand(-0.08, 0.08),
      vy: rand(-0.32, -0.16),
      g: 0.00012,
      drag: 0.995,
      size: rand(12, 22),
      rot: rand(-0.4, 0.4),
      spin: rand(-0.001, 0.001),
      age: 0,
      life: rand(900, 1400),
      color: pick(HEARTS),
      shape: 'heart',
      sway: rand(0.2, 0.5),
      phase: rand(0, 6),
    });
  }
  run();
}

/** Confetti falling over the whole screen. */
export function confetti(amount = 150): void {
  if (!ready()) return;
  for (let i = 0; i < amount; i++) {
    const shape: Shape = Math.random() < 0.55 ? 'ribbon' : Math.random() < 0.6 ? 'star' : 'dot';
    bits.push({
      x: rand(0, innerWidth),
      y: rand(-innerHeight * 0.5, -10),
      vx: rand(-0.05, 0.05),
      vy: rand(0.12, 0.3),
      g: 0.00008,
      drag: 0.999,
      size: rand(8, 15),
      rot: rand(0, Math.PI),
      spin: rand(-0.005, 0.005),
      age: 0,
      life: rand(3800, 5200),
      color: pick(COLORS),
      shape,
      sway: rand(0.3, 0.9),
      phase: rand(0, 6),
    });
  }
  run();
}
