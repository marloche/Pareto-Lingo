// Today, Progress and Settings, the Grammar and Songs & shows pages, Sources, and the app frame around them.
// (Practice is in views-drill.ts, the rest of the Library in views-library.ts.)
import type { Item } from '../core/types.ts';
import { cardKey, dayKey, shiftDay, splitKey, type Mode } from '../core/progress.ts';
import { isKnown } from '../core/srs.ts';
import { coverage, packCurve } from '../core/coverage.ts';
import { forecast, reviewsByDay } from '../core/stats.ts';
import { html, raw, type Html } from './html.ts';
import { icon, mascot } from './icons.ts';
import { count, daysAgo, hourLabel, longDate, megabytes, pct } from './format.ts';
import { backupDue } from '../core/backup.ts';
import { LISTEN, pickLink, SOURCES, type Pick, type PickKind } from '../content/listen.ts';
import { tipFor } from '../content/tips.ts';
import { backLink, exampleCard, ring, tl } from './parts.ts';
import { allowCards } from './audio.ts';
import { canSpeak, otherAccent, platform, voiceSteps } from './speech.ts';
import { LANGS, langInfo, lettersName, type Data, type MediaState, type Route } from './state.ts';

const TABS = [
  { tab: 'today', label: 'Today', icon: 'home' },
  { tab: 'practice', label: 'Practice', icon: 'dumbbell' },
  { tab: 'library', label: 'Library', icon: 'book' },
  { tab: 'progress', label: 'Progress', icon: 'chart' },
  { tab: 'settings', label: 'Settings', icon: 'sliders' },
] as const;

/** The frame: sidebar (wide screens) or tab bar (phones), the page, and the session side panel. */
export function frame(d: Data, route: Route, page: Html, opts: { inSession: boolean; right?: Html }): Html {
  const cov = coverage(d.pack.items, d.cards);
  const current = (t: string) => (!opts.inSession && route.tab === t ? 'page' : 'false');
  return html`<div class="app ${opts.inSession ? 'in-session' : 'tabs-on'}">
    <nav class="side" aria-label="Sections">
      <div class="brand">${mascot('happy', 40)}<span>Pareto-Lingo</span></div>
      ${TABS.map((t) => html`<a class="nav" href="#${t.tab}" aria-current="${current(t.tab)}">${icon(t.icon)}${t.label}</a>`)}
      <div class="cov">${ring(cov.share, 44, false)}<div><b>≈ ${pct(cov.share)}</b><span>everyday ${d.pack.name}</span></div></div>
    </nav>
    <main class="main" id="main">${page}</main>
    ${opts.right ? html`<aside class="rightpanel" aria-label="This session">${opts.right}</aside>` : ''}
    ${opts.inSession ? '' : html`<nav class="tabbar" aria-label="Tabs">${TABS.map((t) => html`<a class="tab" href="#${t.tab}" aria-current="${current(t.tab)}">${icon(t.icon)}${t.label}</a>`)}</nav>`}
  </div>`;
}

const MILESTONES = [100, 250, 500, 1000, 2000, 3000, 4000, 5000];

/** The next milestone above `known` words and the coverage it brings. */
function nextMilestone(d: Data, known: number) {
  const words = d.kindTotal.word ?? 0;
  const next = MILESTONES.find((m) => m > known && m <= words);
  if (!next) return undefined;
  return packCurve(d.pack.items, [next])[0];
}

export interface Plan {
  reviews: number;
  fresh: number;
  minutes: number;
  /** New items left in the pack after today's. */
  moreLeft: boolean;
  /** New items tomorrow: the daily number, or what's left of the pack. */
  newTomorrow: number;
  streak: number;
  /** Today has reviews already (so it counts toward the streak). */
  studiedToday: boolean;
  dueTomorrow: number;
  /** Cards in a session of about five minutes, when today's is a good deal longer. */
  short?: number;
}

/** Today's backup reminder, shown only when a backup is due. Tapping it opens Settings at Backup. */
function backupChip(d: Data, now: Date): Html {
  const due = backupDue(d.log, d.settings.lastBackup, now.getTime());
  if (due === undefined) return html``;
  const when = d.settings.lastBackup === undefined ? 'none yet' : `last ${due} days ago`;
  return html`<a class="chip pink backup" href="#settings/backup">${icon('down')}Back up your progress · ${when}</a>`;
}

