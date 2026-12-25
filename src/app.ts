// The app: loads the pack and your progress, draws the screen for the current tab or session step, and
// handles taps and keys. Screens are plain functions of the state below (src/ui/views-*.ts); every
// change redraws the screen, then focus goes to where a screen reader should start.
// Drills, the Library and offline media have their own files (drill.ts, library.ts, media.ts).
import type { Item, Pack } from './core/types.ts';
import { pastLessons, practiceSteps, topics, TOPIC_RUN, trickySet } from './core/practice.ts';
import { handwriting, HAND_RUN } from './core/hand.ts';
import { GOOD, makeSrs, type Grade } from './core/srs.ts';
import { cardKey, dayKey, MAIN_LANG, toMainLanguage, ymd, type CardRecord, type Settings } from './core/progress.ts';
import { buildSession, newItems, newToday } from './core/queue.ts';
import { gradeCard, skipKnown, type Graded } from './core/study.ts';
import { checkAnswer, VERDICT_GRADE } from './core/answer.ts';
import { coverage } from './core/coverage.ts';
import { forecast, streak } from './core/stats.ts';
import { backupName, makeBackup, readBackup, type Backup } from './core/backup.ts';
import {
  canGoBack, stepBack, currentStep, dropMode, estimateMinutes, introKnown, introSeen, isOver, planCounts, secondsPerCard, startSession, summarize, testGraded, testedNew, type Session,
} from './core/session.ts';
import { matcherFor } from './lang/index.ts';
import { openStore, type Store } from './store.ts';
import { makeDrills } from './drill.ts';
import { makeLibrary } from './library.ts';
import { makeMedia } from './media.ts';
import type { Html } from './ui/html.ts';
import { injectSprite } from './ui/icons.ts';
import { injectSky } from './ui/sky.ts';
import { confetti, hearts, sparkle } from './ui/fx.ts';
import { count, dayLabel } from './ui/format.ts';
import { initSpeech, unlockSpeech, voiceSteps } from './ui/speech.ts';
import { allowCards, playFile, say, slowNow, stopSound } from './ui/audio.ts';
import { openFile, saveFile } from './ui/files.ts';
import { drawPad, padCanvas, padPoint } from './ui/pad.ts';
import { errorView, frame, loadingView, progressView, settingsView, sourcesView, todayView, type Plan } from './ui/views-tabs.ts';
import { practiceView } from './ui/views-drill.ts';
import { sessionPanel, sessionView, summaryView } from './ui/views-session.ts';
import { LANGS, langInfo, lettersName, pickExample, wordOf, writeTask, type Data, type Done, type Route, type Run, type Shell } from './ui/state.ts';

let root: HTMLElement;
let store: Store;
let d: Data | undefined;
let route: Route = { tab: 'today' };
let run: Run | undefined;
let done: Done | undefined;
/** "Learn 5 more" raises today's cap on new items. Kept in memory only: it is for this sitting. */
let moreCap = { day: '', n: 0 };
/** Listening and typing cards this session unlocked, for the summary. */
let unlocked: CardRecord[] = [];

const shell: Shell = {
  data: () => d,
  route: () => route,
  show: (focus) => show(focus),
  patch: (selector, view) => {
    const el = root.querySelector(selector);
    if (el) el.innerHTML = view.__html;
  },
  toast: (text, action) => toast(text, action),
  say: (text, o) => sayOrHelp(text, o),
  saveSettings: (patch) => saveSettings(patch),
  commit: (res) => commit(d!, res),
  sparkle: (selector, big) => sparkle(spot(selector), big),
};
const drills = makeDrills(shell);
const library = makeLibrary(shell);
const media = makeMedia(shell);

/* ---------- Loading ---------- */

export async function boot(el: HTMLElement): Promise<void> {
  root = el;
  injectSprite();
  injectSky();
  initSpeech();
  makeToast();
  listen();
  paint(loadingView('Loading…'));
  try {
    store = await openStore(undefined, () => paint(loadingView('Pareto-Lingo is open in another tab, from before an update. Close it, and this one carries on.')));
  } catch {
    paint(errorView('This browser won’t let the app keep your progress: its storage is blocked (private browsing can do this).'));
    return;
  }
  await load();
}

