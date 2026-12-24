// The Library tab: search, the word list, a word's page, the stories, and reading your own text.
import type { Item } from '../core/types.ts';
import { cardKey, type CardRecord } from '../core/progress.ts';
import { readText, textStats, type Piece, type Story, type TextStats } from '../core/reader.ts';
import { NEW } from '../core/srs.ts';
import { formTables, singleForms, type FormTable } from '../lang/tables.ts';
import { html, raw, type Html } from './html.ts';
import { icon, mascot, type IconName } from './icons.ts';
import { count, interval, wordTags } from './format.ts';
import { backLink, examples, meaningOf, speakButton, standing, trickyChip, trickyWord, withArticle, wordRow } from './parts.ts';
import { LISTEN } from '../content/listen.ts';
import { wordOf, type Data, type LibraryState, type WordFilter } from './state.ts';

/* ---------- The first page: search and what there is ---------- */

export function libraryView(d: Data, s: LibraryState): Html {
  return html`<div class="view">
    <h1 class="large" tabindex="-1">Library</h1>
    <div class="answer search">${icon('search')}
      <input id="q" type="search" value="${s.query}" placeholder="${d.pack.name} or English" aria-label="Search words in ${d.pack.name} or English" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="search">
      <button type="button" class="clear" data-act="search-clear" aria-label="Clear search">${icon('x')}</button>
    </div>
    <div id="results">${resultsView(d, s)}</div>
  </div>`;
}

export function resultsView(d: Data, s: LibraryState): Html {
  const q = s.query.trim();
  if (!q) return tiles(d);
  const found = d.index?.find(q, d.forms ?? undefined) ?? [];
  if (!found.length) {
    return html`<p class="notice" role="status">Nothing for “${q}” in the ${d.kindTotal.word?.toLocaleString('en-US')} words of this pack.</p>`;
  }
  return html`<p class="sr-only" role="status">${count(found.length, 'word')} found</p>
    <div class="list">${found.map((f) => wordRow(d, f.item, f.form ? `(${q.toLowerCase()})` : undefined))}</div>`;
}

function tiles(d: Data): Html {
  const words = d.kindTotal.word ?? 0;
  const grammar = d.kindTotal.grammar ?? 0;
  const tile = (href: string, ic: IconName, color: string, title: string, sub: string) =>
    html`<a class="tile go ${color}" href="${href}">${icon(ic)}<b>${title}</b><span>${sub}</span></a>`;
  return html`<div class="tiles lib">
    ${d.stories === null ? '' : tile('#stories', 'story', 'pink', 'Stories', 'pictures and a narrator')}
    ${tile('#words', 'list', 'mint', 'Words', `all ${words.toLocaleString('en-US')}, by how common`)}
    ${grammar ? tile('#grammar', 'book', 'lemon', 'Grammar', count(grammar, 'pattern')) : ''}
    ${LISTEN[d.pack.lang] ? tile('#listen', 'music', 'sky', 'Songs & shows', 'picked by learner guides') : ''}
    ${d.matcher.spaced && d.forms !== null ? tile('#text', 'text', 'mint', 'Your own text', 'paste it, tap any word') : ''}
  </div>`;
}

/* ---------- Word list ---------- */

const FILTERS: { id: WordFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'learning', label: 'Learning' },
  { id: 'known', label: 'Known' },
  { id: 'tricky', label: 'Tricky' },
  { id: 'new', label: 'To come' },
];
const EMPTY: Record<WordFilter, string> = {
  all: 'No words in this pack.',
  learning: 'Nothing in learning right now.',
  known: 'No known words yet. They show up here once a review has gone well.',
  tricky: 'No tricky words. A word gets here after you forget it four times.',
  new: 'You’ve started every word in this pack.',
};

