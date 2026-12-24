// Finding words in the pack: by the word itself (accents optional), by any of its forms ("fui" finds ir and
// ser), or by an English meaning.
import type { Item } from './types.ts';
import type { Forms } from './forms.ts';
import type { Matcher } from '../lang/index.ts';

export interface Found {
  item: Item;
  /** The query is a form of this word, not the word itself. */
  form?: true;
}

interface Entry {
  item: Item;
  key: string;
  loose: string;
  /** Meanings in lower case, notes in brackets left out. */
  gloss: string[];
}

const bare = (s: string) => s.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();

export class WordIndex {
  private entries: Entry[];
  private byId: Map<string, Entry>;
  private m: Matcher;

  /** @param items the pack's items in teaching order; only words and phrases are searched */
  constructor(items: readonly Item[], m: Matcher) {
    this.m = m;
    this.entries = items
      .filter((i) => i.kind === 'word')
      .map((item) => ({ item, key: m.key(item.text), loose: this.loose(item.text), gloss: item.gloss.map(bare) }));
    this.byId = new Map(this.entries.map((e) => [e.item.id, e]));
  }

  private loose(s: string): string {
    return this.m.loose ? this.m.loose(s) : this.m.key(s);
  }

  /** Best matches first; within a kind of match, the most common words first. */
  find(query: string, forms?: Forms, limit = 60): Found[] {
    const key = this.m.key(query);
    const loose = this.loose(query);
    const en = bare(query);
    if (!key && !en) return [];
    const out = new Map<string, Found>();
    const add = (e: Entry, form = false) => {
      if (!out.has(e.item.id)) out.set(e.item.id, form ? { item: e.item, form: true } : { item: e.item });
    };
    const pick = (want: (e: Entry) => boolean) => {
      for (const e of this.entries) if (want(e)) add(e);
    };
    if (key) {
      pick((e) => e.key === key || (!!e.item.reading && this.m.key(e.item.reading) === key));
      for (const id of forms?.find(key) ?? []) {
        const e = this.byId.get(id);
        if (e) add(e, true);
      }
      pick((e) => e.loose === loose);
    }
    if (en) pick((e) => e.gloss.some((g) => g === en || g === `to ${en}` || `to ${g}` === en));
    if (loose) pick((e) => e.loose.startsWith(loose));
    if (en.length > 1) {
      const word = new RegExp(`(?:^|[^\\p{L}])${en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'u');
      pick((e) => e.gloss.some((g) => word.test(g)));
    }
    if (loose.length > 2) pick((e) => e.loose.includes(loose));
    return [...out.values()].slice(0, limit);
  }
}