/** The mascot sitting on a little cloud. */
const perched = (mood: 'happy' | 'sleepy', w: number, cls = '') => html`<span class="perch ${cls}">${mascot(mood, w)}</span>`;

/** The language in use, as a menu to switch it. */
const langPill = (d: Data) =>
  html`<label class="langpill"><span class="sr-only">Language</span><select id="lang-pick" data-change="lang">${LANGS.map((l) => html`<option value="${l.code}" ${l.code === d.pack.lang ? 'selected' : ''}>${l.name}</option>`)}</select>${icon('chev')}</label>`;

/** Reviews waiting in the other languages you've studied; tapping one switches to it. */
function otherDue(d: Data, now: Date): Html[] {
  return LANGS.filter((l) => l.code !== d.pack.lang).flatMap((l) => {
    const heard = d.settings.listenCards && canSpeak(l.tts);
    const cards = [...d.cards.values()].filter((c) => c.itemId.startsWith(`${l.code}:`) && (c.mode === 'read' || (c.mode === 'listen' ? heard : d.settings.typeCards)));
    const due = forecast(cards, now, d.settings.dayStartHour, 1)[0];
    return due ? [html`<button class="chip sky" data-act="lang" data-lang="${l.code}">${l.name} · ${due} due</button>`] : [];
  });
}

export function todayView(d: Data, plan: Plan, now: Date): Html {
  const lang = langInfo(d.pack.lang);
  const cov = coverage(d.pack.items, d.cards);
  const next = nextMilestone(d, cov.known);
  const head = html`<div class="head"><p class="date">${longDate(now)}</p><div class="head-row"><h1 class="large" tabindex="-1">Today</h1>${langPill(d)}</div></div>`;
  const coverCard = html`<div class="card cover">${ring(cov.share)}<div>
      <div class="big">≈ ${pct(cov.share)}</div>
      <p class="sub">of everyday ${d.pack.name} you’d recognize</p>
      <p class="sub soft">${count(cov.known, 'word')}${next ? html` · next: ${pct(next.share, 0)} at ${next.words.toLocaleString('en-US')}` : ''}</p>
    </div></div>`;
  const backup = backupChip(d, now);
  const others = otherDue(d, now);

  if (!plan.reviews && !plan.fresh) {
    const tomorrow = [plan.dueTomorrow ? count(plan.dueTomorrow, 'review') : '', plan.newTomorrow ? `${plan.newTomorrow} new` : '']
      .filter(Boolean)
      .join(' and ');
    return html`<div class="view">${head}
      <div class="spacer"></div>
      ${perched('sleepy', 150, 'mid')}
      <div class="center"><h2 class="done-h">All done for today</h2>
        <p class="sub" style="margin-top:0.5rem">${tomorrow ? `Come back tomorrow: ${tomorrow}.` : 'Nothing is due tomorrow.'}${plan.streak && plan.studiedToday ? html`<br>Today counts for your ${plan.streak}-day streak.` : ''}</p></div>
      ${coverCard}
      ${others.length || backup.__html ? html`<div class="chips">${others}${backup}</div>` : ''}
      <div class="tiles lib">
        ${d.stories === null
          ? html`<a class="tile go lemon" href="#library">${icon('book')}<b>Library</b><span>words, grammar, songs</span></a>`
          : html`<a class="tile go pink" href="#stories">${icon('story')}<b>Read a story</b><span>pictures and a narrator</span></a>`}
        <a class="tile go sky" href="#practice">${icon('dumbbell')}<b>Practice</b><span>drills and past lessons</span></a>
      </div>
      ${tipCard(d, now)}
      <div class="spacer"></div>
      ${plan.moreLeft ? html`<button class="btn soft" data-act="more">Learn 5 more</button>` : ''}
    </div>`;
  }

  // First visit to this language: no cards yet for its items (other languages may have some).
  const first = ![...d.cards.keys()].some((k) => k.startsWith(`${d.pack.lang}:`));
  const todo = [plan.reviews ? count(plan.reviews, 'review') : '', plan.fresh ? `${plan.fresh} new ${plan.fresh === 1 ? 'one' : 'ones'}` : '']
    .filter(Boolean)
    .join(' and ');
  const bubble = first
    ? lettersName(d) !== 'Alphabet'
      ? html`${tl(d, lang.hello)} Let’s start with the most common words and how they sound: ${plan.fresh} new today.`
    : d.kindTotal.letter
      ? html`${tl(d, lang.hello)} Let’s start with the alphabet: ${count(plan.fresh, 'letter')} today.`
      : html`${tl(d, lang.hello)} Let’s start with the most common words: ${plan.fresh} today.`
    : html`${tl(d, lang.hello)} ${todo} today.`;
  const streak = plan.streak ? html`<span class="chip lemon caps streak">${icon('spark')}${plan.streak}-day streak</span>` : '';
  return html`<div class="view">${head}
    <div class="card hero">
      <div class="hello">${perched('happy', 84)}<p class="bubble">${bubble}</p></div>
      <button class="btn primary go" data-act="start">${icon('play')}Start session<span class="btn-meta">~${plan.minutes} min</span></button>
      ${plan.short ? html`<button class="btn soft" data-act="start" data-limit="${plan.short}">Just 5 minutes</button>` : ''}
    </div>
    ${coverCard}
    ${streak || others.length || backup.__html ? html`<div class="chips">${streak}${others}${backup}</div>` : ''}
    ${tipCard(d, now)}
  </div>`;
}

