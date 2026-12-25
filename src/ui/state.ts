// What the screens read: the loaded pack, your progress, and the running session. Owned by app.ts.
import type { Example, Item, Pack } from '../core/types.ts';
import type { CardRecord, ReviewEntry, Settings } from '../core/progress.ts';
import type { Srs } from '../core/srs.ts';
import type { Session, Summary } from '../core/session.ts';
import type { Verdict } from '../core/answer.ts';
import type { checkDictation, DrillKind, Question } from '../core/drills.ts';
import type { Forms } from '../core/forms.ts';
import type { Line, MediaItem, MediaKind } from '../core/lyrics.ts';
import type { StoriesFile } from '../core/reader.ts';
import type { WordIndex } from '../core/search.ts';
import type { Matcher } from '../lang/index.ts';
import type { Graded } from '../core/study.ts';
import type { Store } from '../store.ts';
import type { Html } from './html.ts';
import { ruPlain } from '../lang/ru.ts';

export interface Data {
  pack: Pack;
  byId: Map<string, Item>;
  /** Letters and grammar: how many words come before the item in teaching order. */
  wordsBefore: Map<string, number>;
  /** Position among items of the same kind, 1-based (letter 8 of 33). */
  kindIndex: Map<string, number>;
  kindTotal: Record<string, number>;
  /** Recordings of words: lookup key → file. */
  recorded: Map<string, string>;
  settings: Settings;
  cards: Map<string, CardRecord>;
  log: ReviewEntry[];
  /** Grades cards (spreads due dates a little). */
  srs: Srs;
  /** Shows each grade button's interval (no spreading, so the label is stable). */
  preview: Srs;
  matcher: Matcher;
  store: Store;
  /** Every form of every word, once a screen needed it; null when this language has no such file. */
  forms?: Forms | null;
  /** The stories, once a screen needed them; null when this language has none. */
  stories?: StoriesFile | null;
  /** Built on the first search. */
  index?: WordIndex;
  /** Your songs and shows, in every language, newest first. */
  media: MediaItem[];
  /** Ids of the ones whose sound or video is on this device. */
  sounds: Set<string>;
}

/** `media` pages by their id: none (the shelf), "add", "<item>", "<item>/listen", "<item>/tap", "<item>/change". */
export type LibraryPage = 'words' | 'word' | 'stories' | 'story' | 'grammar' | 'listen' | 'media';
export type Route =
  | { tab: 'today' | 'practice' | 'progress' }
  | { tab: 'library'; page?: LibraryPage; id?: string }
  | { tab: 'settings'; page?: 'sources' | 'backup' };

/** What a word list shows. */
export type WordFilter = 'all' | 'learning' | 'known' | 'tricky' | 'new';

/** What you typed, picked or opened in the Library. Kept in memory only. */
export interface LibraryState {
  query: string;
  filter: WordFilter;
  /** Rows shown in the word list so far. */
  shown: number;
  /** The open story's page: 0 is its cover, one past the last page is the end. */
  page: number;
  /** Where a word's page was opened from, for its back link. */
  from?: { href: string; label: string };
  /** The English under a story page shows. */
  english: boolean;
  /** The word tapped in a text: the piece's place, the text and the pack items it can be. */
  tapped?: { at: number; text: string; ids: readonly string[] };
}

/** A song or show being added or changed. */
export interface Draft {
  /** The item being changed; none while adding. */
  id?: string;
  way: 'paste' | 'files';
  kind: MediaKind;
  title: string;
  /** Its words as typed, or as they were in the file. */
  text: string;
  /** Changing: the text as it was, to tell whether the words changed at all. */
  was?: string;
  /** The file the words came from. */
  wordsName?: string;
  /** English subtitles, and the file they came from. */
  en?: { name: string; lines: Line[] };
  sound?: { file: File; video: boolean };
  /** Changing: delete the sound it has. */
  noSound?: boolean;
  /** Files are being read, or it is being saved. */
  busy?: boolean;
}

/** Your songs and shows (src/songs.ts). Kept in memory only. */
export interface SongsState {
  filter: 'all' | MediaKind;
  draft?: Draft;
  /** The player: the line being sung, and its switches. */
  line: number;
  playing: boolean;
  slow: boolean;
  repeat: boolean;
  english: boolean;
  /** Tapping along: when each line so far started. The next one to tap is `marks.length`. */
  marks: number[];
  begun: boolean;
}

/** A drill being done (src/drill.ts). */
export interface DrillRun {
  kind: DrillKind;
  questions: Question[];
  at: number;
  startedAt: number;
  /** Whether each question was right the first time; missed ones are asked once more at the end. */
  first: Map<Question, boolean>;
  /** The answer is showing, and whether yours was right. */
  checked: boolean;
  right?: boolean;
  /** Choices: the option picked. */
  picked?: string;
  /** Sentence building: places in `tiles` of the words picked, in order. */
  order: number[];
  /** Fill the gap: the one song or show it is about, or none for all of them. */
  media?: string;
  /** Dictation: the text typed, and each word of the sentence marked once it's checked. */
  typed: string;
  marks?: ReturnType<typeof checkDictation>['words'];
  /** Say it: recording now, or your take as an address to play. */
  recording?: boolean;
  take?: string;
}

