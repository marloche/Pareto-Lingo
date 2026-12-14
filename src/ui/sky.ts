// The dreamy sky behind every screen: a soft gradient, a sun (a moon at night), drifting clouds,
// twinkling stars, rising bubbles (fireflies at night) and a shooting star after dark. It is drawn once,
// outside #app, so redrawing a screen never restarts it. The pointer and scrolling move its layers a
// little (parallax). With "reduce motion" on, everything stands still. Decorative only.

const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Fixed positions, so the sky looks the same on every visit. [x %, y %, size, seconds to twinkle, delay]. */
const STARS: [number, number, number, number, number][] = [
  [6, 9, 1, 3.1, 0.2], [18, 4, 0.6, 2.4, 1.1], [27, 17, 0.8, 3.7, 0.6], [39, 7, 0.5, 2.9, 2.0], [52, 13, 1.1, 4.2, 0.9],
  [63, 5, 0.7, 3.3, 1.7], [74, 19, 0.9, 2.6, 0.4], [86, 8, 0.6, 3.9, 2.4], [94, 24, 0.8, 3.0, 1.3], [9, 31, 0.7, 4.4, 1.9],
  [33, 36, 0.5, 2.7, 0.1], [58, 29, 0.6, 3.5, 2.7], [81, 38, 0.9, 4.0, 0.8], [15, 52, 0.6, 3.2, 1.5], [46, 47, 0.8, 2.8, 2.2],
  [71, 55, 0.5, 3.6, 0.5], [91, 61, 0.7, 4.1, 1.0], [24, 68, 0.6, 2.5, 2.9], [55, 72, 0.9, 3.8, 1.4], [79, 80, 0.6, 3.0, 0.3],
  [5, 84, 0.8, 4.3, 2.5], [38, 88, 0.5, 2.6, 1.8], [65, 92, 0.7, 3.4, 0.7], [96, 90, 0.6, 2.9, 2.1],
];

/** [x %, size px, seconds to rise, delay as a share of that]. */
const ORBS: [number, number, number, number][] = [
  [8, 34, 26, 0.1], [22, 18, 21, 0.55], [37, 26, 31, 0.3], [52, 14, 19, 0.8], [66, 30, 28, 0.45], [79, 20, 23, 0.15], [92, 24, 33, 0.7], [44, 12, 17, 0.95],
];

/** [layer, top %, width vw, seconds to cross, delay as a share of that, opacity]. */
const CLOUDS: ['far' | 'near', number, number, number, number, number][] = [
  ['far', 7, 26, 150, 0.15, 0.7], ['far', 33, 20, 180, 0.6, 0.55], ['far', 55, 24, 210, 0.85, 0.5],
  ['near', 15, 44, 95, 0.4, 0.95], ['near', 64, 38, 120, 0.05, 0.85], ['near', 84, 50, 140, 0.7, 0.9],
];

/** --x0: where the cloud stands when motion is off (the same spot its drift starts from). */
const cloud = (c: (typeof CLOUDS)[number]) =>
  `<svg class="cloud" viewBox="0 0 200 90" style="--top:${c[1]}%;--w:${c[2]}vw;--dur:${c[3]}s;--delay:${-c[4] * c[3]}s;--op:${c[5]};--x0:${Math.round(c[4] * 170 - 60)}vw"><use href="#cloud"></use></svg>`;

const SKY = `<div class="skyscape" aria-hidden="true">
  <div class="aurora a1"></div><div class="aurora a2"></div><div class="aurora a3"></div>
  <div class="sun"></div>
  <div class="layer far">${CLOUDS.filter((c) => c[0] === 'far').map(cloud).join('')}</div>
  <div class="layer stars">${STARS.map(([x, y, s, d, w], i) => `<svg class="star${i % 3 ? ' night' : ''}" style="--x:${x}%;--y:${y}%;--s:${s};--d:${d}s;--w:${w}s"><use href="#i-spark"></use></svg>`).join('')}<i class="shoot"></i></div>
  <div class="layer orbs">${ORBS.map(([x, s, d, w]) => `<i class="orb" style="--x:${x}%;--s:${s}px;--d:${d}s;--w:${-w * d}s"></i>`).join('')}</div>
  <div class="layer near">${CLOUDS.filter((c) => c[0] === 'near').map(cloud).join('')}</div>
</div>`;

/** Draws the sky once and starts the parallax. */
export function injectSky(): void {
  if (document.querySelector('.skyscape')) return;
  document.body.insertAdjacentHTML('afterbegin', SKY);
  const sky = document.querySelector<HTMLElement>('.skyscape');
  if (sky) parallax(sky);
}

/** The pointer (a mouse, not a finger) and the scroll position nudge the layers, nearer ones more. */
function parallax(sky: HTMLElement): void {
  let px = 0;
  let py = 0;
  let sy = 0;
  let queued = false;
  const flush = () => {
    queued = false;
    sky.style.setProperty('--px', px.toFixed(3));
    sky.style.setProperty('--py', py.toFixed(3));
    sky.style.setProperty('--sy', String(Math.round(Math.min(sy, 3000))));
  };
  const queue = () => {
    if (queued || reduceMotion()) return;
    queued = true;
    requestAnimationFrame(flush);
  };
  addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      px = (e.clientX / innerWidth) * 2 - 1;
      py = (e.clientY / innerHeight) * 2 - 1;
      queue();
    },
    { passive: true },
  );
  addEventListener(
    'scroll',
    () => {
      sy = scrollY;
      queue();
    },
    { passive: true },
  );
}