/** One learning-habit tip a day, with the study it comes from. */
function tipCard(d: Data, now: Date): Html {
  const t = tipFor(dayKey(now, d.settings.dayStartHour));
  const cite = t.url ? html`<a href="${t.url}" target="_blank" rel="noopener noreferrer">${t.cite}</a>` : t.cite;
  return html`<div class="card tip"><p class="tip-h">${icon('spark')}Tip of the day</p><p class="tip-t">${t.text}</p><p class="src">${cite}</p></div>`;
}

const KIND: Record<PickKind, string> = { song: 'Song', youtube: 'YouTube', podcast: 'Podcast', cartoon: 'Cartoon', series: 'Series' };
/** How to find a song's lyrics in the language itself. */
const LYRICS: Record<string, string> = { pt: 'letra', ru: 'текст песни', ja: '歌詞', zh: '歌词' };
/** Text in a script other than Latin gets the pack's language, so it is read (and drawn) right. */
const inLang = (d: Data, text: string) => (/[^\u0000-\u024F\u2000-\u206F]/.test(text) ? html`<span lang="${d.pack.lang}">${text}</span>` : text);

function pickRow(d: Data, p: Pick): Html {
  const where = p.kind === 'podcast' ? 'a web search' : 'a YouTube search';
  return html`<a class="li pick" href="${pickLink(p)}" target="_blank" rel="noopener noreferrer">
    <span class="ic now">${icon(p.kind === 'song' ? 'music' : 'play')}</span>
    <span class="pk">
      <span class="t"><b>${inLang(d, p.title)}</b>${p.en ? html`<span class="en"> · ${p.en}</span>` : ''}</span>
      <span class="by">${inLang(d, p.by)}${p.year ? ` · ${p.year}` : ''}${p.kind === 'song' ? '' : ` · ${KIND[p.kind]}`}</span>
      <span class="why">${p.why}</span>
    </span>
    <span class="sr-only">(opens ${where} outside the app)</span>
    ${icon('out', 'out')}
  </a>`;
}

