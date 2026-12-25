// The screens of "My media", your own songs and shows: the shelf, adding one, what to learn before you
// listen, tapping along to give each line its time, and the player. src/songs.ts runs them.
import { endOf, isTimed, knownAfter, needs, parseWords, READY, tally, toReady, type Line, type MediaItem, type MediaKind, type Needs, type Tally } from '../core/lyrics.ts';
import { readText, type Piece } from '../core/reader.ts';
import { LISTEN } from '../content/listen.ts';
import { html, raw, type Html } from './html.ts';
import { icon, mascot } from './icons.ts';
import { count, megabytes } from './format.ts';
import { backLink } from './parts.ts';
import { canHear, soundOf } from './audio.ts';
import { LEGEND, peekView, sure, tapWord, waiting } from './views-library.ts';
import { myMedia, wordOf, type Data, type Draft, type LibraryState, type SongsState } from './state.ts';

/** Words shown and learned at a time. */
export const KEY_WORDS = 10;

/* ---------- What the numbers come from ---------- */

/** Counting a whole episode takes a while, so it is done once for each set of lines. */
const tallies = new WeakMap<readonly Line[], Tally>();

export function tallyOf(d: Data, item: MediaItem): Tally | undefined {
  if (!d.forms) return undefined;
  let t = tallies.get(item.lines);
  if (!t) tallies.set(item.lines, (t = tally(item.lines, d.forms, d.matcher)));
  return t;
}

export function needsOf(d: Data, item: MediaItem): Needs | undefined {
  const t = tallyOf(d, item);
  return t && needs(t, d.cards, (id) => d.byId.get(id)?.rank ?? 1e9);
}

export const allWords = (item: MediaItem): string => item.lines.map((l) => l.text).join('\n');

/** Its sound or video can be played here. */
export const hasSound = (d: Data, item: MediaItem) => d.sounds.has(item.id);

/* ---------- The pictures ---------- */

const HUES = ['var(--g1)', 'var(--g2)', 'var(--g3)', '#FFD79A', '#A8E6CF'];
/** Each one keeps its colour. */
const hue = (id: string) => HUES[[...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) % HUES.length];

const rim = (share: number, shape: string) =>
  share > 0 ? `<${shape} pathLength="100" fill="none" stroke="url(#g-ring)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${Math.min(100, share * 100).toFixed(1)} 100"/>` : '';

/** A song is a record: its rim fills with the share of its words you know. */
const disc = (share: number, color: string, w: number) => `<svg class="disc" width="${w}" height="${w}" viewBox="0 0 120 120" aria-hidden="true" focusable="false">
  <circle cx="60" cy="60" r="55" fill="none" stroke="var(--track)" stroke-width="8"/>${rim(share, 'circle cx="60" cy="60" r="55" transform="rotate(-90 60 60)"')}
  <g class="spin"><circle cx="60" cy="60" r="47" fill="var(--vinyl)"/><g fill="none" stroke="var(--groove)"><circle cx="60" cy="60" r="41"/><circle cx="60" cy="60" r="35"/><circle cx="60" cy="60" r="29"/></g>
  <path d="M60 13a47 47 0 0 1 33 14L78 42a26 26 0 0 0-18-8z" fill="#fff" opacity=".22"/><circle cx="60" cy="60" r="21" fill="${color}"/><path d="M51 57q3-4 6 0M63 57q3-4 6 0M57 64q3 3 5 0" stroke="#3B3350" stroke-width="2" fill="none" stroke-linecap="round"/></g></svg>`;

