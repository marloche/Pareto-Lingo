// Shared by the forms builders: packs a word's forms the way src/core/forms.ts reads them.

/** ["falar", "falo", "", "fala"] → "fal|ar|o||a": what all the forms start with is written once. */
export function packForms(list: readonly string[]): string {
  const real = list.filter(Boolean);
  let stem = real[0] ?? '';
  for (const f of real) while (!f.startsWith(stem)) stem = stem.slice(0, -1);
  return [stem, ...list.map((f) => (f ? f.slice(stem.length) || '-' : ''))].join('|');
}

/**
 * Spellings that several words share, where the reading people usually mean isn't the most common word
 * ("saia" is sair, not the skirt): spelling → item ids, likeliest first.
 * @param byForm spelling → the words it can be
 * @param weight how often this spelling is that word
 * @param rank   the words' frequency ranks
 */
export function sharedSpellings<L extends { id: string }>(
  byForm: ReadonlyMap<string, readonly L[]>,
  weight: (key: string, word: L) => number,
  rank: (word: L) => number,
): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [key, list] of byForm) {
    if (list.length < 2) continue;
    const order = [...list].sort((a, b) => weight(key, b) - weight(key, a) || rank(a) - rank(b));
    if (order.some((l, i) => i && rank(l) < rank(order[i - 1]))) out[key] = order.map((l) => l.id);
  }
  return out;
}
