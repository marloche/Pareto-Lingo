// Builds public/packs/ru/forms.json: every form of every word in the Russian pack, for search, reading and
// the case drill. It reads the pack that is already there and leaves it untouched, so saved progress and
// the pack's build date stay as they are.
// Run: npm run packs:fetch (once, for the raw sources), then node scripts/build-ru-forms.ts
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { FormsFile } from '../src/core/forms.ts';
import type { Pack } from '../src/core/types.ts';
import { ruKey } from '../src/lang/ru.ts';
import { packForms, sharedSpellings } from './lib/forms-file.ts';
import { creditCounts, loadCorpus, loadLemmas, type Lemma } from './lib/ru-data.ts';
import { COMPOUND_FORMS, EXTRAS, PATCHES } from './lib/ru-extras.ts';

const OUT = 'public/packs/ru/';
if (!existsSync('data/raw/ru/fetched.json')) {
  console.error('Raw sources missing. Run: npm run packs:fetch');
  process.exit(1);
}

const pack = JSON.parse(readFileSync(`${OUT}pack.json`, 'utf8')) as Pack;
const lemmas = new Map(loadLemmas(PATCHES, EXTRAS, COMPOUND_FORMS).map((l) => [l.id, l]));
const words = pack.items.filter((i) => i.kind === 'word').map((i) => {
  const l = lemmas.get(i.id);
  if (!l) throw new Error(`${i.id} is in the pack but not in the sources`);
  return l;
});
const rank = new Map(words.map((l, i) => [l, i]));
const { claim } = creditCounts([...lemmas.values()], loadCorpus());

const CASES = ['nom', 'gen', 'dat', 'acc', 'inst', 'prep'];
const SLOTS = ['sg', 'pl'].flatMap((n) => CASES.map((c) => `${n}_${c}`));
const tables: FormsFile['tables'] = {};
const others: FormsFile['words'] = {};
const byForm = new Map<string, Lemma[]>();
for (const l of words) {
  const forms = [...l.forms];
  for (const [k] of forms) (byForm.get(k) ?? byForm.set(k, []).get(k)!).push(l);
  const table = SLOTS.map((s) => forms.find(([, set]) => set.has(s))?.[0] ?? '');
  const full = l.pos === 'noun' && table.some(Boolean);
  if (full) tables[l.id] = packForms(table).replace(/\|+$/, '');
  const rest = forms.map(([k]) => k).filter((k) => (full ? !table.includes(k) : k !== ruKey(l.bare)));
  if (rest.length) others[l.id] = packForms(rest);
}
// `claim` lists the words of a spelling with the one that took most of its count first.
const shared = sharedSpellings(byForm, (key, l) => -(claim(key)?.indexOf(l) ?? 0), (l) => rank.get(l)!);

const forms: FormsFile = { schema: 1, lang: 'ru', tableOf: 'noun', slots: SLOTS, tables, words: others, shared };
const json = JSON.stringify(forms);
writeFileSync(`${OUT}forms.json`, json);
console.log(`wrote ${OUT}forms.json: ${Object.keys(tables).length} noun tables, ${byForm.size} spellings, ${Object.keys(shared).length} shared; ${(json.length / 1e6).toFixed(2)} million characters`);