/** A show is a small TV: its frame fills the same way. */
const tv = (share: number, color: string, w: number) => `<svg class="disc" width="${w}" height="${w}" viewBox="0 0 120 120" aria-hidden="true" focusable="false">
  <path d="M60 24C52 12 40 12 36 18c8 7 18 8 24 6zM60 24c8-12 20-12 24-6-8 7-18 8-24 6z" fill="var(--leaf)"/>
  <rect x="7" y="27" width="106" height="78" rx="22" fill="var(--vinyl)" stroke="var(--track)" stroke-width="8"/>${rim(share, 'rect x="7" y="27" width="106" height="78" rx="22"')}
  <rect x="18" y="38" width="84" height="56" rx="13" fill="${color}"/><path d="M18 82q14-16 28-6t26-8 30 8v5a13 13 0 0 1-13 13H31a13 13 0 0 1-13-13z" fill="#fff" opacity=".75"/><circle cx="84" cy="54" r="7" fill="#FFF6D8"/>
  <path d="M34 108l-5 8M86 108l5 8" stroke="var(--vinyl)" stroke-width="5" stroke-linecap="round"/></svg>`;

export const art = (item: Pick<MediaItem, 'id' | 'kind'>, share: number, w: number): Html => raw((item.kind === 'show' ? tv : disc)(share, hue(item.id), w));

/* ---------- The shelf ---------- */

/** "60% · 6 words to go", "92% · ready". */
export function standingLine(x: Needs): string {
  const left = toReady(x);
  const enough = knownAfter(x, left) >= READY;
  return `${sure(knownAfter(x))} · ${!left ? (enough ? 'ready' : 'the rest is rare') : `${count(left, 'word')} to go`}`;
}

const whatsHere = (d: Data, item: MediaItem) =>
  hasSound(d, item) ? `${item.kind} on this device` : item.file ? 'its file isn’t on this device' : item.kind === 'show' ? 'subtitles only' : 'words only';

const FILTERS: { id: SongsState['filter']; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'song', label: 'Songs' },
  { id: 'show', label: 'Shows' },
];

function ideas(d: Data): Html {
  const list = LISTEN[d.pack.lang];
  return list
    ? html`<a class="ideas" href="#listen">${icon('music')}<span><b>Need ideas?</b> ${list.songs.length} songs and ${list.watch.length} shows picked for learners</span>${icon('chev', 'chev')}</a>`
    : html``;
}

export function shelfView(d: Data, s: SongsState): Html {
  const back = backLink('#library', 'Library');
  if (!d.matcher.spaced || d.forms === null) return html`<div class="view">${back}<h1 class="large" tabindex="-1">My media</h1><p class="notice">Your own songs and shows don’t work for ${d.pack.name} yet.</p>${ideas(d)}</div>`;
  const all = myMedia(d);
  if (!all.length) {
    return html`<div class="view">${back}
      <h1 class="large" tabindex="-1">My media</h1>
      <div class="center first"><span class="perch">${mascot('happy', 150)}</span><h2 class="gtitle">What’s your song?</h2><p class="sub">Add a song you love. You’ll learn its most repeated words first, then hear them everywhere in it.</p></div>
      <a class="btn primary" href="#media/add">Add a song or show</a>
      ${LISTEN[d.pack.lang] ? html`<a class="btn soft" href="#listen">${icon('music')}Show me ideas</a>` : ''}
    </div>`;
  }
  const kinds = new Set(all.map((x) => x.kind));
  const list = all.filter((x) => s.filter === 'all' || x.kind === s.filter);
  return html`<div class="view">${back}
    <div class="head-row"><h1 class="large" tabindex="-1">My media</h1><a class="pill" href="#media/add">+ Add</a></div>
    ${kinds.size > 1 || s.filter !== 'all'
      ? html`<div class="chips filters" role="group" aria-label="Show">${FILTERS.map((f) => html`<button class="chip${s.filter === f.id ? ' on' : ''}" data-act="song-filter" data-filter="${f.id}" aria-pressed="${s.filter === f.id}">${f.label}</button>`)}</div>`
      : ''}
    <div class="shelf">${list.map((x) => {
      const n = needsOf(d, x);
      return html`<a class="perchitem" href="#media/${x.id}"><span class="oncloud">${art(x, n ? knownAfter(n) : 0, 118)}</span><b lang="${x.lang}">${x.title}</b><span class="by">${whatsHere(d, x)}</span><span class="know">${n ? standingLine(n) : '…'}</span></a>`;
    })}</div>
    ${list.length ? '' : html`<p class="notice">No ${s.filter === 'show' ? 'shows' : 'songs'} yet.</p>`}
    ${ideas(d)}
  </div>`;
}