/** Songs & shows: songs, and shows, channels and podcasts made for learners, in the language you're learning. */
export function listenView(d: Data): Html {
  const list = LISTEN[d.pack.lang];
  // Languages without My media come here straight from the Library.
  const mine = d.matcher.spaced && d.forms !== null;
  const head = html`${mine ? backLink('#media', 'My media') : backLink('#library', 'Library')}<h1 class="large" tabindex="-1">Songs &amp; shows</h1>`;
  if (!list) return html`<div class="view">${head}<p class="sub">No picks for ${d.pack.name} yet.</p></div>`;
  const used = [...new Set([...list.songs, ...list.watch].map((p) => p.src))].map((id) => SOURCES[id]);
  const lyrics = LYRICS[d.pack.lang];
  return html`<div class="view">
    ${head}
    <p class="sub" style="margin-top:-0.375rem">Picked by learner guides: slow, clear or repetitive. Each opens a search outside the app.</p>
    <div class="card how">
      <p class="tip-h">${icon('spark')}How to listen</p>
      <ol>
        <li>Once just for the tune.</li>
        <li>Again with the lyrics in ${d.pack.name}, not English${lyrics ? html` (search the title with “<span lang="${d.pack.lang}">${lyrics}</span>”)` : ''}.</li>
        <li>Sing along: singing phrases helps them stick.</li>
      </ol>
    </div>
    ${mine ? html`<a class="btn soft" href="#media/add">Add one to My media</a>` : ''}
    <p class="group-h">Songs</p>
    <div class="list">${list.songs.map((p) => pickRow(d, p))}</div>
    <p class="group-h">Watch &amp; listen</p>
    <div class="list">${list.watch.map((p) => pickRow(d, p))}</div>
    <p class="foot">Picked from: ${used.map((s, i) => html`${i ? ' · ' : ''}<a href="${s.url}" target="_blank" rel="noopener noreferrer">${s.name}</a>`)}. Titles only: the lyrics are on the sites you open.</p>
  </div>`;
}

/** The Pareto curve of the pack (√ scale on words so the steep start is visible), with you on it. */
function curve(d: Data, known: number, share: number): Html {
  const words = d.kindTotal.word ?? 0;
  const x0 = 34, x1 = 310, y0 = 150;
  const X = (n: number) => x0 + (x1 - x0) * Math.sqrt(n / Math.max(1, words));
  const Y = (s: number) => y0 - 138 * s;
  const marks = [5, 10, 25, 50, 100, 250, 500, 1000, 2000, 3000, 4000, 5000].filter((m) => m <= words);
  const pts = [{ words: 0, share: 0 }, ...packCurve(d.pack.items, marks)];
  const line = pts.map((p) => `${X(p.words).toFixed(1)},${Y(p.share).toFixed(1)}`).join(' ');
  const ticks = [100, 500, 1000, 2000].filter((t) => t < words);
  return html`<svg class="chart" viewBox="0 0 320 172" role="img" aria-label="Coverage curve: ${packCurve(d.pack.items, [100, 1000, words].filter((m) => m <= words)).map((p) => `${p.words.toLocaleString('en-US')} words cover ${pct(p.share, 0)}`).join(', ')}. You know ${known} words.">
    ${[0.25, 0.5, 0.75].map((s) => html`<line class="gridline" x1="${x0}" x2="${x1}" y1="${Y(s)}" y2="${Y(s)}"/><text x="28" y="${Y(s) + 3.5}" text-anchor="end">${pct(s, 0)}</text>`)}
    <line class="gridline" x1="${x0}" x2="${x1}" y1="${y0}" y2="${y0}"/>
    <polygon class="area" points="${line} ${x1},${y0}" fill="url(#g-area)"/>
    <polyline class="line" points="${line}" fill="none" stroke="url(#g-line)" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round" pathLength="1"/>
    ${ticks.map((t) => html`<text x="${X(t)}" y="165" text-anchor="middle">${t >= 1000 ? `${t / 1000}k` : t}</text>`)}
    <text x="316" y="165" text-anchor="end">${words >= 1000 ? `${Math.round(words / 1000)}k` : words} words</text>
    ${known > 0 ? html`<circle class="halo" cx="${X(known)}" cy="${Y(share)}" r="11"/><circle class="me" cx="${X(known)}" cy="${Y(share)}" r="6" stroke-width="2.5"/>
      <text class="you" x="${Math.min(X(known) + 7, 236)}" y="${Math.min(Y(share) + 21, 140)}">you · ${known.toLocaleString('en-US')} words</text>` : ''}
  </svg>`;
}