/** Reads settings and progress, fetches the language pack, and shows the current route. */
async function load(): Promise<void> {
  let [settings, cards, log, mine, sounds] = await Promise.all([store.settings(), store.cards(), store.log(), store.media(), store.fileIds()]);
  // Portuguese became the main language: a device from before that is switched to it, once.
  const moved = toMainLanguage(settings);
  let was: string | undefined;
  if (moved) {
    was = settings.lang !== MAIN_LANG ? settings.lang : log.at(-1)?.key.split(':')[0];
    settings = moved;
    await store.saveSettings(settings).catch(() => undefined);
  }
  let pack: Pack;
  try {
    const res = await fetch(`./packs/${settings.lang}/pack.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    pack = (await res.json()) as Pack;
  } catch {
    paint(errorView(`The ${langInfo(settings.lang).name} pack didn’t load. Check the connection, then try again.`));
    return;
  }
  const [srs, preview] = await Promise.all([makeSrs(settings.retention, true), makeSrs(settings.retention, false)]);
  const matcher = matcherFor(pack.matcher);
  d = { pack, ...indexPack(pack, matcher), settings, cards, log, srs, preview, matcher, store, media: mine.sort((a, b) => b.added - a.added), sounds: new Set(sounds) };
  const { forms, stories } = langInfo(pack.lang);
  if (!forms) d.forms = null;
  if (!stories) d.stories = null;
  // Ask the browser not to clear progress when space runs low (granted quietly, or not, by most browsers).
  navigator.storage?.persist?.().catch(() => undefined);
  route = parseHash(location.hash);
  show();
  if (was && was !== MAIN_LANG && LANGS.some((l) => l.code === was)) {
    const old = langInfo(was).name;
    toast(`${pack.name} is your main language now. Your ${old} progress is kept.`, { label: `Back to ${old}`, run: () => void switchLang(was) });
  }
}

function indexPack(pack: Pack, matcher: Data['matcher']) {
  const byId = new Map<string, Item>();
  const wordsBefore = new Map<string, number>();
  const kindIndex = new Map<string, number>();
  const kindTotal: Record<string, number> = {};
  const recorded = new Map<string, string>();
  let words = 0;
  for (const i of pack.items) {
    byId.set(i.id, i);
    kindTotal[i.kind] = (kindTotal[i.kind] ?? 0) + 1;
    kindIndex.set(i.id, kindTotal[i.kind]);
    if (i.kind === 'word') {
      words++;
      if (i.audio) recorded.set(matcher.key(i.text), i.audio);
    } else wordsBefore.set(i.id, words);
  }
  return { byId, wordsBefore, kindIndex, kindTotal, recorded };
}

/** Cards of the language in use that can be studied here (other languages' progress stays stored, untouched). */
function packCards(data: Data): CardRecord[] {
  const allow = allowCards(data);
  return [...data.cards.values()].filter((c) => {
    const item = data.byId.get(c.itemId);
    return !!item && allow(item, c.mode);
  });
}

/* ---------- Routes and drawing ---------- */

function parseHash(hash: string): Route {
  const [, name = '', rest] = /^#?([^/]*)(?:\/(.*))?$/.exec(hash) ?? [];
  let id: string | undefined;
  try {
    id = rest ? decodeURIComponent(rest) : undefined;
  } catch {
    id = undefined;
  }
  switch (name) {
    case 'practice':
    case 'progress':
      return { tab: name };
    case 'library':
      return { tab: 'library' };
    case 'words':
    case 'stories':
    case 'listen':
      return { tab: 'library', page: name };
    case 'text': // "Your own text" from before My media
      return { tab: 'library', page: 'media', id: 'add' };
    case 'grammar':
    case 'media':
      return id ? { tab: 'library', page: name, id } : { tab: 'library', page: name };
    case 'word':
    case 'story':
      return id ? { tab: 'library', page: name, id } : { tab: 'library', page: name === 'word' ? 'words' : 'stories' };
    case 'settings':
      return id === 'sources' || id === 'backup' ? { tab: 'settings', page: id } : { tab: 'settings' };
  }
  return { tab: 'today' };
}

const paint = (view: Html) => {
  root.innerHTML = view.__html;
  // Endless animations (the mascot bobbing, the button shine) start over on every redraw; starting them
  // this far into their loop keeps them moving smoothly instead.
  root.style.setProperty('--t', `${(performance.now() / 1000).toFixed(2)}s`);
};

/** The screen showing, so a new one (not the same one redrawn) gets its entrance animation. */
let shownKey = '';
const screenKey = () =>
  run ? `run:${run.s.startedAt}:${run.s.at}` : done ? 'done' : drills.active() ? drills.key() : `${JSON.stringify(route)}${route.tab === 'library' ? library.key() : ''}`;

/** Where a button is on screen, to start sparkles there after the screen changes. */
const spot = (selector: string) => root.querySelector(selector)?.getBoundingClientRect();

function render(data: Data): void {
  const now = new Date();
  if (run) paint(frame(data, route, sessionView(data, run, now), { inSession: true, right: sessionPanel(run, now) }));
  else if (done) paint(frame(data, route, summaryView(data, done), { inSession: true }));
  else if (drills.active()) paint(frame(data, route, drills.view(data), { inSession: true }));
  else paint(frame(data, route, tabPage(data, now), { inSession: library.reading() }));
}

function tabPage(data: Data, now: Date): Html {
  switch (route.tab) {
    case 'today':
      return todayView(data, plan(data, now).plan, now);
    case 'practice':
      return practiceView(data, now);
    case 'library':
      return library.view(data);
    case 'progress':
      return progressView(data, now);
    case 'settings':
      return route.page === 'sources' ? sourcesView(data) : settingsView(data, now, media.state, route.page === 'backup');
  }
}

/**
 * Draws the screen. 'screen': a new screen, so focus moves to its start (a [data-focus] element or the
 * heading). 'keep': the same screen with a value changed, so the focused control keeps focus.
 */
function show(focus: 'screen' | 'keep' = 'screen'): void {
  if (!d) return;
  const keep = focus === 'keep' ? focusedSelector() : undefined;
  render(d);
  redrawPad();
  if (route.tab === 'library' && !run && !done && !drills.active()) library.shown();
  const key = screenKey();
  if (focus === 'screen' && key !== shownKey) root.querySelector('.app')?.classList.add('enter');
  shownKey = key;
  if (focus === 'keep') {
    if (keep) root.querySelector<HTMLElement>(keep)?.focus({ preventScroll: true });
    return;
  }
  window.scrollTo(0, 0);
  (root.querySelector<HTMLElement>('[data-focus]') ?? root.querySelector<HTMLElement>('h1'))?.focus({ preventScroll: true });
  if (route.tab === 'settings' && !run && !done) {
    if (route.page === 'backup') root.querySelector('#backup')?.scrollIntoView({ block: 'center' });
    void media.load();
  }
}

/** What tells controls with the same action apart. */
const MARKS = ['lang', 'id', 'i', 'filter', 'key', 'slow'];

/** A selector that finds the focused control again after a redraw. */
function focusedSelector(): string | undefined {
  const el = document.activeElement;
  if (!(el instanceof HTMLElement) || !root.contains(el)) return undefined;
  if (el.id) return `#${CSS.escape(el.id)}`;
  if (!el.dataset.act) return undefined;
  const marks = MARKS.map((k) => (el.dataset[k] === undefined ? '' : `[data-${k}="${CSS.escape(el.dataset[k])}"]`)).join('');
  return `[data-act="${CSS.escape(el.dataset.act)}"]${marks}`;
}

/* ---------- Today ---------- */

/** Minutes above which Today also offers a five-minute session. */
const LONG_SESSION = 7;

function plan(data: Data, now: Date, limit?: number): { steps: ReturnType<typeof buildSession>; plan: Plan } {
  const h = data.settings.dayStartHour;
  const today = dayKey(now, h);
  const newPerDay = Math.max(data.settings.newPerDay, moreCap.day === today ? moreCap.n : 0);
  const steps = buildSession(data.pack.items, data.cards, now, { ...data.settings, newPerDay }, data.srs, { allow: allowCards(data), ...(limit ? { limit } : {}) });
  const { reviews, fresh } = planCounts(steps);
  const last = data.log.at(-1);
  const left = data.pack.items.filter((i) => !data.cards.has(cardKey(i.id, 'read'))).length;
  const minutes = estimateMinutes(steps, data.log);
  return {
    steps,
    plan: {
      reviews,
      fresh,
      minutes,
      moreLeft: left > 0,
      newTomorrow: Math.min(data.settings.newPerDay, left),
      streak: streak(data.log, now, h),
      studiedToday: !!last && dayKey(last.at, h) === today,
      dueTomorrow: forecast(packCards(data), now, h, 2)[1],
      ...(minutes > LONG_SESSION ? { short: Math.max(6, Math.round(300 / secondsPerCard(data.log))) } : {}),
    },
  };
}

/* ---------- Session ---------- */

const freshRun = (s: Session): Run => ({ s, revealed: false, typed: '', traced: false, strokes: [] });

/** Opens a session (or practice run) on its first card. */
function open(s: Session): void {
  stopSound();
  run = freshRun(s);
  done = undefined;
  ended = undefined;
  unlocked = [];
  undos = [];
  show();
  autoSpeak('step');
}

/** @param limit a short session: at most this many cards */
function start(limit?: number): void {
  if (!d) return;
  if (d.settings.speak) unlockSpeech(); // must happen inside the tap on iPhone
  const now = new Date();
  const { steps } = plan(d, now, limit);
  if (!steps.length) return show();
  open(startSession(steps, now.getTime(), coverage(d.pack.items, d.cards).share));
}

/**
 * Practice a past day's lesson ("day:2026-11-18"), a topic ("topic:letters") or your tricky cards. The
 * cards are tested like reviews, but nothing is saved: the schedule stays as it is.
 */
function startPractice(id: string): void {
  if (!d) return;
  if (d.settings.speak) unlockSpeech();
  const data = d;
  const usable = new Set(packCards(data).map((c) => c.key));
  const hasCard = (k: string) => usable.has(k);
  const inPack = (i: string) => data.byId.has(i);
  const hand = handwriting(data.pack.items, hasCard);
  const tricky = trickySet(data.cards.values(), inPack);
  const sets = [...pastLessons(data.log, inPack, data.settings.dayStartHour, Infinity), ...topics(data.pack.items, hasCard, lettersName(data)), ...(hand ? [hand] : []), ...(tricky ? [tricky] : [])];
  const set = sets.find((s) => s.id === id);
  // A past lesson can hold cards that can't be done here (listening ones, with no voice).
  const keys = set?.keys.filter(hasCard) ?? [];
  if (!set || !keys.length) return toast('Nothing to practice there yet.');
  const isDay = id.startsWith('day:');
  const isHand = set === hand;
  const steps = practiceSteps(keys, isDay ? Infinity : isHand ? HAND_RUN : TOPIC_RUN);
  const day = isDay ? dayLabel(set.title, new Date(), data.settings.dayStartHour) : '';
  const title = !isDay ? set.title : day === 'Today' || day === 'Yesterday' ? `${day}’s lesson` : `the lesson of ${day}`;
  const session = startSession(steps, Date.now(), coverage(data.pack.items, data.cards).share, title);
  if (isHand) session.hand = true;
  open(session);
}

function learnMore(): void {
  if (!d) return;
  const now = new Date();
  const h = d.settings.dayStartHour;
  moreCap = { day: dayKey(now, h), n: newToday(packCards(d), now, h) + 5 };
  start();
}

/** Moves to the next step, or to the summary when the session is over. */
function advance(): void {
  if (!run) return;
  run = freshRun(run.s);
  if (isOver(run.s)) return finish();
  show();
  autoSpeak('step');
}

/** Back one step. Going back over a graded card takes the grade back too, so it can be answered again. */
function back(): void {
  if (!run || !canGoBack(run.s)) return;
  undoStep(run.s);
  run = freshRun(run.s);
  show();
}

/** Takes one step of a session back, with its grade (cards, review history, and the database). */
function undoStep(s: Session): void {
  const u = stepBack(s)?.graded ? undos.pop() : undefined;
  if (!u) return;
  u.undo();
  unlocked.splice(unlocked.length - u.unlocked, u.unlocked);
}

/**
 * Restarts the lesson from its first card, taking back every answer given in it. Works mid-session and
 * from its summary (until you leave the summary). Earlier sessions are never touched.
 */
function restart(): void {
  const s = run?.s ?? ended;
  if (!d || !s || !canGoBack(s)) return;
  if (!s.practice && !confirm('Restart this lesson? Your answers in it are taken back, and it starts again from the first card.')) return;
  s.dropped = undefined; // listening cards come back too
  while (canGoBack(s)) undoStep(s);
  s.startedAt = Date.now();
  ended = undefined;
  done = undefined;
  run = freshRun(s);
  show();
  autoSpeak('step');
}

function next(): void {
  if (!run || currentStep(run.s)?.kind !== 'intro') return;
  sparkle(spot('[data-act="next"]'));
  introSeen(run.s);
  advance();
}

/** "I know this" on a new item: it's marked as known, and the next new one takes its place. */
function known(): void {
  const step = run && currentStep(run.s);
  const item = step && d?.byId.get(step.itemId);
  if (!d || !run || !item || step?.kind !== 'intro') return;
  sparkle(spot('[data-act="known"]'));
  undos.push({ undo: commit(d, skipKnown(d.srs, d.cards, item, new Date(), d.settings.dayStartHour)), unlocked: 0 });
  const here = new Set(run.s.steps.map((x) => x.itemId));
  introKnown(run.s, newItems(d.pack.items, d.cards, d.settings.next).find((i) => !here.has(i.id))?.id);
  advance();
}

/** "Can't listen now": leaves the rest of the listening cards out of this session. */
function noListening(): void {
  if (!run) return;
  stopSound();
  dropMode(run.s, 'listen');
  if (!run.s.practice) toast('Listening cards are left out for now. They stay due.');
  advance();
}

function reveal(): void {
  if (run?.s.hand) return handNext();
  const step = run && currentStep(run.s);
  if (!run || step?.kind !== 'test' || step.mode === 'write' || run.revealed) return;
  run.revealed = true;
  show();
  autoSpeak('reveal');
}

/* ---------- Handwriting ---------- */

/** Handwriting: from tracing to writing from memory (a clean pad), then to comparing (the letter laid over). */
function handNext(): void {
  const step = run && currentStep(run.s);
  if (!run?.s.hand || step?.kind !== 'test' || run.revealed) return;
  if (!run.traced) {
    run.traced = true;
    run.strokes = [];
  } else {
    if (!run.strokes.length) return toast('Write the letter on the pad first.');
    run.revealed = true;
  }
  show();
}

function padClear(): void {
  if (!run || run.revealed) return;
  run.strokes = [];
  redrawPad();
}

function redrawPad(): void {
  const c = padCanvas(root);
  if (c && run) drawPad(c, run.strokes);
}

/** The pointer drawing on the pad right now. */
let pen: { id: number; c: HTMLCanvasElement } | undefined;
let penFrame = 0;

function penDown(e: PointerEvent): void {
  const c = e.target;
  if (!(c instanceof HTMLCanvasElement) || !c.matches('[data-pad]') || !run || run.revealed) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  e.preventDefault();
  c.setPointerCapture?.(e.pointerId);
  pen = { id: e.pointerId, c };
  run.strokes.push([padPoint(c, e)]);
  redrawPad();
}

function penMove(e: PointerEvent): void {
  if (!pen || e.pointerId !== pen.id || !run) return;
  const stroke = run.strokes.at(-1);
  if (!stroke) return;
  for (const p of e.getCoalescedEvents?.() ?? [e]) stroke.push(padPoint(pen.c, p));
  if (!penFrame) penFrame = requestAnimationFrame(() => ((penFrame = 0), redrawPad()));
}

const penUp = (e: PointerEvent) => {
  if (pen && e.pointerId === pen.id) pen = undefined;
};

/* ---------- Grades ---------- */

/** How to take back each grade of this session, and how many cards it unlocked. */
let undos: { undo: () => void; unlocked: number }[] = [];
/** The session the summary is showing, kept so it can still be restarted from there. */
let ended: Session | undefined;
/** Database writes run one after another, so an undo never lands before the save it undoes. */
let writes: Promise<unknown> = Promise.resolve();

/** Keeps a grade: on screen at once, in the database right after. Returns how to take it back. */
function commit(data: Data, res: Graded): () => void {
  const { cards, log, store } = data;
  const before = res.save.map((c): [string, CardRecord | undefined] => [c.key, cards.get(c.key)]);
  for (const c of res.save) cards.set(c.key, c);
  log.push(res.entry);
  const saved = writes.then(() => store.saveGrade(res)).catch(() => {
    toast('That review couldn’t be saved on this device.');
    return undefined;
  });
  writes = saved;
  return () => {
    for (const [k, c] of before) {
      if (c) cards.set(k, c);
      else cards.delete(k);
    }
    const i = log.lastIndexOf(res.entry);
    if (i >= 0) log.splice(i, 1);
    const restore = before.flatMap(([, c]) => (c ? [c] : []));
    const remove = before.flatMap(([k, c]) => (c ? [] : [k]));
    writes = writes
      .then(() => saved)
      .then((id) => store.undoGrade(restore, remove, id))
      .catch(() => toast('Going back couldn’t be saved on this device.'));
  };
}

function grade(g: Grade): void {
  const step = run && currentStep(run.s);
  if (!d || !run || step?.kind !== 'test') return;
  if (step.mode === 'write' ? !run.verdict : !run.revealed) return; // grade only once the answer shows
  const item = d.byId.get(step.itemId);
  if (!item) return;
  // Sparkles for "Got it" and "Easy" (a typed answer already had its sparkles when it was checked).
  if (g >= 3 && !(step.mode === 'write' && run.verdict === 'right')) sparkle(spot(`[data-act="grade"][data-g="${g}"]`) ?? spot('[data-act="override"]'), g === 4);
  const res = gradeCard(d.srs, d.cards, item, step.mode, g, new Date(), d.settings.dayStartHour, allowCards(d));
  // Practice: the session still sends a missed card round again, but the grade isn't kept.
  if (!run.s.practice) {
    undos.push({ undo: commit(d, res), unlocked: res.unlocked.length });
    unlocked.push(...res.unlocked);
  }
  testGraded(run.s, res);
  advance();
}

/** Typing test: checks the typed word (or, giving up, shows the answer). */
function check(giveUp = false): void {
  const step = run && currentStep(run.s);
  if (!d || !run || step?.kind !== 'test' || step.mode !== 'write') return;
  if (run.verdict) return cont();
  const item = d.byId.get(step.itemId);
  if (!item) return;
  const input = root.querySelector<HTMLInputElement>('#answer');
  const typed = giveUp ? '' : (input?.value ?? run.typed);
  if (!giveUp && !typed.trim()) return input?.focus(); // an empty Enter is not a wrong answer
  const { accepted } = writeTask(item, d.cards.get(cardKey(item.id, 'write')));
  const dictionary = wordOf(item);
  const m = d.matcher;
  run.typed = typed;
  run.verdict = checkAnswer(m, typed, accepted, [dictionary]);
  run.dictForm = run.verdict === 'close' && m.key(typed) === m.key(dictionary);
  run.marksOff = run.verdict === 'close' && !run.dictForm && !!m.marks && !!m.loose && accepted.some((a) => m.loose!(a) === m.loose!(typed));
  show();
  if (run.verdict === 'right') sparkle(spot('.feedback'), true);
  autoSpeak('check');
}

const cont = () => {
  if (run?.verdict) grade(VERDICT_GRADE[run.verdict]);
};

const NOUNS: Record<string, [string, string]> = {
  word: ['word', 'words'],
  letter: ['letter', 'letters'],
  sound: ['sound', 'sounds'],
  grammar: ['pattern', 'patterns'],
  mixed: ['item', 'items'],
};

function finish(): void {
  if (!d || !run) return;
  stopSound();
  const s = run.s;
  run = undefined;
  if (!s.first.size && !s.known) return show(); // ended before grading anything: nothing was saved
  ended = s;
  const now = new Date();
  const h = d.settings.dayStartHour;
  const letter = lettersName(d) === 'Alphabet' ? 'letter' : 'sound';
  const learned = testedNew(s).map((id) => d!.byId.get(id)?.kind ?? 'mixed').map((k) => (k === 'letter' ? letter : k));
  const kinds = new Set(learned);
  const [one, many] = NOUNS[kinds.size === 1 ? learned[0] : kinds.size ? 'mixed' : 'word'];
  done = {
    summary: summarize(s, now.getTime()),
    coverageBefore: s.coverageBefore,
    coverageAfter: coverage(d.pack.items, d.cards).share,
    streak: streak(d.log, now, h),
    dueTomorrow: forecast(packCards(d), now, h, 2)[1],
    newWhat: learned.length === 1 ? one : many,
    unlocked,
    ...(s.practice ? { practice: s.practice } : {}),
  };
  show();
  confetti(s.practice ? 90 : 160);
}

/** Leaves whatever is being studied, without its summary. */
function leave(): void {
  stopSound();
  run = undefined;
  done = undefined;
  ended = undefined;
  drills.close();
}

/** Leaves the session or summary for a tab: Today, or Practice. */
function home(to: 'today' | 'practice' = 'today'): void {
  leave();
  const hash = `#${to}`;
  if ((location.hash || '#today') !== hash) {
    location.hash = hash; // hashchange draws the tab
    return;
  }
  route = { tab: to };
  show();
}

/* ---------- Read aloud ---------- */

function sayOrHelp(text: string, { slow = false, quiet = false }: { slow?: boolean; quiet?: boolean } = {}): void {
  if (!d || !text || say(d, text, slow) || quiet) return;
  // Stays up 15 s (it has a button), long enough to read the steps.
  toast(`No ${d.pack.name} voice on this device yet. ${voiceSteps(d.pack.name)}`, { label: 'OK', run: () => undefined });
}

/** Plays a recording that belongs to a letter (its name). */
const play = (src: string, o: { slow?: boolean; quiet?: boolean } = {}) =>
  playFile(src, { slow: o.slow, onFail: () => o.quiet || toast('That recording couldn’t play.') });

/** What read aloud says on the current session screen; never something that gives the answer away. */
function readAloudText(): string | undefined {
  const step = run && currentStep(run.s);
  const item = step && d?.byId.get(step.itemId);
  if (!d || !run || !step || !item) return undefined;
  const card = step.kind === 'test' ? d.cards.get(cardKey(item.id, step.mode)) : undefined;
  if (step.kind === 'test' && step.mode === 'write') return run.verdict ? writeTask(item, card).ex?.text : undefined;
  if (item.kind === 'letter') return step.kind === 'intro' || run.revealed ? item.examples[0]?.text : undefined;
  if (item.kind === 'grammar') return (step.kind === 'intro' ? item.examples[0] : pickExample(item, card))?.text;
  return wordOf(item);
}

/** Plays the current card again: a letter's recorded name, else its text. */
function replay(slow: boolean): void {
  const step = run && currentStep(run.s);
  const item = step && d?.byId.get(step.itemId);
  if (item?.kind === 'letter' && item.audio && (step?.kind === 'intro' || run!.revealed || run!.s.hand)) return play(item.audio, { slow });
  const text = readAloudText();
  if (text) sayOrHelp(text, { slow });
}

/**
 * With read aloud on: new words and letters, a word's reading or listening test, and the sentence after a
 * typing check.
 */
function autoSpeak(on: 'step' | 'reveal' | 'check'): void {
  const step = run && currentStep(run.s);
  const item = step && d?.byId.get(step.itemId);
  if (!d?.settings.speak || !step || !item) return;
  if (run!.s.hand) {
    // Handwriting: the letter's recorded name as each letter comes up.
    if (on === 'step' && item.audio) play(item.audio, { quiet: true });
    return;
  }
  const now =
    on === 'check' ||
    (on === 'reveal' && item.kind === 'letter') ||
    (on === 'step' && item.kind !== 'grammar' && (step.kind === 'intro' || (step.mode !== 'write' && item.kind === 'word')));
  // Letters play their recorded name; other items are read by a recording or the device voice.
  if (now && item.kind === 'letter' && item.audio && (step.kind === 'intro' || run!.revealed)) return play(item.audio, { quiet: true });
  const text = now ? readAloudText() : undefined;
  if (text) sayOrHelp(text, { quiet: true });
}

/* ---------- Settings and backup ---------- */

async function saveSettings(patch: Partial<Settings>): Promise<void> {
  if (!d) return;
  d.settings = { ...d.settings, ...patch };
  show('keep');
  try {
    await d.store.saveSettings(d.settings);
  } catch {
    toast('That setting couldn’t be saved on this device.');
  }
}

async function switchLang(code: string): Promise<void> {
  if (!d || code === d.pack.lang || !LANGS.some((l) => l.code === code)) return;
  leave();
  await store.saveSettings({ ...d.settings, lang: code });
  paint(loadingView(`Loading ${langInfo(code).name}…`));
  await load();
}

async function exportProgress(): Promise<void> {
  if (!d) return;
  const now = new Date();
  const name = backupName(now);
  if (!(await saveFile(name, JSON.stringify(makeBackup(d.settings, d.cards.values(), d.log, now, d.media))))) return;
  toast(`Saved ${name}`);
  await saveSettings({ lastBackup: now.getTime() }); // ends the reminder until new answers are a week old
}

async function importProgress(): Promise<void> {
  if (!d) return;
  const text = await openFile();
  if (text === undefined) return;
  let b: Backup;
  try {
    b = readBackup(text);
  } catch (e) {
    toast((e as Error).message);
    return;
  }
  const at = new Date(b.exportedAt);
  const from = Number.isNaN(at.getTime()) ? '' : ` from ${ymd(at)}`;
  const ok = confirm(
    `Replace all progress on this device with the backup${from}? It has ${count(b.cards.length, 'card')} and ${count(b.log.length, 'review')}. This can’t be undone.${b.media.length ? ` Its ${count(b.media.length, 'song or show', 'songs and shows')} are added to yours, without their files.` : ''}`,
  );
  if (!ok) return;
  // A backup from before the main language changed opens in the new one, like the devices themselves did.
  const settings = toMainLanguage(b.settings) ?? b.settings;
  try {
    // The imported progress is exactly what that file holds, so it counts as backed up from then.
    await store.restore({ ...b, settings: Number.isNaN(at.getTime()) ? settings : { ...settings, lastBackup: at.getTime() } });
  } catch {
    toast('The backup couldn’t be written to this device’s storage. Nothing was changed.');
    return;
  }
  leave();
  await load();
  toast('Progress imported.');
}

/* ---------- Toast ---------- */

let toastEl: HTMLElement | undefined;
let toastTimer: ReturnType<typeof setTimeout> | undefined;

function makeToast(): void {
  toastEl = document.createElement('div');
  toastEl.className = 'toast';
  toastEl.setAttribute('role', 'status');
  toastEl.hidden = true;
  document.body.append(toastEl);
}

const hideToast = () => {
  if (toastEl) toastEl.hidden = true;
};

/** A short message at the bottom; with an action, a button too (and it stays longer). An empty one clears it. */
export function toast(text: string, action?: { label: string; run: () => void }): void {
  if (!toastEl) return;
  if (!text) return hideToast();
  const msg = document.createElement('span');
  msg.textContent = text;
  toastEl.replaceChildren(msg);
  if (action) {
    const b = document.createElement('button');
    b.textContent = action.label;
    b.addEventListener('click', () => {
      hideToast();
      action.run();
    });
    toastEl.append(b);
  }
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, action ? 15_000 : 4_000);
}

/* ---------- Events ---------- */

const isField = (el: Element | null) => !!el?.matches('input, select, textarea');

function listen(): void {
  root.addEventListener('click', onClick);
  root.addEventListener('change', (e) => {
    const t = e.target as HTMLSelectElement;
    if (t.dataset.change === 'day-start') void saveSettings({ dayStartHour: Number(t.value) });
    if (t.dataset.change === 'lang') void switchLang(t.value);
    if (t.dataset.change === 'note') library.saveNote(t.dataset.id ?? '', t.value);
  });
  root.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.id === 'answer') {
      if (run) run.typed = t.value;
      else drills.typed(t.value);
    }
    if (t.id === 'q') library.search(t.value);
    if (t.id === 'song-name' || t.id === 'song-words') library.typed(t.id, t.value);
    if (t.matches('.seek')) library.seek(Number(t.value));
  });
  root.addEventListener('submit', (e) => {
    const form = (e.target as HTMLElement).dataset.form;
    if (!form) return;
    e.preventDefault();
    if (form === 'answer') check();
    else if (form === 'drill') drills.submit();
  });
  // Tapping an accent key must not take the focus (and the keyboard) away from the field.
  root.addEventListener('mousedown', (e) => {
    if ((e.target as Element).closest('.accents')) e.preventDefault();
  });
  document.addEventListener('keydown', onKey);
  root.addEventListener('pointerdown', penDown);
  root.addEventListener('pointermove', penMove);
  root.addEventListener('pointerup', penUp);
  root.addEventListener('pointercancel', penUp);
  addEventListener('resize', redrawPad);
  addEventListener('hashchange', () => {
    leave();
    route = parseHash(location.hash);
    library.left();
    show();
  });
  // Back in the app after a while (the study day may have turned over): refresh the numbers.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !run && !done && !drills.active() && !library.playing() && !isField(document.activeElement)) show('keep');
  });
}

