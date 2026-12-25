// Backup file: all progress, and the words of your songs and shows (not their sound), as one JSON file. Home-screen apps on iPhone keep their storage apart from
// Safari, so export / import is how progress moves between devices and survives a reinstall.
import { reviveCard } from './srs.ts';
import type { Line, MediaItem } from './lyrics.ts';
import { DEFAULT_SETTINGS, MODES, ymd, type CardRecord, type Mode, type ReviewEntry, type Settings } from './progress.ts';

export interface Backup {
  app: 'pareto-lingo';
  v: 1;
  exportedAt: string;
  settings: Settings;
  cards: CardRecord[];
  log: ReviewEntry[];
  /** Your songs and shows, without their files. Empty in backups from before there were any. */
  media: MediaItem[];
}

/** A backup is due once an answer that's in no backup is this many days old. */
export const BACKUP_DUE_DAYS = 7;
const DAY = 86_400_000;

/**
 * Whether to remind about a backup: only when some answer given after the last backup is at least
 * `days` old, so idle days never nag. Returns the whole days since the last backup (or, with no backup
 * yet, since the oldest answer), or undefined when no backup is due.
 */
export function backupDue(log: readonly ReviewEntry[], lastBackup: number | undefined, now: number, days = BACKUP_DUE_DAYS): number | undefined {
  let oldest = Infinity;
  for (const e of log) if (e.at > (lastBackup ?? -Infinity) && e.at < oldest) oldest = e.at;
  if (oldest === Infinity || now - oldest < days * DAY) return undefined;
  return Math.floor((now - (lastBackup ?? oldest)) / DAY);
}

export function makeBackup(settings: Settings, cards: Iterable<CardRecord>, log: readonly ReviewEntry[], now: Date, media: readonly MediaItem[] = []): Backup {
  return { app: 'pareto-lingo', v: 1, exportedAt: now.toISOString(), settings, cards: [...cards], log: [...log], media: [...media] };
}

/** File name for an export, e.g. pareto-lingo-2026-11-17.json (local date). */
export const backupName = (now: Date) => `pareto-lingo-${ymd(now)}.json`;

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

const time = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : undefined);

/** One song or show from a backup, or nothing when it can't be used. */
function readMedia(x: unknown): MediaItem[] {
  if (!isObj(x) || typeof x.id !== 'string' || !/^[\w-]+$/.test(x.id) || typeof x.lang !== 'string' || typeof x.title !== 'string' || !Array.isArray(x.lines)) return [];
  const lines = x.lines.flatMap((l: unknown): Line[] => {
    if (!isObj(l) || typeof l.text !== 'string' || !l.text) return [];
    const [start, end] = [time(l.start), time(l.end)];
    return [{ text: l.text, ...(start === undefined ? {} : { start }), ...(end === undefined ? {} : { end }), ...(typeof l.en === 'string' ? { en: l.en } : {}), ...(l.gap === true ? { gap: true as const } : {}) }];
  });
  const f = x.file;
  const file = isObj(f) && typeof f.name === 'string' ? { file: { name: f.name, size: time(f.size) ?? 0, ...(f.video === true ? { video: true as const } : {}) } } : {};
  return lines.length ? [{ id: x.id, lang: x.lang, kind: x.kind === 'show' ? 'show' : 'song', title: x.title, lines, added: time(x.added) ?? 0, ...file }] : [];
}

/** Reads a backup file. Throws an Error whose message can be shown as is. */
export function readBackup(text: string): Backup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('This file isn’t a Pareto-Lingo backup (it isn’t JSON).');
  }
  if (!isObj(raw) || raw.app !== 'pareto-lingo') throw new Error('This file isn’t a Pareto-Lingo backup.');
  if (raw.v !== 1) throw new Error(`This backup is from a newer version of the app (format ${String(raw.v)}). Update the app first.`);
  if (!Array.isArray(raw.cards) || !Array.isArray(raw.log)) throw new Error('This backup is damaged (cards or history missing).');

  const cards: CardRecord[] = raw.cards.map((c: unknown, i: number) => {
    if (!isObj(c) || typeof c.key !== 'string' || typeof c.itemId !== 'string' || !MODES.includes(c.mode as Mode) || !isObj(c.srs)) {
      throw new Error(`This backup is damaged (card ${i + 1}).`);
    }
    try {
      return {
        key: c.key,
        itemId: c.itemId,
        mode: c.mode as Mode,
        added: String(c.added ?? ''),
        srs: reviveCard(c.srs as never),
        ...(c.known === true ? { known: true as const } : {}),
        ...(typeof c.note === 'string' && c.note ? { note: c.note } : {}),
      };
    } catch {
      throw new Error(`This backup is damaged (card ${i + 1} has no valid date).`);
    }
  });
  const log: ReviewEntry[] = raw.log.filter(
    (e: unknown): e is ReviewEntry => isObj(e) && typeof e.at === 'number' && typeof e.key === 'string' && [1, 2, 3, 4].includes(e.grade as number),
  );
  const settings: Settings = { ...DEFAULT_SETTINGS, ...(isObj(raw.settings) ? (raw.settings as Partial<Settings>) : {}) };
  return { app: 'pareto-lingo', v: 1, exportedAt: String(raw.exportedAt ?? ''), settings, cards, log, media: Array.isArray(raw.media) ? raw.media.flatMap(readMedia) : [] };
}
