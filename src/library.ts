// The Library: finding and browsing words, a word's page, and the stories; your own songs and shows are in
// songs.ts. ui/views-library.ts draws it; this file loads the files it needs and handles the taps.
import { Forms, type FormsFile } from './core/forms.ts';
import { cardKey, type Settings } from './core/progress.ts';
import { readText, textStats, type StoriesFile, type Story } from './core/reader.ts';
import { WordIndex } from './core/search.ts';
import { skipKnown } from './core/study.ts';
import { playFile, stopSound } from './ui/audio.ts';
import type { Html } from './ui/html.ts';
import { makeSongs } from './songs.ts';
import { storyFile, libraryView, peekView, resultsView, storiesView, storyView, wordListView, wordView } from './ui/views-library.ts';
import { grammarDetailView, grammarView, listenView } from './ui/views-tabs.ts';
import { langInfo, type Data, type LibraryState, type Route, type Shell, type WordFilter } from './ui/state.ts';

const ROWS = 50;
const FROM: Record<string, string> = { words: 'Words', story: 'Story' };

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

/**
 * Every form of the pack's words, loaded when a screen first needs it. Null when the language has none, or
 * when the file didn't load (then `d.forms` stays undefined, and the next screen that needs it tries again).
 */
export async function loadForms(d: Data): Promise<Forms | null> {
  if (d.forms !== undefined) return d.forms;
  if (!langInfo(d.pack.lang).forms) return (d.forms = null);
  try {
    const file = await getJson<FormsFile>(`./packs/${d.pack.lang}/forms.json`);
    return (d.forms ??= new Forms(file, d.pack.items.filter((i) => i.kind === 'word').map((i) => ({ id: i.id, key: d.matcher.key(i.text) }))));
  } catch {
    return null;
  }
}

export async function loadStories(d: Data): Promise<void> {
  if (d.stories !== undefined) return;
  if (!langInfo(d.pack.lang).stories) d.stories = null;
  else d.stories = await getJson<StoriesFile>(`./packs/${d.pack.lang}/stories.json`).catch(() => undefined);
}