export function wordListView(d: Data, s: LibraryState): Html {
  const words = d.pack.items.filter((i) => i.kind === 'word');
  const list = words.filter((i) => s.filter === 'all' || (s.filter === 'tricky' ? trickyWord(d, i.id) : standing(d, i.id) === s.filter));
  const shown = list.slice(0, s.shown);
  return html`<div class="view">${backLink('#library', 'Library')}
    <h1 class="large" tabindex="-1">Words</h1>
    <div class="chips filters" role="group" aria-label="Show">
      ${FILTERS.map((f) => html`<button class="chip${s.filter === f.id ? ' on' : ''}" data-act="word-filter" data-filter="${f.id}" aria-pressed="${s.filter === f.id}">${f.label}</button>`)}
    </div>
    <p class="sub">${count(list.length, 'word')}${s.filter === 'all' || s.filter === 'new' ? ', the most useful first' : ''}</p>
    ${shown.length ? html`<div class="list">${shown.map((i) => wordRow(d, i))}</div>` : html`<p class="notice">${EMPTY[s.filter]}</p>`}
    ${list.length > shown.length ? html`<button class="btn soft" data-act="word-more">Show 50 more</button>` : ''}
  </div>`;
}

/* ---------- A word's page ---------- */

const MODE_NAME = { read: 'Reading', listen: 'Listening', write: 'Typing' } as const;

/** When a word's cards come back, and how often each was forgotten. */
function schedule(d: Data, item: Item): Html {
  const now = Date.now();
  const cards = (['read', 'listen', 'write'] as const).flatMap((m) => d.cards.get(cardKey(item.id, m)) ?? []);
  if (!cards.length) return html``;
  const when = (c: CardRecord) => {
    const ms = c.srs.dueAt.getTime() - now;
    return c.srs.state === NEW ? 'not tried yet' : ms <= 0 ? 'due now' : `back in ${interval(ms)}`;
  };
  return html`<p class="group-h">Your cards</p>
    <div class="list">${cards.map((c) => html`<div class="li"><span>${MODE_NAME[c.mode]}</span><span class="meta">${when(c)}${c.srs.lapses ? ` · forgotten ${c.srs.lapses}×` : ''}</span></div>`)}</div>`;
}

function formTable(d: Data, item: Item, t: FormTable): Html {
  const cell = (slot: string) => d.forms?.slot(item.id, slot);
  const rows = t.rows.filter((r) => r.slots.some(cell));
  if (!rows.length) return html``;
  return html`<div class="card forms"><table>
    <caption><b>${t.title}</b> <span class="sub">${t.hint}</span></caption>
    ${t.columns ? html`<thead><tr><td></td>${t.columns.map((c) => html`<th scope="col">${c}</th>`)}</tr></thead>` : ''}
    <tbody>${rows.map((r) => html`<tr><th scope="row"${raw(d.pack.lang === 'pt' ? ' lang="pt"' : '')}>${r.label}</th>${r.slots.map((slot) => html`<td lang="${d.pack.lang}">${cell(slot) ?? '–'}</td>`)}</tr>`)}</tbody>
  </table></div>`;
}

/** Tables shown at once; the rarer ones open on a tap. */
const FIRST_TABLES = 3;

function forms(d: Data, item: Item): Html {
  if (!d.forms?.hasTable(item.id)) return html``;
  const tables = formTables(d.pack.lang).map((t) => formTable(d, item, t)).filter((t) => t.__html);
  const single = singleForms(d.pack.lang).flatMap(({ slot, label }) => {
    const f = d.forms!.slot(item.id, slot);
    return f ? [html`<span><small>${label}</small> <b lang="${d.pack.lang}">${f}</b></span>`] : [];
  });
  return html`<p class="group-h">Forms</p>
    ${single.length ? html`<div class="card singles">${single}</div>` : ''}
    <div class="formgrid">${tables.slice(0, FIRST_TABLES)}</div>
    ${tables.length > FIRST_TABLES ? html`<details class="more"><summary>More forms</summary><div class="formgrid">${tables.slice(FIRST_TABLES)}</div></details>` : ''}`;
}

