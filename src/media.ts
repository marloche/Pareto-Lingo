// Recordings and stories for offline use. They aren't part of the app's own offline copy, because the
// stories are large: the service worker keeps each file once it has been played or seen, and "Keep audio
// and stories on this device" in Settings downloads the rest.
import type { MediaState, Shell } from './ui/state.ts';
import { megabytes } from './ui/format.ts';

/** The cache sw.js keeps these files in. It survives app updates, so nothing is downloaded twice. */
const CACHE = 'pareto-lingo-media-1';
/** Files fetched at the same time. */
const AT_ONCE = 6;

/** media.json, written by the build: the files of each language, and their size together. */
type MediaFile = Record<string, { files: string[]; bytes: number }>;

export function makeMedia(app: Shell) {
  const state: MediaState = { saved: 0, busy: false };
  let lang = '';
  let files: string[] = [];
  let stop = false;

  const cache = () => (typeof caches === 'undefined' ? undefined : caches.open(CACHE));
  const url = (f: string) => new URL(f, location.href).href;

  async function countSaved(): Promise<void> {
    const c = await cache();
    const have = new Set((await c?.keys())?.map((r) => r.url));
    state.saved = files.filter((f) => have.has(url(f))).length;
  }

  /** Looks up what there is for the language in use; Settings shows it once it's known. */
  async function load(): Promise<void> {
    const d = app.data();
    if (!d || state.busy) return;
    try {
      if (lang !== d.pack.lang) {
        lang = d.pack.lang;
        // Written by the build, so it isn't there while developing: then there is nothing to offer.
        const all = import.meta.env.PROD ? ((await (await fetch('./media.json')).json()) as MediaFile) : {};
        const mine = all[d.pack.lang];
        files = mine?.files ?? [];
        state.files = mine && typeof caches !== 'undefined' ? { n: files.length, bytes: mine.bytes } : null;
      }
      await countSaved();
    } catch {
      lang = '';
      state.files = null;
    }
    const r = app.route();
    if (r.tab === 'settings' && !r.page) app.show('keep');
  }

  /**
   * Fetches a file into the cache. The service worker, once it is in charge, already keeps what it fetches;
   * storing it here as well covers the first visit, and shows when there is no space left.
   */
  async function keep(c: Cache, u: string): Promise<void> {
    const res = await fetch(u);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const file = await res.blob();
    if (!(await c.match(u))) await c.put(u, new Response(file, { headers: { 'content-type': res.headers.get('content-type') ?? '' } }));
  }

  /** Downloads what is still missing. Tapping again stops it; what has arrived stays. */
  async function save(): Promise<void> {
    if (state.busy) {
      stop = true;
      return;
    }
    const c = await cache();
    if (!c || !state.files) return;
    state.busy = true;
    stop = false;
    app.show('keep');
    const have = new Set((await c.keys()).map((r) => r.url));
    const todo = files.filter((f) => !have.has(url(f)));
    let failed = 0;
    const work = async () => {
      for (let f = todo.pop(); f && !stop && failed < 5; f = todo.pop()) {
        try {
          await keep(c, url(f));
          state.saved++;
          if (state.saved % 10 === 0) redraw();
        } catch {
          failed++;
        }
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, work));
    state.busy = false;
    if (failed) app.toast('Some files didn’t download. Check the connection and the free space, then try again.');
    else if (!stop) app.toast('Audio and stories are saved on this device.');
    redraw();
  }

  async function remove(): Promise<void> {
    const c = await cache();
    if (!c || !state.files || state.busy) return;
    if (!confirm(`Delete the saved audio and stories (up to ${megabytes(state.files.bytes)}) from this device? They still work online, and you can download them again.`)) return;
    await Promise.all(files.map((f) => c.delete(url(f))));
    await countSaved();
    redraw();
  }

  /** Settings may not be open any more when a download moves on. */
  function redraw(): void {
    const r = app.route();
    if (r.tab === 'settings' && !r.page) app.show('keep');
  }

  return {
    state,
    load,
    act(name: string): boolean {
      if (name === 'media-save') void save();
      else if (name === 'media-remove') void remove();
      else return false;
      return true;
    },
  };
}
