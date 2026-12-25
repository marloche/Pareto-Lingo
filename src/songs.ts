// "My media": your own songs and shows. Adds and changes them, plays their files line by line, and lets you
// tap along once to give each line its time. ui/views-songs.ts draws it. Words and files stay on the device.
import { addEnglish, decodeWords, isTimed, keepTimes, lineAt, endOf, packShare, parseWords, plainWords, tally, type Line, type MediaItem } from './core/lyrics.ts';
import { dropSound, FILE, loadSound, soundOf, stopSound } from './ui/audio.ts';
import { pickFiles, probe } from './ui/files.ts';
import { megabytes } from './ui/format.ts';
import type { Html } from './ui/html.ts';
import { allWords, clock, editView, hasSound, needsOf, playerView, shelfView, songView, tapView, toLearn } from './ui/views-songs.ts';
import { wordOf, type Data, type Draft, type LibraryState, type Shell, type SongsState } from './ui/state.ts';

/** You tap a moment after you hear a line start. */
const LATE = 0.25;
/** After you scroll the words yourself, they stay put this long before following the song again. */
const HANDS_OFF_MS = 5000;
const WORDS_FILE = /\.(lrc|srt|vtt|txt)$/i;
const SOUND_FILE = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|mp4|m4v|mov|webm|mkv)$/i;
/** The longest words file taken: a long film's subtitles are about a third of this. */
const WORDS_LIMIT = 400_000;

/** What the rest of the Library lends: the tapped word, and putting words in line. */
interface Library {
  peek: LibraryState;
  learnNext(ids: readonly string[]): void;
}

