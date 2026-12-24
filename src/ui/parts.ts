// Small pieces shared by the screens.
import type { Example, Item } from '../core/types.ts';
import { cardKey, type CardRecord } from '../core/progress.ts';
import { isKnown } from '../core/srs.ts';
import { isTricky } from '../core/study.ts';
import { html, raw, type Html } from './html.ts';
import { icon, type IconName } from './icons.ts';
import { sayable, wordOf, type Data } from './state.ts';
import { canHear } from './audio.ts';

/** Marks the element that gets focus when a screen opens, so a screen reader starts there. */
export const FOCUS = raw(' data-focus tabindex="-1"');
export const focusIf = (on: boolean) => (on ? FOCUS : '');

/** Target-language text, tagged with its language so screen readers switch voice. */
export const tl = (d: Data, text: string | Html) => html`<span lang="${d.pack.lang}">${text}</span>`;

/** A word with its article in front, when it has one: "a casa". The article shows the gender. */
export const withArticle = (item: Item): Html => html`${item.article ? html`<span class="art">${item.article} </span>` : ''}${wordOf(item)}`;

export const meaningOf = (item: Item) => item.gloss.slice(0, 3).join(' · ');

/** A sentence with the taught word highlighted, or blanked out for a typing test. */
export function sentence(d: Data, ex: Example, mode: 'mark' | 'blank' = 'mark'): Html {
  if (!ex.focus) return tl(d, ex.text);
  const [a, b] = ex.focus;
  const word = ex.text.slice(a, b);
  const mid =
    mode === 'mark'
      ? html`<mark>${word}</mark>`
      : html`<span class="blank" style="width:${Math.max(3, [...word].length) * 0.62}em" role="img" aria-label="blank"></span>`;
  return tl(d, html`${ex.text.slice(0, a)}${mid}${ex.text.slice(b)}`);
}

/**
 * Round "read aloud" button; app.ts plays `text` when it is tapped (slowly on the second tap). With no
 * recording and no voice for the language it looks switched off, and a tap says how to add one.
 */
export const speakButton = (d: Data, text: string, size: '' | 'sm' | 'xl' = '') => {
  const on = canHear(d, text);
  return html`<button type="button" class="speak ${size}${on ? '' : ' off'}" data-act="speak" data-say="${sayable(d, text)}" aria-label="${on ? 'Read aloud' : `Read aloud: no ${d.pack.name} voice on this device yet`}">${icon('speaker')}</button>`;
};

const CREDIT: Record<string, string> = { tatoeba: 'Sentences: Tatoeba (CC BY 2.0 FR)' };

/** Example sentence card: sentence (highlighted), its translation and a speaker; `credit` adds where it's from. */
export function exampleCard(d: Data, ex: Example, credit = false): Html {
  const from = credit ? CREDIT[ex.src.split(':')[0]] : undefined;
  return html`<div class="card ex"><div class="ex-row"><div><p class="ru">${sentence(d, ex)}</p><p class="en">${ex.en}</p></div>${speakButton(d, ex.text, 'sm')}</div>${from ? html`<p class="src">${from}</p>` : ''}</div>`;
}

/** Example cards, with the source credit on the last one. */
export const examples = (d: Data, list: readonly Example[]) => list.map((e, i) => exampleCard(d, e, i === list.length - 1));

/** Where you are with an item: known, still learning, or not started. */
export type Standing = 'known' | 'learning' | 'new';
export function standing(d: Data, id: string): Standing {
  const c = d.cards.get(cardKey(id, 'read'));
  return !c ? 'new' : isKnown(c.srs) ? 'known' : 'learning';
}

/** Any of the word's cards has been forgotten several times. */
export const trickyWord = (d: Data, id: string) => (['read', 'listen', 'write'] as const).some((m) => isTricky(d.cards.get(cardKey(id, m))));

export const trickyChip = (c: CardRecord | undefined) =>
  isTricky(c) ? html`<span class="chip lemon">${icon('flag')}Tricky · forgotten ${c!.srs.lapses}×</span>` : '';

/** Your own note on a word, on the answer side. */
export const ownNote = (c: CardRecord | undefined) => (c?.note ? html`<p class="mynote"><span class="sr-only">Your note: </span>${c.note}</p>` : '');

const STANDING: Record<Standing, { icon: IconName; cls: string; label: string }> = {
  known: { icon: 'check', cls: 'done', label: 'known' },
  learning: { icon: 'dot', cls: 'now', label: 'learning' },
  new: { icon: 'dot', cls: 'lock', label: 'to come' },
};

/** A word in a list: how you stand with it, the word, its meaning. */
export function wordRow(d: Data, item: Item, extra?: string): Html {
  const st = STANDING[standing(d, item.id)];
  return html`<a class="li wordli" href="#word/${encodeURIComponent(item.id)}">
    <span class="ic ${st.cls}">${icon(st.icon)}</span>
    <span class="pk"><span class="t"><b lang="${d.pack.lang}">${withArticle(item)}</b>${extra ? html` <span class="by">${extra}</span>` : ''}</span><span class="by">${meaningOf(item)}</span></span>
    <span class="sr-only">(${st.label})</span>
    ${trickyWord(d, item.id) ? html`<span class="meta due">tricky</span>` : item.rank ? html`<span class="meta">#${item.rank.toLocaleString('en-US')}</span>` : ''}
    ${icon('chev', 'chev')}</a>`;
}

/** Keys for the letters a plain keyboard lacks; they type into the field above them. */
export function accentKeys(d: Data): Html {
  const keys: Record<string, string> = { pt: 'á â ã à ç é ê í ó ô õ ú' };
  const list = keys[d.pack.lang];
  return list
    ? html`<div class="accents" role="group" aria-label="Letters with accents" lang="${d.pack.lang}">${list.split(' ').map((ch) => html`<button type="button" data-act="accent" data-ch="${ch}">${ch}</button>`)}</div>`
    : html``;
}

export const backLink = (href: string, label: string) => html`<a class="back" href="${href}">${icon('back')}${label}</a>`;

/** Coverage ring, `share` 0–1. */
export function ring(share: number, size = 96, label = true): Html {
  const c = 2 * Math.PI * 38;
  return html`<svg class="ring" width="${size}" height="${size}" viewBox="0 0 96 96" aria-hidden="true" focusable="false">
    <circle cx="48" cy="48" r="38" fill="none" stroke="var(--track)" stroke-width="11"/>
    ${share > 0 ? html`<circle class="arc" cx="48" cy="48" r="38" fill="none" stroke="url(#g-ring)" stroke-width="11" stroke-linecap="round" stroke-dasharray="${(share * c).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 48 48)"/>` : ''}
    ${label ? html`<text x="48" y="54" text-anchor="middle" font-size="18" font-weight="700" fill="var(--ink)">${Math.round(share * 100)}%</text>` : ''}
  </svg>`;
}