/* ---------- Adding and changing ---------- */

const attachRow = (act: string, ic: 'music' | 'up', title: string, what: string) =>
  html`<button type="button" class="li attach" data-act="${act}">${icon(ic)}<span class="pk"><b>${title}</b><span class="by">${what}</span></span>${icon('chev', 'chev')}</button>`;

/** The files chosen so far; when changing, also the sound it has. */
function chosen(d: Data, dr: Draft, item?: MediaItem): Html {
  const row = (ic: 'music' | 'text', name: string, what: string, end: unknown = '') =>
    html`<div class="li"><span class="ic done">${icon(ic)}</span><span class="pk"><b class="fname">${name}</b><span class="by">${what}</span></span>${end}</div>`;
  const timed = (list: readonly Line[]) => `${count(list.length, 'line')}${isTimed(list) ? ' with times' : ''}`;
  const old = item && !dr.noSound && d.sounds.has(item.id) ? item.file : undefined;
  const sound = dr.sound ? { name: dr.sound.file.name, size: dr.sound.file.size, video: dr.sound.video } : old;
  if (!sound && !dr.wordsName && !dr.en) return html``;
  return html`<div class="list">
    ${sound ? row('music', sound.name, `${sound.video ? 'video' : 'sound'} · ${megabytes(sound.size)}`, html`<button type="button" class="mini-btn" data-act="song-nosound">Take out</button>`) : ''}
    ${dr.wordsName ? row('text', dr.wordsName, `words · ${timed(parseWords(dr.text).lines)}`) : ''}
    ${dr.en ? row('text', dr.en.name, `English · ${timed(dr.en.lines)}`) : ''}
  </div>`;
}

const wordsField = (d: Data, dr: Draft, hint = '') =>
  html`<label class="lab" for="song-words">Words in ${d.pack.name}${hint ? html`<span class="by">${hint}</span>` : ''}</label>
    <textarea id="song-words" class="field" rows="7" lang="${d.pack.lang}" spellcheck="false" placeholder="…">${dr.text}</textarea>`;

/** Pasting: the words, and the song file if you have it. */
const pastePart = (d: Data, dr: Draft) =>
  html`${wordsField(d, dr)}${dr.sound ? '' : attachRow('song-sound', 'music', 'Add the song file', 'optional: mp3, m4a or mp4, so you can replay a line')}${chosen(d, dr)}`;

const filesPart = (d: Data, dr: Draft) =>
  html`${attachRow('song-files', 'up', dr.sound || dr.wordsName ? 'Choose more files' : 'Choose files', 'a song or an episode, and its words: .lrc, .srt or .vtt. You can pick several at once.')}
    ${chosen(d, dr)}
    ${dr.sound && !dr.wordsName ? wordsField(d, dr, 'No words came with it, so paste them here.') : ''}`;

const changePart = (d: Data, dr: Draft, item: MediaItem) =>
  html`${wordsField(d, dr)}${attachRow('song-files', 'up', 'Add or replace files', 'sound or video, words with times (.lrc, .srt, .vtt), English subtitles')}${chosen(d, dr, item)}`;