/** "02 - Nuvem_doce.pt-BR.srt" → "Nuvem doce". */
const titleFrom = (name: string) =>
  name
    .replace(/\.[^.]+$/, '')
    .replace(/[._-](?:pt|por|en|eng|ru|rus|english|portuguese)(?:[-_](?:br|pt|us|gb))?$/i, '')
    .replace(/[_.]+/g, ' ')
    .replace(/^\d{1,2}\s*-?\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();

export function makeSongs(app: Shell, lib: Library) {
  const s: SongsState = { filter: 'all', line: -1, playing: false, slow: false, repeat: false, english: false, marks: [], begun: false };
  /** The song or show being played, and its player. One at a time. */
  let deck: { item: MediaItem; el: HTMLMediaElement } | undefined;
  /** Where each one was left, to go on from there. */
  const places = new Map<string, number>();
  let frame = 0;
  let scrolledAt = 0;
  /** A tapped word stopped the music: it goes on once the word is closed. */
  let hushed = false;

  /** Which page of My media is open: the item's id and the part of it. */
  const at = (): { id?: string; part?: string } | undefined => {
    const r = app.route();
    if (r.tab !== 'library' || r.page !== 'media') return undefined;
    const [id, part] = (r.id ?? '').split('/');
    return id ? { id, part } : {};
  };
  const itemOf = (d: Data, id?: string) => d.media.find((x) => x.id === id && x.lang === d.pack.lang);
  const $ = <T extends Element = HTMLElement>(q: string) => document.querySelector<T>(q);

  /* ---------- The player ---------- */

  /** Gets the file ready for playing. Has to be done before the tap that starts it: iPhone allows no wait in between. */
  function open(item: MediaItem): HTMLMediaElement | undefined {
    if (deck?.item.id === item.id) {
      deck.item = item;
      return deck.el;
    }
    close();
    const src = soundOf(item.id);
    if (!src) return undefined;
    const el = document.createElement(item.file?.video ? 'video' : 'audio');
    el.setAttribute('playsinline', '');
    el.preload = 'auto';
    el.src = src;
    el.playbackRate = el.defaultPlaybackRate = s.slow ? FILE.slow : FILE.normal;
    const place = places.get(item.id);
    el.addEventListener('loadedmetadata', () => {
      if (place && place < el.duration - 1) el.currentTime = place;
      follow();
    });
    for (const e of ['play', 'pause', 'seeked', 'timeupdate'] as const) el.addEventListener(e, () => deck?.el === el && moved());
    el.addEventListener('ended', () => deck?.el === el && ended());
    el.addEventListener('error', () => deck?.el === el && app.toast('This file can’t be played here. mp3, m4a and mp4 work.'));
    deck = { item, el };
    s.line = -1;
    return el;
  }

  function close(): void {
    if (!deck) return;
    const { el, item } = deck;
    deck = undefined;
    places.set(item.id, el.ended ? 0 : el.currentTime);
    el.pause();
    el.remove();
    el.removeAttribute('src');
    el.load(); // lets go of the file
    cancelAnimationFrame(frame);
    s.playing = false;
    hushed = false;
  }

  function play(): void {
    if (!deck) return;
    stopSound();
    hushed = false;
    deck.el.play().catch((e: unknown) => {
      if ((e as { name?: string }).name === 'NotSupportedError') app.toast('This file can’t be played here. mp3, m4a and mp4 work.');
    });
  }

  const toggle = () => (deck && !deck.el.paused ? deck.el.pause() : play());

  function seek(t: number): void {
    if (!deck) return;
    deck.el.currentTime = Math.max(0, t);
    s.line = lineAt(deck.item.lines, t);
    follow();
  }

  function jump(i: number): void {
    const d = app.data();
    const item = d && itemOf(d, at()?.id);
    const line = item?.lines[i];
    if (!d || !item || !line) return;
    if (!hasSound(d, item)) {
      s.line = i;
      follow();
      return app.say(line.text);
    }
    if (!deck || line.start === undefined) return;
    deck.el.currentTime = line.start;
    s.line = i;
    scrolledAt = 0;
    follow();
    play();
  }

  /** The player started, stopped or got further. */
  function moved(): void {
    if (!deck) return;
    cancelAnimationFrame(frame);
    const { el, item } = deck;
    s.playing = !el.paused;
    const { lines } = item;
    const now = el.currentTime;
    if (at()?.part === 'listen' && isTimed(lines)) {
      const from = lines[s.line]?.start;
      if (s.repeat && s.playing && from !== undefined) {
        // A tenth of a second early, so the next line's first sound isn't heard.
        if (now >= endOf(lines, s.line, el.duration || Infinity) - 0.1) el.currentTime = from;
      } else {
        const line = lineAt(lines, now);
        if (line !== s.line) {
          s.line = line;
          follow();
        }
      }
    }
    draw();
    // Between the browser's own reports (4 a second), so a line lights up when it starts.
    if (s.playing) frame = requestAnimationFrame(moved);
  }

  function ended(): void {
    const d = app.data();
    if (at()?.part !== 'tap' || !d || !s.begun || !deck) return;
    const left = deck.item.lines.length - s.marks.length;
    void keepMarks();
    if (left > 0) app.toast(`It ended with ${left === 1 ? 'one line' : `${left} lines`} left. You can tap along again under Change.`);
  }

  /** Puts what the player is doing on the screen, without drawing it again: that would stop a video. */
  function draw(): void {
    const view = $('.player');
    if (!view) return;
    view.classList.toggle('playing', s.playing);
    const big = view.querySelector('.bigplay');
    if (big && big.getAttribute('aria-label') !== (s.playing ? 'Pause' : 'Play')) {
      big.setAttribute('aria-label', s.playing ? 'Pause' : 'Play');
      big.querySelector('use')?.setAttribute('href', s.playing ? '#i-pause' : '#i-play');
    }
    if (!deck) return;
    const { el } = deck;
    const share = el.duration ? el.currentTime / el.duration : 0;
    const bar = view.querySelector<HTMLInputElement>('.seek');
    if (bar) {
      if (document.activeElement !== bar || s.playing) bar.value = String(Math.round(share * 1000));
      bar.style.setProperty('--p', `${(share * 100).toFixed(2)}%`);
      bar.setAttribute('aria-valuetext', `${clock(el.currentTime)} of ${clock(el.duration || 0)}`);
    }
    const thin = view.querySelector<HTMLElement>('.dock .bar i');
    if (thin) thin.style.width = `${(share * 100).toFixed(2)}%`;
    const time = view.querySelector('.tm');
    if (time && at()?.part === 'listen') time.textContent = clock(el.currentTime);
  }

  /** Lights up the current line and keeps it in the middle. */
  function follow(jumpThere = false): void {
    const box = $('.lyrics');
    if (!box) return;
    box.querySelector('.ly.cur')?.classList.remove('cur');
    const line = box.querySelector<HTMLElement>(`.ly[data-line="${s.line}"]`);
    if (!line) return;
    line.classList.add('cur');
    if (Date.now() - scrolledAt < HANDS_OFF_MS) return;
    const still = jumpThere || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const top = line.offsetTop - box.offsetTop - (box.clientHeight - line.offsetHeight) / 2;
    if (box.scrollHeight > box.clientHeight + 4) box.scrollTo({ top, behavior: still ? 'auto' : 'smooth' });
    else if (box.getBoundingClientRect().height > innerHeight) line.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' });
  }

  /** After every drawing: the video goes back in its frame, and the switches and the place show again. */
  function shown(): void {
    const page = at();
    if (page?.part !== 'listen' && page?.part !== 'tap') return;
    const frameEl = $('.screen');
    if (deck && frameEl && deck.el instanceof HTMLVideoElement && deck.el.parentElement !== frameEl) {
      const going = !deck.el.paused;
      frameEl.append(deck.el);
      if (going) play(); // moving a video stops it
    }
    const box = $('.lyrics');
    const hands = () => (scrolledAt = Date.now());
    box?.addEventListener('wheel', hands, { passive: true });
    box?.addEventListener('touchmove', hands, { passive: true });
    follow(true);
    draw();
  }

  /** Another page was opened: the music stops, unless it is this song's own player. */
  function left(): void {
    const page = at();
    if (!deck || (page?.id === deck.item.id && page.part === 'listen')) return;
    close();
  }

  /* ---------- Tapping along ---------- */

  function tap(): void {
    if (!deck) return;
    if (!s.begun) {
      s.begun = true;
      s.marks = [];
      deck.el.currentTime = 0;
      play();
      return app.show('keep');
    }
    if (s.marks.length >= deck.item.lines.length) return; // the last tap is being saved
    if (deck.el.paused) return play();
    s.marks.push(Math.max(0, deck.el.currentTime - LATE));
    if (s.marks.length >= deck.item.lines.length) return void keepMarks();
    app.show('keep');
    app.sparkle('.tapbig');
  }

  /** Takes the last tap back, and plays from the line before it, so you hear this one coming. */
  function untap(): void {
    if (!deck || !s.marks.length) return;
    s.marks.pop();
    deck.el.currentTime = s.marks.at(-1) ?? 0;
    play();
    app.show('keep');
  }

  /** Saves the times tapped so far, and goes to the player. */
  async function keepMarks(): Promise<void> {
    const d = app.data();
    if (!d || !deck) return;
    const { marks } = s;
    if (marks.length) {
      const lines = deck.item.lines.map(({ start: _, end: __, ...l }, i): Line => (marks[i] === undefined ? l : { ...l, start: Math.round(marks[i] * 100) / 100 }));
      // Closed while it was being saved, or not saved: nothing more to do.
      if (!(await save(d, { ...deck.item, lines })) || !deck) return;
      if (marks.length === lines.length) app.toast('Done. Now every line can be replayed.');
    }
    const { id } = deck.item;
    close();
    places.set(id, 0);
    s.marks = [];
    s.begun = false;
    location.replace(`#media/${id}/listen`);
  }

  /* ---------- Adding, changing, deleting ---------- */

  async function save(d: Data, item: MediaItem, file?: File | null): Promise<boolean> {
    try {
      await d.store.saveMedia(item, file);
    } catch {
      app.toast(file ? `That file couldn’t be saved. It needs ${megabytes(file.size)} of free space on this device.` : 'That couldn’t be saved on this device.');
      return false;
    }
    const i = d.media.findIndex((x) => x.id === item.id);
    if (i < 0) d.media.unshift(item);
    else d.media[i] = item;
    if (file !== undefined) dropSound(item.id);
    if (file) d.sounds.add(item.id);
    if (file === null) d.sounds.delete(item.id);
    return true;
  }

  const blank = (): Draft => ({ way: 'paste', kind: 'song', title: '', text: '' });

  async function saveDraft(): Promise<void> {
    const d = app.data();
    const dr = s.draft;
    if (!d || !dr || dr.busy) return;
    const old = itemOf(d, dr.id);
    const read = parseWords(dr.text);
    // The words themselves weren't touched: every line stays as it is.
    let lines = old && dr.text === dr.was ? old.lines : read.lines;
    if (old && lines !== old.lines && !isTimed(lines)) lines = keepTimes(old.lines, lines);
    if (!lines.length) {
      const field = $('#song-words');
      app.toast(dr.text.trim() ? 'There are no words in that.' : 'Its words are needed: the app learns from them.');
      return field?.focus();
    }
    if (dr.en) lines = addEnglish(lines, dr.en.lines);
    const sound = dr.sound;
    const file = sound ? { file: { name: sound.file.name, size: sound.file.size, ...(sound.video ? { video: true as const } : {}) } } : old?.file && !dr.noSound ? { file: old.file } : {};
    const item: MediaItem = {
      id: old?.id ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      lang: d.pack.lang,
      kind: dr.kind,
      title: dr.title.trim() || read.title || lines[0].text.slice(0, 40),
      lines,
      added: old?.added ?? Date.now(),
      ...file,
    };
    dr.busy = true;
    app.show('keep');
    const ok = await save(d, item, sound ? sound.file : dr.noSound ? null : undefined);
    dr.busy = false;
    if (!ok) return app.show('keep');
    s.draft = undefined;
    app.toast(''); // what was missing before no longer is
    // The form isn't a page to come back to.
    location.replace(`#media/${item.id}`);
  }

  async function remove(): Promise<void> {
    const d = app.data();
    const item = d && itemOf(d, s.draft?.id);
    if (!d || !item) return;
    if (!confirm(`Delete “${item.title}”${hasSound(d, item) ? ' and its file' : ''} from this device? The words you learned from it stay. This can’t be undone.`)) return;
    try {
      await d.store.deleteMedia(item.id);
    } catch {
      return app.toast('That couldn’t be deleted.');
    }
    d.media = d.media.filter((x) => x !== item);
    d.sounds.delete(item.id);
    dropSound(item.id);
    s.draft = undefined;
    location.replace('#media');
  }

  /** Attaches a sound or video, if it can be played here. */
  async function attach(dr: Draft, file: File): Promise<void> {
    const { plays, video } = await probe(file);
    if (!plays) return app.toast(`${file.name} can’t be played here. mp3, m4a and mp4 work.`);
    dr.sound = { file, video };
    dr.noSound = undefined;
    if (video && !dr.id) dr.kind = 'show';
    dr.title ||= titleFrom(file.name);
  }

  /** Takes a words file: in the language you're learning, or English to go under it. */
  async function takeWords(d: Data, dr: Draft, files: readonly File[]): Promise<void> {
    const read = await Promise.all(
      files.map(async (f) => {
        const text = decodeWords(await f.arrayBuffer(), d.pack.lang).slice(0, WORDS_LIMIT);
        const { lines, title } = parseWords(text);
        // How many of its words are in the pack tells the language.
        const share = d.forms ? packShare(tally(lines, d.forms, d.matcher)) : 1;
        return { f, text, lines, title, share: /[._-](?:en|eng|english)(?:[-_][a-z]{2})?\.\w+$/i.test(f.name) ? share / 4 : share };
      }),
    );
    const good = read.filter((x) => x.lines.length).sort((a, b) => b.share - a.share);
    if (good.length < files.length) app.toast('There are no words in one of those files.');
    // One in English can also come later, on its own.
    const [words, other] = good.length === 1 && (dr.wordsName || dr.id) && good[0].share < 0.45 ? [undefined, good[0]] : good;
    if (words) {
      dr.text = words.text;
      dr.wordsName = words.f.name;
      dr.title ||= words.title ?? titleFrom(words.f.name);
      if (!dr.id && /\.(srt|vtt)$/i.test(words.f.name)) dr.kind = 'show';
    }
    if (other) dr.en = { name: other.f.name, lines: other.lines };
  }

  async function choose(any: boolean): Promise<void> {
    const d = app.data();
    const dr = s.draft;
    if (!d || !dr || dr.busy) return;
    // Any file can be picked where words are wanted too: iPhone can grey out .srt and .lrc when asked for by name.
    const files = await pickFiles(any ? '' : 'audio/*,video/*', any);
    if (!files.length || s.draft !== dr) return;
    dr.busy = true;
    app.show('keep');
    try {
      const words = any ? files.filter((f) => WORDS_FILE.test(f.name) || f.type.startsWith('text/')) : [];
      const sound = files.find((f) => !words.includes(f) && (/^(audio|video)\//.test(f.type) || SOUND_FILE.test(f.name)));
      const odd = files.find((f) => f !== sound && !words.includes(f));
      if (words.length) await takeWords(d, dr, words);
      if (sound) await attach(dr, sound);
      else if (odd) app.toast(`${odd.name} isn’t a song, a video or a words file.`);
    } catch {
      app.toast('That file couldn’t be read.');
    }
    dr.busy = false;
    if (s.draft === dr) app.show('keep');
  }

  /* ---------- Pages ---------- */

  /** A page was opened (not just drawn again): makes ready what it needs. */
  function opened(d: Data): void {
    const page = at();
    if (!page) return;
    const item = itemOf(d, page.id);
    if (page.id === 'add') {
      if (!s.draft || s.draft.id) s.draft = blank();
    } else if (page.part === 'change' && item) {
      const text = plainWords(item.lines);
      if (s.draft?.id !== item.id) s.draft = { id: item.id, way: 'paste', kind: item.kind, title: item.title, text, was: text };
    } else if (s.draft?.id) s.draft = undefined;
    if (page.part === 'tap') {
      s.marks = [];
      s.begun = false;
    }
    if (!item || !hasSound(d, item)) {
      if (page.part === 'listen') s.line = -1;
      return;
    }
    const ready = () => {
      if (page.part === 'listen' || page.part === 'tap') {
        open(item);
        shown();
      }
    };
    if (soundOf(item.id)) setTimeout(ready); // once the page is drawn
    else void loadSound(d, item.id).then((src) => {
      if (at()?.id !== item.id) return;
      if (src) ready();
      else app.toast('Its file couldn’t be opened. Add it again under Change.');
    });
  }

  function view(d: Data): Html {
    const page = at() ?? {};
    const item = itemOf(d, page.id);
    if (page.id === 'add') return editView(d, s.draft ?? blank());
    if (!item) return shelfView(d, s);
    if (page.part === 'change' && s.draft) return editView(d, s.draft, item);
    if (page.part === 'tap' && hasSound(d, item)) return tapView(d, item, s);
    if (page.part === 'listen') return playerView(d, item, s, lib.peek);
    return songView(d, item, lib.peek);
  }

  function listen(d: Data, item: MediaItem): void {
    if (hasSound(d, item) && !isTimed(item.lines) && !skipped.has(item.id)) {
      location.hash = `#media/${item.id}/tap`;
      return;
    }
    // Started inside the tap, as iPhone wants; the player's page opens around it.
    if (open(item)) play();
    location.hash = `#media/${item.id}/listen`;
  }
  const skipped = new Set<string>();

  return {
    view,
    opened,
    shown,
    left,
    /** The player and tapping along get the whole screen. */
    full: () => {
      const part = at()?.part;
      const d = app.data();
      return !!d && (part === 'listen' || part === 'tap') && !!itemOf(d, at()?.id);
    },
    /** The words on the player's page, for tapping them. */
    text(d: Data): string {
      const item = itemOf(d, at()?.id);
      return item ? allWords(item) : '';
    },
    /** A word's meaning opened or closed: the music waits meanwhile. */
    peeked(on: boolean): void {
      if (!deck || at()?.part !== 'listen') return;
      if (on && !deck.el.paused) {
        deck.el.pause();
        hushed = true;
      } else if (!on && hushed) play();
    },
    typed(id: string, value: string): void {
      if (!s.draft) return;
      if (id === 'song-name') s.draft.title = value;
      else {
        s.draft.text = value.slice(0, WORDS_LIMIT);
        s.draft.wordsName = undefined;
      }
    },
    seek(value: number): void {
      if (deck?.el.duration) seek((value / 1000) * deck.el.duration);
    },
    act(name: string, el: HTMLElement): boolean {
      const d = app.data();
      const item = d && itemOf(d, at()?.id);
      const id = el.dataset.id ?? '';
      switch (name) {
        case 'song-filter':
          s.filter = (el.dataset.filter ?? 'all') as SongsState['filter'];
          app.show('keep');
          return true;
        case 'song-way':
          if (s.draft) s.draft.way = id === 'files' ? 'files' : 'paste';
          app.show('keep');
          return true;
        case 'song-kind':
          if (s.draft) s.draft.kind = id === 'show' ? 'show' : 'song';
          app.show('keep');
          return true;
        case 'song-files':
          void choose(true);
          return true;
        case 'song-sound':
          void choose(false);
          return true;
        case 'song-nosound':
          if (s.draft) {
            s.draft.sound = undefined;
            s.draft.noSound = true;
          }
          app.show('keep');
          return true;
        case 'song-save':
          void saveDraft();
          return true;
        case 'song-delete':
          void remove();
          return true;
        case 'song-word': {
          const word = d?.byId.get(id);
          if (!d || !word) return true;
          const same = lib.peek.tapped?.ids[0] === id;
          lib.peek.tapped = same ? undefined : { at: -1, text: wordOf(word), ids: [id] };
          app.show('keep');
          if (!same && d.settings.speak) app.say(wordOf(word), { quiet: true });
          return true;
        }
        case 'song-learn': {
          const x = d && item && needsOf(d, item);
          if (d && x) lib.learnNext(toLearn(d, x));
          return true;
        }
        case 'song-listen':
          if (d && item) listen(d, item);
          return true;
        case 'song-tap':
          tap();
          return true;
        case 'song-untap':
          untap();
          return true;
        case 'song-skip':
          if (item) {
            skipped.add(item.id);
            if (deck) void keepMarks();
            else location.replace(`#media/${item.id}/listen`);
          }
          return true;
        case 'song-play':
          toggle();
          return true;
        case 'song-jump':
          jump(Number(el.dataset.i));
          return true;
        case 'song-slow':
          s.slow = !s.slow;
          el.setAttribute('aria-pressed', String(s.slow));
          if (deck) deck.el.playbackRate = deck.el.defaultPlaybackRate = s.slow ? FILE.slow : FILE.normal;
          return true;
        case 'song-repeat':
          s.repeat = !s.repeat;
          el.setAttribute('aria-pressed', String(s.repeat));
          if (deck && s.repeat && s.line < 0) jump(deck.item.lines.findIndex((l) => l.start !== undefined));
          return true;
        case 'song-english':
          s.english = !s.english;
          el.setAttribute('aria-pressed', String(s.english));
          $('.lyrics')?.classList.toggle('english', s.english);
          follow();
          return true;
      }
      return false;
    },
    /** The player: Space plays, ← and → go a line back and on, S slow, L repeats the line, Esc leaves. Tapping along: Space taps. */
    onKey(e: KeyboardEvent, control: boolean): void {
      const page = at();
      if (page?.part !== 'listen' && page?.part !== 'tap') return;
      if (e.key === 'Escape') {
        e.preventDefault();
        location.hash = `#media/${page.id}`;
        return;
      }
      if (!deck || (control && (e.key === ' ' || e.key === 'Enter'))) return;
      const step = (by: number) => jump(Math.max(0, Math.min(deck!.item.lines.length - 1, s.line + by)));
      const go: Record<string, () => void> =
        page.part === 'tap'
          ? { ' ': tap, enter: tap, backspace: untap }
          : { ' ': toggle, arrowleft: () => step(-1), arrowright: () => step(1), s: () => $('[data-act="song-slow"]')?.click(), l: () => $('[data-act="song-repeat"]')?.click() };
      const f = go[e.key.toLowerCase()];
      if (!f) return;
      e.preventDefault();
      f();
    },
  };
}