export function progressView(d: Data, now: Date): Html {
  const cov = coverage(d.pack.items, d.cards);
  const known = (kind: Item['kind']) => d.pack.items.filter((i) => i.kind === kind && isKnownCard(d, i.id)).length;
  const by = (mode: Mode) => [...d.cards.values()].filter((c) => c.mode === mode && isKnown(c.srs) && d.byId.has(c.itemId)).length;
  const words = d.kindTotal.word ?? 0;
  const miles = packCurve(d.pack.items, MILESTONES.filter((m) => m <= words).slice(0, 5));
  const byDay = reviewsByDay(d.log, d.settings.dayStartHour);
  const today = dayKey(now, d.settings.dayStartHour);
  const days = Array.from({ length: 28 }, (_, i) => byDay.get(shiftDay(today, i - 27)) ?? 0);
  return html`<div class="view">
    <h1 class="large" tabindex="-1">Progress</h1>
    <div class="card curvecard">
      <div class="cc-head"><b class="big">≈ ${pct(cov.share)}</b><span class="sub">of everyday ${d.pack.name}</span></div>
      ${curve(d, cov.known, cov.share)}
      <div class="mini">
        ${d.kindTotal.letter ? html`<div><b>${known('letter')}/${d.kindTotal.letter}</b><span>${lettersName(d) === 'Alphabet' ? 'letters' : lettersName(d).toLowerCase()}</span></div>` : ''}
        <div><b>${cov.known.toLocaleString('en-US')}</b><span>words</span></div>
        <div><b>${known('grammar')}/${d.kindTotal.grammar ?? 0}</b><span>grammar</span></div>
        <div><b>${by('listen')}</b><span>by ear</span></div>
        <div><b>${by('write')}</b><span>typing</span></div>
      </div>
    </div>
    <div class="card mile">
      ${miles.map((m) => html`<div class="${cov.known >= m.words ? 'done' : ''}"><span class="dot">${cov.known >= m.words ? icon('check') : ''}</span>${m.words.toLocaleString('en-US')} words<b>${pct(m.share, 0)}</b></div>`)}
    </div>
    ${upcoming(d, now)}
    <div class="card heatcard">
      <p class="sub">Last 4 weeks</p>
      <div class="heat" role="img" aria-label="Studied on ${days.filter((n) => n > 0).length} of the last 28 days">
        ${days.map((n, i) => html`<i class="${n >= 20 ? 'l2' : n > 0 ? 'l1' : ''}" style="--i:${i}"></i>`)}
      </div>
    </div>
  </div>`;
}

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** How many cards come back on each of the next seven days: one bar a day, its number on top. */
function upcoming(d: Data, now: Date): Html {
  const allowed = allowCards(d);
  const cards = [...d.cards.values()].filter((c) => {
    const item = d.byId.get(splitKey(c.key).itemId);
    return !!item && allowed(item, c.mode);
  });
  if (!cards.length) return html``;
  const h = d.settings.dayStartHour;
  const days = forecast(cards, now, h, 7);
  const [y, m, day] = dayKey(now, h).split('-').map(Number);
  const name = (i: number) => (i ? WEEKDAY[new Date(y, m - 1, day + i, 12).getDay()] : 'Today');
  const top = Math.max(1, ...days);
  return html`<div class="card upcoming">
    <p class="sub" id="up-h">Reviews in the next 7 days</p>
    <ol class="cols" aria-labelledby="up-h">
      ${days.map((n, i) => html`<li><span class="n">${n}</span><i style="--v:${(n / top).toFixed(3)};--i:${i}" aria-hidden="true"></i><span class="d">${name(i)}</span></li>`)}
    </ol>
    <p class="src">Today counts what is due now. New words add to it as you go.</p>
  </div>`;
}

const isKnownCard = (d: Data, itemId: string) => {
  const c = d.cards.get(cardKey(itemId, 'read'));
  return !!c && isKnown(c.srs);
};

type GrammarState = 'done' | 'now' | 'lock';
const grammarState = (d: Data, id: string): GrammarState => {
  const c = d.cards.get(cardKey(id, 'read'));
  return !c ? 'lock' : isKnown(c.srs) ? 'done' : 'now';
};