/** Recordings and stories kept on this device for offline use (src/media.ts). */
export interface MediaState {
  /** Files of the language in use and their size; undefined until known, null when there are none. */
  files?: { n: number; bytes: number } | null;
  saved: number;
  /** Being downloaded now. */
  busy: boolean;
}

export interface Run {
  s: Session;
  /** Reading or listening test: the answer side is showing. */
  revealed: boolean;
  /** Typing test: the text typed so far, and the verdict once checked. */
  typed: string;
  verdict?: Verdict;
  /** The verdict was "close" because the dictionary form was typed. */
  dictForm?: boolean;
  /** The verdict was "close" because only the tones or accents were wrong. */
  marksOff?: boolean;
  /** Handwriting: the letter has been traced and is now written from memory (`revealed`: comparing). */
  traced: boolean;
  /** Handwriting: the pen strokes on the pad. */
  strokes: Stroke[];
}

/** One pen stroke: points 0–1 across and down the writing pad. */
export type Stroke = [number, number][];

export interface Done {
  summary: Summary;
  coverageBefore: number;
  coverageAfter: number;
  streak: number;
  dueTomorrow: number;
  /** What the new items were: "words", "letter", "items"… */
  newWhat: string;
  /** Listening and typing cards this session unlocked. */
  unlocked: CardRecord[];
  /** A practice run's title; its summary says nothing was saved. */
  practice?: string;
}

/** Languages the app knows about, the main one first. `forms` and `stories`: the pack comes with those files. */
export const LANGS = [
  { code: 'pt', name: 'Portuguese', native: 'Português', tts: 'pt-BR', forms: true, stories: true, hello: 'Oi!', cheer: 'Muito bem!' },
  { code: 'ru', name: 'Russian', native: 'Русский', tts: 'ru-RU', forms: true, stories: false, hello: 'Приве́т!', cheer: 'Отли́чно!' },
  { code: 'ja', name: 'Japanese', native: '日本語', tts: 'ja-JP', forms: false, stories: false, hello: 'こんにちは！', cheer: 'よくできました！' },
  { code: 'zh', name: 'Chinese', native: '中文', tts: 'zh-CN', forms: false, stories: false, hello: '你好！', cheer: '太棒了！' },
] as const;

export const langInfo = (code: string) => LANGS.find((l) => l.code === code) ?? LANGS[0];

/** What the parts of the app outside app.ts (drills, library, offline media) use to talk to it. */
export interface Shell {
  data(): Data | undefined;
  route(): Route;
  /** Draws the screen again: a new one, or the same one with a value changed. */
  show(focus?: 'screen' | 'keep'): void;
  /** Draws one part of the screen again and leaves the rest (and the keyboard focus) alone. */
  patch(selector: string, view: Html): void;
  toast(text: string, action?: { label: string; run: () => void }): void;
  /** Reads a text aloud; with no way to, says how to add a voice (unless `quiet`). */
  say(text: string, o?: { slow?: boolean; quiet?: boolean }): void;
  saveSettings(patch: Partial<Settings>): Promise<void>;
  /** Keeps a grade; returns how to take it back. */
  commit(res: Graded): () => void;
  /** Sparkles over an element, for a right answer. */
  sparkle(selector: string, big?: boolean): void;
}

/** What the pack calls its `letter` items: "Alphabet" (Russian) or "Sounds" (Portuguese). */
export const lettersName = (d: Data) => d.pack.letters ?? 'Alphabet';

/** Your songs and shows in the language in use. */
export const myMedia = (d: Data): MediaItem[] => d.media.filter((x) => x.lang === d.pack.lang);

/** The word as shown: with stress marks where the pack has them. */
export const wordOf = (item: Item) => item.stressed ?? item.text;

/** Text to read aloud: Russian without stress marks (they can confuse voices), other languages as is. */
export const sayable = (d: Data, text: string) => (d.pack.lang === 'ru' ? ruPlain(text) : text);

/** The example to show for a card, rotating as the card is reviewed so the context varies. */
export function pickExample(item: Item, card: CardRecord | undefined, needFocus = false): Example | undefined {
  const pool = needFocus ? item.examples.filter((e) => e.focus) : item.examples;
  if (!pool.length) return undefined;
  return pool[(card?.srs.reps ?? 0) % pool.length];
}

/**
 * A typing test: the sentence with the gap and the word that fills it (the plain word if no sentence marks
 * it). `accepted` adds the word's reading when the gap is the word itself, so kana or pinyin counts too.
 */
export function writeTask(item: Item, card: CardRecord | undefined): { ex?: Example; answer: string; accepted: string[] } {
  const ex = pickExample(item, card, true);
  const answer = ex?.focus ? ex.text.slice(ex.focus[0], ex.focus[1]) : wordOf(item);
  return { ex, answer, accepted: item.reading && answer === item.text ? [answer, item.reading] : [answer] };
}