function onClick(e: MouseEvent): void {
  const t = e.target as Element;
  // Tapping the mascot: it hops, and hearts float up. Just for fun.
  const pet = t.closest('svg.mascot');
  if (pet && root.contains(pet)) {
    hearts(pet.getBoundingClientRect());
    pet.classList.remove('boing');
    void pet.getBoundingClientRect(); // restarts the hop
    pet.classList.add('boing');
  }
  const link = t.closest<HTMLAnchorElement>('a[href^="#"]');
  if (link && root.contains(link)) {
    // A link to the address already showing fires no hashchange: leave the session here instead.
    if ((run || done || drills.active()) && link.getAttribute('href') === (location.hash || '#today')) {
      e.preventDefault();
      leave();
      show();
    }
    return;
  }
  const el = t.closest<HTMLElement>('[data-act]');
  if (el && root.contains(el)) act(el.dataset.act ?? '', el);
}

/** Types a letter into the answer field, where the cursor is. */
function typeAccent(ch: string): void {
  const f = root.querySelector<HTMLInputElement>('#answer');
  if (!f || f.readOnly) return;
  f.focus();
  f.setRangeText(ch, f.selectionStart ?? f.value.length, f.selectionEnd ?? f.value.length, 'end');
  f.dispatchEvent(new Event('input', { bubbles: true }));
}