export function wordView(d: Data, id: string, from?: LibraryState['from']): Html {
  const item = d.byId.get(id);
  const back = backLink(from?.href ?? '#words', from?.label ?? 'Words');
  if (!item || item.kind !== 'word') return html`<div class="view">${back}<p class="notice">That word isn’t in this pack.</p></div>`;
  const card = d.cards.get(cardKey(id, 'read'));
  const queued = !card && d.settings.next?.includes(id);
  const st = standing(d, id);
  const tags = wordTags(item.pos, item.info);
  return html`<div class="view">${back}
    <div class="card">
      <div class="chips">
        <span class="chip ${st === 'known' ? 'mint' : st === 'learning' ? 'sky' : ''} caps">${st === 'known' ? 'Known' : st === 'learning' ? 'Learning' : queued ? 'Next in line' : 'To come'}</span>
        ${item.rank ? html`<span class="chip caps">#${item.rank.toLocaleString('en-US')} most common</span>` : ''}
        ${trickyChip(card)}
      </div>
      <div class="wordrow"><h1 class="word" lang="${d.pack.lang}" tabindex="-1">${withArticle(item)}</h1>${speakButton(d, wordOf(item))}</div>
      ${item.reading ? html`<div class="reading" lang="${d.pack.lang}">${item.reading}</div>` : ''}
      ${item.ipa ? html`<div class="ipa" aria-hidden="true">/${item.ipa}/</div>` : ''}
      <div class="meaning">${item.gloss.join(' · ')}</div>
      ${tags.length ? html`<div class="tags">${tags.map((t) => html`<span>${t}</span>`)}</div>` : ''}
    </div>
    ${card
      ? ''
      : html`<div class="duo">${queued ? '' : html`<button class="btn soft" data-act="learn-next" data-id="${id}">Learn next</button>`}<button class="btn soft" data-act="word-known" data-id="${id}">I know this</button></div>`}
    <div class="exs">${examples(d, item.examples)}</div>
    ${forms(d, item)}
    ${card
      ? html`<p class="group-h">Your note</p>
        <textarea id="note" class="field" rows="2" maxlength="500" data-change="note" data-id="${id}" aria-label="Your note on this word" placeholder="A picture, a rhyme, where you met it…">${card.note ?? ''}</textarea>`
      : ''}
    ${schedule(d, item)}
  </div>`;
}

/* ---------- Texts with words to tap ---------- */

const STATE_LABEL: Record<string, string> = { known: 'known', learning: 'learning', new: 'new', rare: 'not in the pack', name: 'a name' };

/** A text whose words can be tapped, each underlined by how well you know it. */
const words = (d: Data, pieces: readonly Piece[], s: LibraryState) =>
  html`<p class="reader" lang="${d.pack.lang}">${pieces.map((p, i) =>
    p.word
      ? html`<button type="button" class="tw ${p.word.state}${s.tapped?.at === i ? ' on' : ''}" data-act="tap" data-i="${i}" aria-label="${p.text}, ${STATE_LABEL[p.word.state]}">${p.text}</button>`
      : p.text,
  )}</p>`;

const LEGEND = html`<p class="legend sub"><span class="tw learning">learning</span> <span class="tw new">new, in the pack</span> <span class="tw rare">rarer</span></p>`;

/** The word tapped in a text: what it means, and what to do with it. */
export function peekView(d: Data, s: LibraryState): Html {
  const t = s.tapped;
  if (!t) return html``;
  const items = t.ids.flatMap((id) => d.byId.get(id) ?? []).slice(0, 3);
  const close = html`<button class="x" data-act="peek-close" aria-label="Close">${icon('x')}</button>`;
  if (!items.length) {
    return html`<div class="card peek" role="status"><div class="wordrow"><b class="pw" lang="${d.pack.lang}">${t.text}</b>${speakButton(d, t.text, 'sm')}${close}</div>
      <p class="sub">A name, or rarer than the words in this pack. The English shows what it means here.</p></div>`;
  }
  const same = (i: Item) => d.matcher.key(i.text) === d.matcher.key(t.text);
  return html`<div class="card peek" role="status">
    <div class="wordrow"><b class="pw" lang="${d.pack.lang}">${t.text}</b>${speakButton(d, t.text, 'sm')}${close}</div>
    ${items.map((i) => html`<div class="pi"><p>${same(i) && !i.article ? '' : html`<b lang="${d.pack.lang}">${withArticle(i)}</b> · `}${meaningOf(i)}</p>
      <div class="pa">${standing(d, i.id) === 'new' && !d.settings.next?.includes(i.id) ? html`<button class="mini-btn" data-act="learn-next" data-id="${i.id}">Learn next</button>` : ''}<a class="mini-btn" href="#word/${encodeURIComponent(i.id)}">Open</a></div></div>`)}
  </div>`;
}

const sure = (x: number) => `${Math.round(x * 100)}%`;

/** How much of a text you know already, and a way to learn the rest. */
function textCard(d: Data, stats: TextStats, what: string): Html {
  return html`<div class="card textcard"><div><b class="big">${sure(stats.known)}</b><p class="sub">of the words ${what} are ones you know</p></div>
    ${stats.fresh.length
      ? html`<button class="btn soft" data-act="learn-many">${stats.fresh.length > 10 ? `Learn 10 of its ${stats.fresh.length} new words next` : `Learn its ${count(stats.fresh.length, 'new word')} next`}</button>`
      : ''}</div>`;
}

/* ---------- Stories ---------- */

/** A story's files: page 0 is the cover, saved as 01. */
export const storyFile = (lang: string, id: string, page: number, ext: 'jpg' | 'm4a') => `stories/${lang}/${id}/${String(page + 1).padStart(2, '0')}.${ext}`;

const LEVELS: Record<number, string> = { 1: 'First steps', 2: 'Short sentences', 3: 'Short stories', 4: 'Longer stories', 5: 'Whole tales' };
const allText = (st: Story) => st.pages.map((p) => p.text).join('\n');
const storyStats = (d: Data, st: Story) => (d.forms ? textStats(readText(allText(st), d.forms, d.matcher, d.cards)) : undefined);
const isRead = (d: Data, st: Story) => !!d.settings.read?.includes(`${d.pack.lang}:${st.id}`);

const waiting = (back: Html) => html`<div class="view">${back}${mascot('happy', 96, 'mid')}<p class="hint" role="status">Loading…</p></div>`;

/** The next story to read: the first one of the easiest level that isn't read yet. */
export const nextStory = (d: Data): Story | undefined => d.stories?.stories.find((st) => !isRead(d, st));

export function storiesView(d: Data): Html {
  const back = backLink('#library', 'Library');
  if (d.stories === undefined || d.forms === undefined) return waiting(back);
  if (!d.stories) return html`<div class="view">${back}<p class="notice">No stories for ${d.pack.name} yet.</p></div>`;
  const { stories } = d.stories;
  const read = stories.filter((st) => isRead(d, st)).length;
  const levels = [...new Set(stories.map((st) => st.level))].sort();
  return html`<div class="view">${back}
    <h1 class="large" tabindex="-1">Stories</h1>
    <p class="sub">Picture stories read aloud. Tap any word for its meaning.${read ? ` ${read} of ${stories.length} read.` : ''}</p>
    ${levels.map((l) => html`<p class="group-h">Level ${l} · ${LEVELS[l]}</p>
      <div class="list">${stories.filter((st) => st.level === l).map((st) => {
        const stats = storyStats(d, st);
        return html`<a class="li story" href="#story/${st.id}">
          <img src="${storyFile(d.pack.lang, st.id, 0, 'jpg')}" alt="" width="56" height="56" loading="lazy">
          <span class="pk"><b lang="${d.pack.lang}">${st.title}</b><span class="by">${st.en}</span><span class="by">${stats ? `${stats.words} words · you know ${sure(stats.known)}` : ''}</span></span>
          ${isRead(d, st) ? html`<span class="ic done">${icon('check')}</span><span class="sr-only">(read)</span>` : icon('chev', 'chev')}</a>`;
      })}</div>`)}
    <p class="foot">From Storybooks Brasil and the African Storybook, read by ${stories[0]?.reader}. Each story names its author and license.</p>
  </div>`;
}

const credits = (st: Story) =>
  html`<p class="foot">Written by ${st.by}, pictures by ${st.art}, translated by ${st.translator}, read by ${st.reader}. <a href="${st.url}" target="_blank" rel="noopener noreferrer">${st.license}, Storybooks Brasil</a>. Pictures and sound made smaller for this app.</p>`;

export function storyView(d: Data, id: string, s: LibraryState): Html {
  const back = backLink('#stories', 'Stories');
  if (d.stories === undefined || d.forms === undefined) return waiting(back);
  const st = d.stories?.stories.find((x) => x.id === id);
  if (!st || !d.forms) return html`<div class="view">${back}<p class="notice">That story isn’t in this pack.</p></div>`;
  const lang = d.pack.lang;
  const n = st.pages.length;
  const picture = html`<img class="picture" src="${storyFile(lang, st.id, Math.min(s.page, n), 'jpg')}" alt="" width="640" height="480">`;
  const listen = html`<div class="pills"><button class="pill" data-act="story-play">${icon('speaker')}Listen</button><button class="pill" data-act="story-play" data-slow="1">Slow</button></div>`;
  const stats = storyStats(d, st)!;

  if (s.page === 0) {
    return html`<div class="view story-page">${back}
      ${picture}
      <div class="center"><h1 class="gtitle" lang="${lang}" tabindex="-1">${st.title}</h1><p class="sub">${st.en}</p></div>
      ${listen}
      ${textCard(d, stats, 'in this story')}
      <button class="btn primary" data-act="story-next">Start reading<span class="btn-meta">${count(n, 'page')}</span></button>
      ${credits(st)}
    </div>`;
  }
  if (s.page > n) {
    return html`<div class="view story-page">${back}
      ${mascot('cheer', 150, 'mid')}
      <div class="center"><h1 class="large" lang="${lang}" tabindex="-1">Fim!</h1><p class="sub">${count(stats.words, 'word')} read: <span lang="${lang}">${st.title}</span></p></div>
      ${textCard(d, stats, 'in it')}
      <button class="btn soft" data-act="story-again">Read it again</button>
      <a class="btn primary" href="#stories">More stories</a>
      ${credits(st)}
    </div>`;
  }
  const p = st.pages[s.page - 1];
  const pieces = readText(p.text, d.forms, d.matcher, d.cards);
  return html`<div class="view story-page">
    <div class="sessionbar"><a class="x" href="#stories" aria-label="Back to the stories">${icon('x')}</a>
      <div class="bar" role="progressbar" aria-label="Page" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${s.page}"><i style="width:${((100 * s.page) / n).toFixed(1)}%"></i></div><span aria-hidden="true">${s.page}/${n}</span></div>
    ${picture}
    <h1 class="sr-only" tabindex="-1">${st.title}, page ${s.page} of ${n}</h1>
    ${words(d, pieces, s)}
    ${s.english ? html`<p class="en story-en">${p.en}</p>` : ''}
    <div class="pills"><button class="pill" data-act="story-play">${icon('speaker')}Listen</button><button class="pill" data-act="story-play" data-slow="1">Slow</button><button class="pill plain" data-act="story-english" aria-pressed="${s.english}">${s.english ? 'Hide English' : 'English'}</button></div>
    <div id="peek">${peekView(d, s)}</div>
    <div class="spacer"></div>
    <div class="duo"><button class="link" data-act="story-prev">Back</button><button class="btn primary" data-act="story-next">${s.page === n ? 'Finish' : 'Next page'}</button></div>
  </div>`;
}

/* ---------- Your own text ---------- */

export function ownTextView(d: Data, s: LibraryState): Html {
  const back = backLink('#library', 'Library');
  if (d.forms === undefined) return waiting(back);
  if (!d.forms || !d.matcher.spaced) return html`<div class="view">${back}<p class="notice">Reading your own text doesn’t work for ${d.pack.name} yet.</p></div>`;
  if (!s.reading || !s.text.trim()) {
    return html`<div class="view">${back}
      <h1 class="large" tabindex="-1">Your own text</h1>
      <p class="sub">Paste a message, an article or a song in ${d.pack.name}. You’ll see which words you know, and can tap the others.</p>
      <textarea id="own-text" class="field" rows="10" lang="${d.pack.lang}" aria-label="Your text in ${d.pack.name}" placeholder="…" spellcheck="false">${s.text}</textarea>
      <button class="btn primary" data-act="text-read">Read it</button>
      <p class="foot">The text stays on this device, and is gone when you close the app.</p>
    </div>`;
  }
  const pieces = readText(s.text, d.forms, d.matcher, d.cards);
  const stats = textStats(pieces);
  return html`<div class="view">${back}
    <h1 class="large" tabindex="-1">Your own text</h1>
    ${stats.words ? textCard(d, stats, 'here') : html`<p class="notice">There are no words in that.</p>`}
    <div class="card">${words(d, pieces, s)}</div>
    ${LEGEND}
    <div id="peek">${peekView(d, s)}</div>
    <button class="btn soft" data-act="text-edit">Change the text</button>
  </div>`;
}