export function editView(d: Data, dr: Draft, item?: MediaItem): Html {
  if (!d.matcher.spaced || d.forms === null) return shelfView(d, { filter: 'all' } as SongsState);
  const way = (id: Draft['way'], ic: 'text' | 'up', title: string, sub: string) =>
    html`<button type="button" class="way${dr.way === id ? ' on' : ''}" data-act="song-way" data-id="${id}" aria-pressed="${dr.way === id}">${icon(ic)}<b>${title}</b><span>${sub}</span></button>`;
  const kind = (id: MediaKind, label: string) => html`<button type="button" class="chip${dr.kind === id ? ' on' : ''}" data-act="song-kind" data-id="${id}" aria-pressed="${dr.kind === id}">${label}</button>`;
  return html`<div class="view">${item ? backLink(`#media/${item.id}`, 'Back') : backLink('#media', 'My media')}
    <h1 class="large" tabindex="-1">${item ? 'Change' : 'Add'}</h1>
    ${item ? '' : html`<div class="ways" role="group" aria-label="Where the words come from">${way('paste', 'text', 'Paste', 'lyrics or any text')}${way('files', 'up', 'Files', 'on this device')}</div>`}
    <label class="lab" for="song-name">Name</label>
    <input id="song-name" class="field" value="${dr.title}" lang="${d.pack.lang}" maxlength="120" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="next">
    ${item ? html`<div class="chips filters" role="group" aria-label="What it is">${kind('song', 'Song')}${kind('show', 'Show')}</div>` : ''}
    ${item ? changePart(d, dr, item) : dr.way === 'paste' ? pastePart(d, dr) : filesPart(d, dr)}
    <button class="btn primary" data-act="song-save"${raw(dr.busy ? ' disabled' : '')}>${dr.busy ? 'One moment…' : 'Save'}</button>
    ${item && hasSound(d, item) && isTimed(item.lines) ? html`<a class="btn soft" href="#media/${item.id}/tap">${icon('music')}Tap along again</a>` : ''}
    ${item ? html`<button class="link" data-act="song-delete">Delete it</button>` : ''}
    <p class="foot">Stays on this device. Nothing is uploaded.</p>
  </div>`;
}

/* ---------- Before you listen ---------- */

/** Bubble sizes in rem: across, and the largest its word is written. */
const BUBBLES = [
  { d: 4.6, f: 0.95 },
  { d: 4.9, f: 1.02 },
  { d: 6.5, f: 1.4 },
  { d: 7.6, f: 1.75 },
];

/** Bigger for a word it repeats more; grown when a long word needs the room. */
function bubble(d: Data, id: string, n: number, most: number, learning: boolean, on: boolean): Html {
  const item = d.byId.get(id)!;
  const text = wordOf(item);
  const long = [...text].length * 0.56;
  let k = most < 2 ? 1 : n === most ? 3 : n / most >= 0.5 ? 2 : n > 1 ? 1 : 0;
  while (k < 3 && (BUBBLES[k].d * 0.84) / long < 0.85) k++;
  const { d: across, f } = BUBBLES[k];
  const size = Math.max(0.75, Math.min(f, (across * 0.84) / long));
  return html`<button class="bub${learning ? ' learning' : ''}${on ? ' on' : ''}" data-act="song-word" data-id="${id}" style="--d:${across}rem;--f:${size.toFixed(2)}rem"><b lang="${d.pack.lang}">${text}</b><span>${item.gloss[0]?.split(',')[0] ?? ''}</span><span class="sr-only">, ${count(n, 'time')}${learning ? ', learning' : ''}</span></button>`;
}

/** The words the button teaches: the shown ones without a card, not in line yet. */
export const toLearn = (d: Data, x: Needs): string[] => x.keys.slice(0, KEY_WORDS).flatMap((k) => (k.learning || d.settings.next?.includes(k.id) ? [] : [k.id]));

export function songView(d: Data, item: MediaItem, peek: LibraryState): Html {
  const back = backLink('#media', 'My media');
  const x = needsOf(d, item);
  if (!x) return waiting(back);
  const top = x.keys.slice(0, KEY_WORDS);
  const all = x.keys.length;
  const learn = toLearn(d, x);
  const sound = hasSound(d, item);
  const most = top[0]?.n ?? 0;
  const inLine = top.some((k) => !k.learning && d.settings.next?.includes(k.id));
  const t = tallyOf(d, item)!;
  // Hardly any of it is in the pack: likely another language.
  const foreign = t.words >= 12 && t.rare > t.words * 0.4;
  const listen = html`<button class="btn ${learn.length ? 'soft' : 'primary'}" data-act="song-listen">${icon(sound ? 'play' : 'text')}${sound ? (item.file?.video ? 'Watch now' : 'Listen now') : 'Read it'}</button>`;
  return html`<div class="view">${back}
    <div class="songtop">${art(item, knownAfter(x), 148)}<div><h1 class="gtitle" lang="${item.lang}" tabindex="-1">${item.title}</h1>
      <p class="now"><b class="big">${sure(knownAfter(x))}</b> known now</p>
      ${all ? html`<p class="then">${all > 5 ? html`<b>${sure(knownAfter(x, 5))}</b> after 5 words<br>` : ''}<b>${sure(knownAfter(x, KEY_WORDS))}</b> after ${all > KEY_WORDS ? `${KEY_WORDS} words` : all === 1 ? 'its last word' : `all ${all}`}</p>` : ''}</div></div>
    ${item.file && !sound ? html`<p class="notice">Its file isn’t on this device. Add it again under Change.</p>` : ''}
    ${foreign ? html`<p class="notice">Many of these words aren’t in the ${d.pack.name} pack. Is it in ${d.pack.name}?</p>` : ''}
    ${top.length ? html`<div class="bubbles">${top.map((k) => bubble(d, k.id, k.n, most, k.learning, peek.tapped?.ids[0] === k.id))}</div>` : foreign ? '' : html`<p class="notice">You know every word of it that this pack has.</p>`}
    <div id="peek">${peekView(d, peek)}</div>
    ${learn.length
      ? html`<button class="btn primary" data-act="song-learn">${all > KEY_WORDS ? `Learn its top ${count(learn.length, 'word')}` : `Learn its ${count(learn.length, 'word')}`}</button>`
      : ''}
    ${listen}
    ${!learn.length && inLine ? html`<p class="hint">Its words are next in line. <a href="#today">Study them on Today</a></p>` : ''}
    <div class="pills">
      <button class="pill plain" data-act="drill" data-kind="gap" data-media="${item.id}">${icon('blocks')}Fill the gap</button>
      ${sound && !isTimed(item.lines) ? html`<a class="pill plain" href="#media/${item.id}/tap">${icon('music')}Tap along</a>` : ''}
      <a class="pill plain" href="#media/${item.id}/change">${icon('pen')}Change</a>
    </div>
  </div>`;
}

/* ---------- Tap along ---------- */

export function tapView(d: Data, item: MediaItem, s: SongsState): Html {
  const n = item.lines.length;
  const at = s.marks.length;
  const line = (i: number, cls: string) => html`<p class="${cls}">${item.lines[i]?.text ?? raw('&nbsp;')}</p>`;
  return html`<div class="view session player">
    <div class="sessionbar"><a class="x" href="#media/${item.id}" aria-label="Close">${icon('x')}</a><span class="ptitle">Tap along</span><span class="tm">${Math.min(at + 1, n)} of ${n}</span></div>
    <h1 class="sr-only" tabindex="-1">Tap along with ${item.title}</h1>
    ${item.file?.video ? html`<div class="screen"></div>` : ''}
    <div class="syncwrap" lang="${item.lang}">${line(at - 1, 'was')}${line(at, 'is')}${line(at + 1, 'was')}</div>
    <button class="tapbig" data-act="song-tap">${mascot(s.begun ? 'cheer' : 'happy', 128)}<b>${s.begun ? 'Tap when this line starts' : `Start the ${item.kind}`}</b></button>
    ${s.begun ? '' : html`<p class="hint">Only once. After it, every line can be replayed.</p>`}
    <div class="spacer"></div>
    <div class="dock"><div class="bar"><i style="width:0%"></i></div></div>
    <div class="duo"><button class="link" data-act="song-untap"${raw(at ? '' : ' disabled')}>Undo last tap</button><button class="btn soft" data-act="song-skip">${at ? 'Stop here' : 'Skip for now'}</button></div>
  </div>`;
}

/* ---------- The player ---------- */

/** "4:12". */
export const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

/** Splits a text's pieces into its lines, each piece with its place in the whole text. */
function byLine(pieces: readonly Piece[], lines: number): { p: Piece; i: number }[][] {
  const out: { p: Piece; i: number }[][] = Array.from({ length: lines }, () => []);
  let at = 0;
  pieces.forEach((p, i) => {
    const parts = p.word ? [p.text] : p.text.split('\n');
    parts.forEach((text, k) => {
      if (k) at++;
      if (text) out[at].push({ p: p.word ? p : { text }, i });
    });
  });
  return out;
}

export function playerView(d: Data, item: MediaItem, s: SongsState, peek: LibraryState): Html {
  if (!d.forms) return waiting(backLink(`#media/${item.id}`, 'Back'));
  const sound = hasSound(d, item);
  const timed = sound && isTimed(item.lines);
  const voice = !sound && canHear(d, item.lines[0].text);
  const lines = byLine(readText(allWords(item), d.forms, d.matcher, d.cards), item.lines.length);
  const english = item.lines.some((l) => l.en);
  const toggle = (act: string, label: string, on: boolean) => html`<button class="pill plain toggle" data-act="${act}" aria-pressed="${on}">${label}</button>`;
  const slow = toggle('song-slow', 'Slow', s.slow);
  const repeat = timed ? toggle('song-repeat', 'Repeat line', s.repeat) : html`<a class="pill plain" href="#media/${item.id}/tap">Tap along</a>`;
  const play = html`<button class="bigplay" data-act="song-play" aria-label="Play">${icon('play')}</button>`;
  const share = needsOf(d, item)!;
  return html`<div class="view session player${item.lines.length > 60 ? ' long' : ''}">
    <div class="sessionbar"><a class="x" href="#media/${item.id}" aria-label="Close">${icon('x')}</a><h1 class="ptitle" lang="${item.lang}" tabindex="-1">${item.title}</h1>${item.kind === 'show' && sound ? html`<span class="tm"></span>` : html`<span class="mini-disc">${art(item, knownAfter(share), 48)}</span>`}</div>
    ${item.file?.video && sound ? html`<div class="screen"></div>` : ''}
    <div class="lyrics${timed ? ' timed' : ''}${s.english ? ' english' : ''}" lang="${item.lang}" tabindex="-1">${item.lines.map((l, i) => {
      const jump = timed ? l.start !== undefined : voice;
      return html`<div class="ly${l.gap ? ' verse' : ''}${s.line === i ? ' cur' : ''}" data-line="${i}">${jump ? html`<button class="jump" data-act="song-jump" data-i="${i}" aria-label="${sound ? 'Play' : 'Read'} line ${i + 1}">${icon(sound ? 'play' : 'speaker')}</button>` : ''}<p>${lines[i].map(({ p, i: at }) => (p.word ? tapWord(p, at, peek.tapped?.at === at) : p.text))}${l.en ? html`<span class="en" lang="en">${l.en}</span>` : ''}</p></div>`;
    })}</div>
    <div id="peek">${peekView(d, peek)}</div>
    ${sound
      ? html`<div class="dock">
          <input class="seek" type="range" min="0" max="1000" value="0" aria-label="Place in the ${item.kind}">
          ${english
            ? html`<div class="dockrow one">${play}</div><div class="pills">${slow}${repeat}${toggle('song-english', 'English', s.english)}</div>`
            : html`<div class="dockrow">${slow}${play}${repeat}</div>`}
        </div>`
      : html`${english ? html`<div class="pills">${toggle('song-english', 'English', s.english)}</div>` : ''}${LEGEND}`}
  </div>`;
}

/** From where to where a line plays, when it has times and its file is here. */
export function partOf(d: Data, mediaId: string, line: number): { src: string; start: number; end: number } | undefined {
  const item = d.media.find((x) => x.id === mediaId);
  const src = soundOf(mediaId);
  const start = item?.lines[line]?.start;
  if (!item || !src || start === undefined) return undefined;
  return { src, start, end: endOf(item.lines, line, start + 10) };
}