export function makeLibrary(app: Shell) {
  const s: LibraryState = { query: '', filter: 'all', shown: ROWS, page: 0, english: false };
  const songs = makeSongs(app, { peek: s, learnNext });
  /** The page the state above belongs to, so opening another one starts fresh. */
  let open = '';
  /** The story last open: coming back to it from a word finds its page again. */
  let lastStory = '';

  const page = (): (Route & { tab: 'library' }) | undefined => {
    const r = app.route();
    return r.tab === 'library' ? r : undefined;
  };
  const story = (d: Data): Story | undefined => {
    const r = page();
    return r?.page === 'story' ? d.stories?.stories.find((x) => x.id === r.id) : undefined;
  };
  /** The text being read: the open story page, or a song's words. */
  const reading = (d: Data): string => {
    const st = story(d);
    return st ? (st.pages[s.page - 1]?.text ?? '') : songs.text(d);
  };

  /** Starts a page fresh when it opens, and loads the files it needs. */
  function opened(d: Data): void {
    const r = page();
    const key = r ? `${d.pack.lang}/${r.page ?? ''}/${r.id ?? ''}` : '';
    if (key === open) return;
    const was = open;
    open = key;
    stopSound();
    s.tapped = undefined;
    const fromWord = was.includes('/word/');
    if (r?.page === 'story') {
      if (!(fromWord && lastStory === key)) s.page = 0;
      lastStory = key;
    }
    if (r?.page === 'word') {
      // Its back link leads to the page it was opened from (or, from another word, stays as it was).
      const [, page, ...rest] = was.split('/');
      const id = rest.join('/');
      if (!fromWord) s.from = page ? { href: `#${page}${id ? `/${id}` : ''}`, label: FROM[page] ?? 'Back' } : was ? { href: '#library', label: 'Library' } : undefined;
    }
    // Coming back from a word keeps the list where it was.
    if (r?.page === 'words' && !fromWord) s.shown = ROWS;
    if (r?.page === 'media') songs.opened(d);
    if (!r || r.page === 'grammar' || r.page === 'listen') return;
    const missing: Promise<unknown>[] = [];
    if (d.forms === undefined && r.page !== 'words') missing.push(loadForms(d));
    if (d.stories === undefined && (r.page === 'stories' || r.page === 'story')) missing.push(loadStories(d));
    if (!missing.length) return;
    void Promise.all(missing).then(() => {
      if (app.data() !== d || open !== key) return;
      if (d.forms === undefined || (d.stories === undefined && r.page?.startsWith('stor'))) app.toast('Part of this page didn’t load. Check the connection, then open it again.');
      // On the first page only the search results depend on it: leave the field alone.
      if (r.page) app.show('keep');
      else search(s.query);
    });
  }

  function view(d: Data): Html {
    opened(d);
    const r = page()!;
    switch (r.page) {
      case 'words':
        return wordListView(d, s);
      case 'word':
        return wordView(d, r.id ?? '', s.from);
      case 'stories':
        return storiesView(d);
      case 'story':
        return storyView(d, r.id ?? '', s);
      case 'media':
        return songs.view(d);
      case 'grammar':
        return r.id ? grammarDetailView(d, r.id) : grammarView(d);
      case 'listen':
        return listenView(d);
      default:
        return libraryView(d, s);
    }
  }

  function search(query: string): void {
    const d = app.data();
    if (!d) return;
    s.query = query;
    d.index ??= new WordIndex(d.pack.items, d.matcher);
    app.patch('#results', resultsView(d, s));
  }

  /* ---------- Reading ---------- */

  function turnTo(n: number): void {
    const d = app.data();
    const st = d && story(d);
    if (!d || !st) return;
    s.page = Math.max(0, Math.min(st.pages.length + 1, n));
    s.tapped = undefined;
    stopSound();
    if (s.page > st.pages.length) {
      const id = `${d.pack.lang}:${st.id}`;
      const read = d.settings.read ?? [];
      if (!read.includes(id)) void app.saveSettings({ read: [...read, id] });
    }
    app.show();
    if (s.page > st.pages.length) app.sparkle('.mascot', true);
    else if (d.settings.speak) narrate(true);
  }

  function narrate(quiet = false, slow = false): void {
    const d = app.data();
    const st = d && story(d);
    if (!d || !st || s.page > st.pages.length) return;
    playFile(storyFile(d.pack.lang, st.id, s.page, 'm4a'), {
      slow,
      onFail: () => quiet || app.toast('That recording needs a connection the first time. Then it stays on this device.'),
    });
  }

  function tap(at: number): void {
    const d = app.data();
    if (!d?.forms) return;
    const piece = readText(reading(d), d.forms, d.matcher, d.cards)[at];
    if (!piece?.word) return;
    s.tapped = s.tapped?.at === at ? undefined : { at, text: piece.text, ids: piece.word.ids };
    peek(d);
    if (s.tapped) {
      document.querySelector(`.tw[data-i="${at}"]`)?.classList.add('on');
      if (d.settings.speak) app.say(piece.text, { quiet: true });
    }
  }

  /** Shows the tapped word's meaning, or takes it away. */
  function peek(d: Data): void {
    app.patch('#peek', peekView(d, s));
    document.querySelectorAll('.tw.on, .bub.on').forEach((el) => el.classList.remove('on'));
    songs.peeked(!!s.tapped);
  }

  /* ---------- What to learn next ---------- */

  /** Puts words at the front of the line for new ones. */
  function learnNext(ids: readonly string[]): void {
    const d = app.data();
    if (!d) return;
    const before = d.settings.next ?? [];
    const waiting = before.filter((id) => !d.cards.has(cardKey(id, 'read')));
    const add = ids.filter((id) => d.byId.has(id) && !waiting.includes(id) && !d.cards.has(cardKey(id, 'read')));
    if (!add.length) return app.toast('Already in line.');
    set({ next: [...waiting, ...add] });
    const word = d.byId.get(add[0])!.text;
    app.toast(add.length === 1 ? `“${word}” is next in line for your new words.` : `${add.length} words are next in line for your new words.`, { label: 'Undo', run: () => set({ next: before }) });
  }

  function set(patch: Partial<Settings>): void {
    void app.saveSettings(patch); // redraws the screen
  }

  function known(id: string): void {
    const d = app.data();
    const item = d?.byId.get(id);
    if (!d || !item || d.cards.has(cardKey(id, 'read'))) return;
    const undo = app.commit(skipKnown(d.srs, d.cards, item, new Date(), d.settings.dayStartHour));
    app.show('keep');
    app.toast(`“${item.text}” is marked as known. It comes back once in a while to make sure.`, {
      label: 'Undo',
      run: () => {
        undo();
        app.show('keep');
      },
    });
  }

  function saveNote(id: string, value: string): void {
    const d = app.data();
    const card = d?.cards.get(cardKey(id, 'read'));
    if (!d || !card) return;
    const note = value.trim().slice(0, 500);
    if (note === (card.note ?? '')) return;
    const { note: _, ...rest } = card;
    const next = note ? { ...rest, note } : rest;
    d.cards.set(next.key, next);
    d.store.saveCards([next]).then(
      () => app.toast(note ? 'Note saved.' : 'Note removed.'),
      () => app.toast('That note couldn’t be saved on this device.'),
    );
  }

  return {
    view,
    /** A story page or a song is open: like a session, it gets the whole screen. */
    reading: () => songs.full() || (page()?.page === 'story' && s.page > 0 && s.page <= (story(app.data()!)?.pages.length ?? 0)),
    /** A song's player is open: it draws itself while it plays. */
    playing: songs.full,
    /** Changes with the page of a story, so each one gets its entrance animation. */
    key: () => `:${s.page}`,
    /** After every drawing of a Library page. */
    shown: songs.shown,
    /** Another page was opened. */
    left: songs.left,
    search,
    typed: songs.typed,
    seek: songs.seek,
    saveNote,
    act(name: string, el: HTMLElement): boolean {
      const d = app.data();
      const id = el.dataset.id ?? '';
      switch (name) {
        case 'word-filter':
          s.filter = (el.dataset.filter ?? 'all') as WordFilter;
          s.shown = ROWS;
          app.show('keep');
          return true;
        case 'word-more':
          s.shown += ROWS;
          app.show('keep');
          return true;
        case 'search-clear': {
          search('');
          const q = document.querySelector<HTMLInputElement>('#q');
          if (q) {
            q.value = '';
            q.focus();
          }
          return true;
        }
        case 'learn-next':
          learnNext([id]);
          return true;
        case 'learn-many':
          if (d?.forms) {
            const st = story(d);
            if (st) learnNext(mostCommon(d, textStats(readText(st.pages.map((p) => p.text).join('\n'), d.forms, d.matcher, d.cards)).fresh).slice(0, 10));
          }
          return true;
        case 'word-known':
          known(id);
          return true;
        case 'tap':
          tap(Number(el.dataset.i));
          return true;
        case 'peek-close': {
          const was = s.tapped;
          s.tapped = undefined;
          if (d) peek(d);
          // Back to the word it was about.
          document.querySelector<HTMLElement>(was && was.at >= 0 ? `.tw[data-i="${was.at}"]` : `.bub[data-id="${CSS.escape(was?.ids[0] ?? '')}"]`)?.focus({ preventScroll: true });
          return true;
        }
        case 'story-next':
          turnTo(s.page + 1);
          return true;
        case 'story-prev':
          turnTo(s.page - 1);
          return true;
        case 'story-again':
          turnTo(0);
          return true;
        case 'story-play':
          narrate(false, el.dataset.slow === '1');
          return true;
        case 'story-english':
          s.english = !s.english;
          app.show('keep');
          return true;
      }
      return songs.act(name, el);
    },
    /** In a story: → and ← turn the page, R reads it again, S slowly, T shows the English, Esc leaves. */
    onKey(e: KeyboardEvent, control = false): void {
      if (page()?.page === 'media') return songs.onKey(e, control);
      if (page()?.page !== 'story') return;
      const go: Record<string, () => void> = {
        arrowright: () => turnTo(s.page + 1),
        arrowleft: () => turnTo(s.page - 1),
        r: () => narrate(),
        s: () => narrate(false, true),
        escape: () => (location.hash = '#stories'),
        t: () => {
          s.english = !s.english;
          app.show('keep');
        },
      };
      const f = go[e.key.toLowerCase()];
      if (!f) return;
      e.preventDefault();
      f();
    },
  };
}

/** Words by how common they are: the ones that pay off most come first. */
export const mostCommon = (d: Data, ids: readonly string[]): string[] =>
  [...ids].sort((a, b) => (d.byId.get(a)?.rank ?? 1e9) - (d.byId.get(b)?.rank ?? 1e9));
