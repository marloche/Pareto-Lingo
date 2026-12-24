// Every form of every pack word, from public/packs/<lang>/forms.json. Search ("fui" finds ir), the reader
// (which words of a text you know) and the verb drills look words up here. It is loaded when first needed.

export interface FormsFile {
  schema: 1;
  lang: string;
  /** The words that have a full table: verbs in Portuguese (tenses), nouns in Russian (cases). */
  tableOf: 'verb' | 'noun';
  /** The forms a table lists, in order: "inf", "ger", "pres_1s"… */
  slots: string[];
  /** Item id → "stem|ending|ending|…", one ending per slot; "-" is the bare stem, "" is no such form. */
  tables: Record<string, string>;
  /** Other words (and odd spellings of the ones above): item id → "stem|ending|ending|…" in no particular order. */
  words: Record<string, string>;
  /** Spellings of several items, where the likeliest one isn't the most frequent word: spelling → item ids, likeliest first. */
  shared: Record<string, string[]>;
}

/** "fal|ar|o|-" → ["falar", "falo", "fal"]; an empty ending stays an empty string. */
export function unpackForms(packed: string): string[] {
  const [stem, ...ends] = packed.split('|');
  return ends.map((e) => (e === '-' ? stem : e ? stem + e : ''));
}

export class Forms {
  private index = new Map<string, string[]>();
  private file: FormsFile;

  /** @param items ids of the pack's words in teaching order, with the lookup key of each one's own text */
  constructor(file: FormsFile, items: readonly { id: string; key: string }[]) {
    this.file = file;
    const add = (key: string, id: string) => {
      if (!key) return;
      const list = this.index.get(key);
      if (!list) this.index.set(key, [id]);
      else if (!list.includes(id)) list.push(id);
    };
    for (const { id, key } of items) {
      add(key, id);
      for (const f of this.all(id)) add(f, id);
    }
    for (const [key, ids] of Object.entries(file.shared)) if (this.index.has(key)) this.index.set(key, [...ids]);
  }

  /** The items a spelling can belong to, likeliest first. The spelling must be a lookup key (lowercase). */
  find(key: string): readonly string[] {
    return this.index.get(key) ?? [];
  }

  /** All spellings of an item, its own text not included unless the file lists it. */
  all(id: string): string[] {
    const table = this.file.tables[id];
    const more = this.file.words[id];
    return [...(table ? unpackForms(table) : []), ...(more ? unpackForms(more) : [])].filter(Boolean);
  }

  /** A word's form in one slot of its table ("pres_1s"), or undefined. */
  slot(id: string, slot: string): string | undefined {
    const table = this.file.tables[id];
    if (!table) return undefined;
    return unpackForms(table)[this.file.slots.indexOf(slot)] || undefined;
  }

  /** The slots a spelling of this word can fill, in table order. */
  slotsOf(id: string, key: string): string[] {
    const table = this.file.tables[id];
    return table ? unpackForms(table).flatMap((f, i) => (f === key ? [this.file.slots[i]] : [])) : [];
  }

  hasTable(id: string): boolean {
    return id in this.file.tables;
  }
}