const TOGGLES = ['speak', 'listenCards', 'typeCards'] as const;

function act(name: string, el: HTMLElement): void {
  const s = d?.settings;
  switch (name) {
    case 'start':
      return start(Number(el.dataset.limit) || undefined);
    case 'more':
      return learnMore();
    case 'practice':
      return startPractice(el.dataset.set ?? '');
    case 'next':
      return next();
    case 'known':
      return known();
    case 'no-listen':
      return noListening();
    case 'reveal':
      return reveal();
    case 'grade': {
      const g = Number(el.dataset.g);
      if (g >= 1 && g <= 4) grade(g as Grade);
      return;
    }
    case 'giveup':
      return check(true);
    case 'continue':
      return cont();
    case 'override':
      return grade(GOOD);
    case 'speak': {
      const text = el.dataset.say ?? '';
      return sayOrHelp(text, { slow: el.dataset.slow === '1' || slowNow(text) });
    }
    case 'play': {
      const src = el.dataset.src ?? '';
      return play(src, { slow: slowNow(src) });
    }
    case 'accent':
      return typeAccent(el.dataset.ch ?? '');
    case 'hand-next':
      return handNext();
    case 'pad-clear':
      return padClear();
    case 'back':
      return back();
    case 'restart':
      return restart();
    case 'end':
      return finish();
    case 'home':
      return home(el.dataset.to === 'practice' ? 'practice' : 'today');
    case 'lang':
      return void switchLang(el.dataset.lang ?? '');
    case 'new-dec':
      if (s) void saveSettings({ newPerDay: Math.max(0, s.newPerDay - 1) });
      return;
    case 'new-inc':
      if (s) void saveSettings({ newPerDay: Math.min(50, s.newPerDay + 1) });
      return;
    case 'toggle': {
      const key = TOGGLES.find((k) => k === el.dataset.key);
      if (s && key) void saveSettings({ [key]: !s[key] });
      return;
    }
    case 'export':
      return void exportProgress();
    case 'import':
      return void importProgress();
    case 'reload':
      return location.reload();
  }
  if (!drills.act(name, el) && !library.act(name, el)) media.act(name);
}

