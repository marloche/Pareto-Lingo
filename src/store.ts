// IndexedDB storage for progress (cards, review history, settings) and for your own songs and shows, via
// idb. The pack is never stored here: the service worker caches it like any other file. Dates inside cards survive as Date objects.
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Backup } from './core/backup.ts';
import type { MediaItem } from './core/lyrics.ts';
import type { Graded } from './core/study.ts';
import { DEFAULT_SETTINGS, type CardRecord, type ReviewEntry, type Settings } from './core/progress.ts';

interface LingoDB extends DBSchema {
  cards: { key: string; value: CardRecord };
  log: { key: number; value: ReviewEntry };
  meta: { key: string; value: Settings };
  /** Your songs and shows: their words and times. */
  media: { key: string; value: MediaItem };
  /** Their sound and video files, by the same id. */
  files: { key: string; value: Blob };
}

export interface Store {
  cards(): Promise<Map<string, CardRecord>>;
  log(): Promise<ReviewEntry[]>;
  settings(): Promise<Settings>;
  saveSettings(s: Settings): Promise<void>;
  /** Saves a review and the cards it changed, together; returns the review's id in the log. */
  saveGrade(g: Graded): Promise<number>;
  /** Saves cards without a review (your note on a word). */
  saveCards(cards: CardRecord[]): Promise<void>;
  /** Takes a saved review back: puts cards back as they were, deletes cards it created, drops the log entry. */
  undoGrade(restore: CardRecord[], remove: string[], logId: number | undefined): Promise<void>;
  media(): Promise<MediaItem[]>;
  /** Ids of the songs and shows whose file is on this device. */
  fileIds(): Promise<string[]>;
  file(id: string): Promise<Blob | undefined>;
  /** Saves a song or show; `file` is its new sound or video, null to delete the one it has. */
  saveMedia(item: MediaItem, file?: Blob | null): Promise<void>;
  deleteMedia(id: string): Promise<void>;
  /** Replaces all progress with a backup's. Its songs and shows are added to the ones here. */
  restore(b: Backup): Promise<void>;
}

/**
 * Opens the database, and brings one from an older version of the app up to date.
 * @param onWait another tab still has the older version open: this one carries on once that is closed
 */
export async function openStore(name = 'pareto-lingo', onWait?: () => void): Promise<Store> {
  const db: IDBPDatabase<LingoDB> = await openDB<LingoDB>(name, 2, {
    upgrade(d, from) {
      if (from < 1) {
        d.createObjectStore('cards', { keyPath: 'key' });
        d.createObjectStore('log', { autoIncrement: true });
        d.createObjectStore('meta');
      }
      if (from < 2) {
        d.createObjectStore('media', { keyPath: 'id' });
        d.createObjectStore('files');
      }
    },
    blocked: () => onWait?.(),
    // A newer version of the app opened in another tab: let it in, and load that version here too.
    blocking() {
      db.close();
      location.reload();
    },
  });
  return {
    async cards() {
      return new Map((await db.getAll('cards')).map((c) => [c.key, c]));
    },
    log: () => db.getAll('log'),
    async settings() {
      return { ...DEFAULT_SETTINGS, ...((await db.get('meta', 'settings')) ?? {}) };
    },
    async saveSettings(s) {
      await db.put('meta', s, 'settings');
    },
    async saveGrade(g) {
      const tx = db.transaction(['cards', 'log'], 'readwrite');
      const [id] = await Promise.all([tx.objectStore('log').add(g.entry), ...g.save.map((c) => tx.objectStore('cards').put(c)), tx.done]);
      return id as number;
    },
    async saveCards(list) {
      const tx = db.transaction('cards', 'readwrite');
      await Promise.all([...list.map((c) => tx.store.put(c)), tx.done]);
    },
    async undoGrade(restore, remove, logId) {
      const tx = db.transaction(['cards', 'log'], 'readwrite');
      const cards = tx.objectStore('cards');
      await Promise.all([
        ...restore.map((c) => cards.put(c)),
        ...remove.map((k) => cards.delete(k)),
        ...(logId === undefined ? [] : [tx.objectStore('log').delete(logId)]),
        tx.done,
      ]);
    },
    media: () => db.getAll('media'),
    fileIds: () => db.getAllKeys('files'),
    file: (id) => db.get('files', id),
    async saveMedia(item, file) {
      const tx = db.transaction(['media', 'files'], 'readwrite');
      const files = tx.objectStore('files');
      await Promise.all([tx.objectStore('media').put(item), ...(file ? [files.put(file, item.id)] : file === null ? [files.delete(item.id)] : []), tx.done]);
    },
    async deleteMedia(id) {
      const tx = db.transaction(['media', 'files'], 'readwrite');
      await Promise.all([tx.objectStore('media').delete(id), tx.objectStore('files').delete(id), tx.done]);
    },
    async restore(b) {
      const tx = db.transaction(['cards', 'log', 'meta', 'media'], 'readwrite');
      const cards = tx.objectStore('cards');
      const log = tx.objectStore('log');
      await Promise.all([cards.clear(), log.clear()]);
      await Promise.all([
        ...b.cards.map((c) => cards.put(c)),
        ...b.log.map((e) => log.add(e)),
        ...b.media.map((x) => tx.objectStore('media').put(x)),
        tx.objectStore('meta').put(b.settings, 'settings'),
        tx.done,
      ]);
    },
  };
}