export function grammarView(d: Data): Html {
  const items = d.pack.items.filter((i) => i.kind === 'grammar');
  return html`<div class="view">${backLink('#library', 'Library')}
    <h1 class="large" tabindex="-1">Grammar</h1>
    <p class="sub" style="margin-top:-0.375rem">${items.length} patterns, each right after the words it needs.</p>
    <div class="list">
      ${items.map((g) => {
        const st = grammarState(d, g.id);
        const at = d.wordsBefore.get(g.id) ?? 0;
        const ic = html`<span class="ic ${st}">${icon(st === 'done' ? 'check' : st === 'now' ? 'dot' : 'lock')}</span>`;
        if (st === 'lock') return html`<div class="li locked">${ic}<span>${g.title}</span><span class="meta">at word ${at}</span></div>`;
        return html`<a class="li" href="#grammar/${encodeURIComponent(g.id)}">${ic}<span>${g.title}</span><span class="meta">${st === 'done' ? `word ${at}` : 'learning'}</span>${icon('chev', 'chev')}</a>`;
      })}
    </div>
  </div>`;
}

export function grammarDetailView(d: Data, id: string): Html {
  const g = d.byId.get(id);
  const back = backLink('#grammar', 'Grammar');
  if (!g || g.kind !== 'grammar') return html`<div class="view">${back}<p class="notice">That pattern isn’t in this pack.</p></div>`;
  if (grammarState(d, id) === 'lock') {
    return html`<div class="view">${back}<h1 class="gtitle" tabindex="-1">${g.title}</h1><p class="notice">This one arrives after word ${d.wordsBefore.get(id) ?? 0}.</p></div>`;
  }
  return html`<div class="view">${back}
    <div><div class="chips"><span class="chip lav caps">Grammar · ${d.kindIndex.get(id)} of ${d.kindTotal.grammar}</span></div><h1 class="gtitle" tabindex="-1">${g.title}</h1></div>
    <p class="note">${g.note}</p>
    <div class="exs">${g.examples.map((e, i) => exampleCard(d, e, i === g.examples.length - 1))}</div>
  </div>`;
}

/** Offline media: what is on this device, and buttons to download or delete it. */
function mediaRows(media: MediaState): Html {
  const f = media.files;
  if (!f) return html``;
  const all = media.saved >= f.n;
  return html`<p class="group-h">Offline</p>
    <div class="list">
      <button class="li" data-act="media-save"${raw(all ? ' disabled' : '')}>${icon('down')}Keep audio and stories on this device<span class="meta" aria-live="polite">${all ? 'all saved' : media.busy ? `${Math.floor((100 * media.saved) / f.n)}% · stop` : megabytes((f.bytes * (f.n - media.saved)) / f.n)}</span></button>
      ${media.saved && !media.busy ? html`<button class="li" data-act="media-remove">${icon('x')}Delete them from this device</button>` : ''}
    </div>
    <p class="foot">Lessons always work offline. Stories and word recordings do once you have opened them, or saved them here.</p>`;
}

const toggle = (act: string, label: string, sub: string, on: boolean) =>
  html`<div class="li"><span class="pk"><span id="${act}-l">${label}</span>${sub ? html`<span class="by">${sub}</span>` : ''}</span><button class="switch" role="switch" aria-checked="${on}" aria-labelledby="${act}-l" data-act="toggle" data-key="${act}"></button></div>`;