const isEnter = (e: KeyboardEvent) => e.key === 'Enter';
const isGo = (e: KeyboardEvent) => e.key === 'Enter' || e.key === ' ';

/**
 * Keys in a session: Space/Enter next or show answer, K I know this, 1–4 grade, Enter continue, R read
 * aloud, S slowly, Esc end. On any tab, / opens the search. Drills and stories have their own.
 */
function onKey(e: KeyboardEvent): void {
  if (!d || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  const t = e.target as HTMLElement;
  const field = isField(t);
  const control = field || t.matches('button, a[href], [role="switch"], summary');
  if (done) {
    if (e.key === 'Escape' || (isEnter(e) && !control)) {
      e.preventDefault();
      home();
    }
    return;
  }
  if (drills.active()) return drills.onKey(e, field, control);
  const step = run && currentStep(run.s);
  if (!run || !step) {
    if (field) return;
    if (e.key === '/') {
      e.preventDefault();
      if (location.hash !== '#library') location.hash = '#library';
      // The page is drawn once the address has changed.
      setTimeout(() => root.querySelector<HTMLInputElement>('#q')?.focus(), 50);
      return;
    }
    return library.onKey(e, control);
  }
  if (e.key === 'Escape') {
    e.preventDefault();
    return finish();
  }
  if (field) return; // typing an answer: Enter submits the form, Backspace deletes
  if (e.key === 'Backspace') {
    e.preventDefault();
    return back();
  }
  const k = e.key.toLowerCase();
  if (k === 'r' || k === 's') {
    e.preventDefault();
    return replay(k === 's');
  }
  if (control && isGo(e)) return; // the focused button handles its own Enter and Space
  if (step.kind === 'intro') {
    if (isGo(e)) {
      e.preventDefault();
      next();
    } else if (k === 'k') {
      e.preventDefault();
      known();
    }
    return;
  }
  if (step.mode !== 'write' && !run.revealed && isGo(e)) {
    e.preventDefault();
    reveal();
  } else if (step.mode !== 'write' && run.revealed && /^[1-4]$/.test(e.key)) {
    e.preventDefault();
    grade(Number(e.key) as Grade);
  } else if (step.mode === 'write' && run.verdict && isEnter(e)) {
    e.preventDefault();
    cont();
  }
}