export function settingsView(d: Data, now: Date, media: MediaState, atBackup = false): Html {
  const s = d.settings;
  const lang = langInfo(d.pack.lang);
  const hours = [0, 1, 2, 3, 4, 5, 6];
  return html`<div class="view">
    <h1 class="large" tabindex="-1">Settings</h1>
    <p class="group-h">Language</p>
    <div class="list">
      ${LANGS.map((l) => html`<button class="li" data-act="lang" data-lang="${l.code}" aria-pressed="${l.code === d.pack.lang}"><span>${l.name} · <span lang="${l.code}">${l.native}</span></span>${l.code === d.pack.lang ? html`<span class="val" style="color:var(--mint-ink)">${icon('check')}</span>` : ''}</button>`)}
    </div>
    <p class="group-h">Study</p>
    <div class="list">
      <div class="li"><span id="npd">New items a day</span><span class="stepper" role="group" aria-labelledby="npd">
        <button data-act="new-dec" aria-label="Fewer new items a day">−</button><b aria-live="polite">${s.newPerDay}</b><button data-act="new-inc" aria-label="More new items a day">+</button>
      </span></div>
      <label class="li" for="day-start">Day starts at<select id="day-start" data-change="day-start">
        ${hours.map((h) => html`<option value="${h}" ${h === s.dayStartHour ? 'selected' : ''}>${hourLabel(h)}</option>`)}
      </select></label>
      ${toggle('speak', 'Read aloud', 'words and sentences, by themselves', s.speak)}
      ${toggle('listenCards', 'Listening cards', 'hear a word you know, recall its meaning', s.listenCards)}
      ${toggle('typeCards', 'Typing cards', 'type a word you know well into a sentence', s.typeCards)}
    </div>
    ${!canSpeak(d.pack.tts)
      ? html`<p class="foot voice-help">No ${lang.name} voice on this device yet, so the speaker buttons can’t talk. ${voiceSteps(lang.name)}${platform() === 'windows' ? html` <a href="ms-settings:speech">Open speech settings</a>` : ''} Online voices aren’t used, so nothing you study leaves the device.</p>`
      : otherAccent(d.pack.tts)
        ? html`<p class="foot voice-help">The ${lang.name} voice on this device is from ${otherAccent(d.pack.tts)}, so its accent differs from what the lessons describe. ${voiceSteps(lang.name)}</p>`
        : ''}
    ${mediaRows(media)}
    <p class="group-h">Backup</p>
    <div class="list">
      <button class="li" id="backup" data-act="export"${raw(atBackup ? ' data-focus' : '')}>${icon('down')}Export progress<span class="meta${backupDue(d.log, s.lastBackup, now.getTime()) === undefined ? '' : ' due'}">${s.lastBackup === undefined ? 'no backup yet' : `last: ${daysAgo(s.lastBackup, now.getTime())}`}</span></button>
      <button class="li" data-act="import">${icon('up')}Import progress${icon('chev', 'chev')}</button>
    </div>
    <p class="foot">On iPhone the home-screen app keeps its own storage. Export a file to move or keep your progress.</p>
    <div class="list"><a class="li" href="#settings/sources">Sources &amp; licenses${icon('chev', 'chev')}</a></div>
    <p class="foot">Build ${__BUILD__} UTC · ${d.pack.name} pack ${d.pack.version}</p>
  </div>`;
}

export function sourcesView(d: Data): Html {
  return html`<div class="view">
    <a class="back" href="#settings">${icon('back')}Settings</a>
    <h1 class="large" tabindex="-1">Sources &amp; licenses</h1>
    <p class="sub">The ${d.pack.name} pack is ${d.pack.license}. It is built from:</p>
    <div class="sources">
      ${d.pack.sources.map((s) => html`<div class="card">
        <p><b>${s.url ? html`<a href="${s.url}" target="_blank" rel="noopener noreferrer">${s.name}</a>` : s.name}</b></p>
        <p class="sub">${s.license} · ${s.usedFor}${s.version ? ` · version ${s.version}` : ''}</p>
      </div>`)}
    </div>
    <p class="foot" style="margin:0">Every example sentence keeps its Tatoeba number, so it can be credited and found at tatoeba.org/sentences/show/&lt;number&gt;.</p>
    <p class="sub">The app</p>
    <div class="sources">
      <div class="card"><p><b>Pareto-Lingo code</b></p><p class="sub">MIT license</p></div>
      <div class="card"><p><b><a href="https://github.com/open-spaced-repetition/ts-fsrs" target="_blank" rel="noopener noreferrer">ts-fsrs</a></b></p><p class="sub">MIT license · review scheduling (FSRS)</p></div>
      <div class="card"><p><b><a href="https://github.com/jakearchibald/idb" target="_blank" rel="noopener noreferrer">idb</a></b></p><p class="sub">ISC license · storage on this device</p></div>
    </div>
  </div>`;
}

export const loadingView = (text: string) =>
  html`<div class="app"><main class="main"><div class="view" style="justify-content:center;min-height:100dvh">${mascot('happy', 110, 'mid')}<p class="hint" role="status">${text}</p></div></main></div>`;

export const errorView = (text: string) =>
  html`<div class="app"><main class="main"><div class="view" style="justify-content:center;min-height:100dvh">${mascot('sleepy', 120, 'mid')}<p class="notice" role="alert">${text}</p><button class="btn primary" data-act="reload">Try again</button></div></main></div>`;
