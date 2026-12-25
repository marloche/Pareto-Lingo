// The Practice tab (drills, tricky cards, past lessons, topics) and the drills themselves.
import type { Item } from '../core/types.ts';
import { DRILL_MIN, genderHint, type DrillKind, type Question } from '../core/drills.ts';
import { handwriting, HAND_RUN } from '../core/hand.ts';
import { pastLessons, topics, TOPIC_RUN, trickySet } from '../core/practice.ts';
import { cardKey } from '../core/progress.ts';
import { html, raw, type Html } from './html.ts';
import { icon, mascot, type IconName } from './icons.ts';
import { count, dayLabel } from './format.ts';
import { accentKeys, FOCUS, focusIf, meaningOf, sentence, speakButton, tl } from './parts.ts';
import { allowCards, canHear, canRecord } from './audio.ts';
import { canSpeak } from './speech.ts';
import { art, partOf } from './views-songs.ts';
import { langInfo, lettersName, myMedia, wordOf, type Data, type DrillRun } from './state.ts';

interface DrillInfo {
  kind: DrillKind;
  title: string;
  hint: string;
  icon: IconName;
  color: 'mint' | 'sky' | 'lemon' | 'pink' | 'lav';
}

const FORMS_TITLE: Record<string, [string, string]> = { pt: ['Right form', 'vou or vai? pick the form'], ru: ['Right ending', 'pick the case or the form'] };
const GENDER_TITLE: Record<string, string> = { pt: 'o or a?', ru: 'он, она, оно?' };

/** The drills this language can do. */
export function drillInfo(d: Data): DrillInfo[] {
  const lang = d.pack.lang;
  const out: DrillInfo[] = [
    { kind: 'hear', title: 'Hear it', hint: 'which word was it?', icon: 'ear', color: 'sky' },
    { kind: 'speak', title: 'Say it', hint: 'repeat after the voice', icon: 'mic', color: 'pink' },
  ];
  if (!d.matcher.spaced) return out;
  out.push(
    { kind: 'build', title: 'Build it', hint: 'put the words in order', icon: 'blocks', color: 'lemon' },
    { kind: 'dictate', title: 'Dictation', hint: 'write what you hear', icon: 'pen', color: 'mint' },
  );
  if (FORMS_TITLE[lang]) out.push({ kind: 'forms', title: FORMS_TITLE[lang][0], hint: FORMS_TITLE[lang][1], icon: 'swap', color: 'sky' });
  if (GENDER_TITLE[lang]) out.push({ kind: 'gender', title: GENDER_TITLE[lang], hint: 'the gender of nouns', icon: 'spark', color: 'pink' });
  if (d.forms !== null) out.push({ kind: 'gap', title: 'Fill the gap', hint: 'from your own songs', icon: 'music', color: 'lav' });
  return out;
}

/** Words you've started, in teaching order: drills only ask about these. */
export const studiedWords = (d: Data): Item[] => d.pack.items.filter((i) => i.kind === 'word' && d.cards.has(cardKey(i.id, 'read')));

/** Why a drill can't be done on this device right now, or undefined when it can. */
export function drillLock(d: Data, kind: DrillKind, studied: readonly Item[]): 'words' | 'voice' | 'media' | undefined {
  if (kind === 'gap' && !myMedia(d).length) return 'media';
  if (studied.length < DRILL_MIN) return 'words';
  if (kind === 'speak' || kind === 'dictate') return canSpeak(d.pack.tts) ? undefined : 'voice';
  if (kind === 'hear') return studied.filter((i) => canHear(d, i.text)).length < DRILL_MIN ? 'voice' : undefined;
  return undefined;
}

/* ---------- The Practice tab ---------- */

export function practiceView(d: Data, now: Date): Html {
  const h = d.settings.dayStartHour;
  const studied = studiedWords(d);
  const allowed = allowCards(d);
  const hasCard = (k: string) => {
    const c = d.cards.get(k);
    const item = c && d.byId.get(c.itemId);
    return !!item && allowed(item, c.mode);
  };
  const days = pastLessons(d.log, (id) => d.byId.has(id), h, 7);
  const tops = topics(d.pack.items, hasCard, lettersName(d));
  const hand = handwriting(d.pack.items, hasCard);
  const tricky = trickySet(d.cards.values(), (id) => d.byId.has(id));
  const row = (set: string, label: string, meta: string, ic: IconName = 'restart') =>
    html`<button class="li" data-act="practice" data-set="${set}"><span class="ic now">${icon(ic)}</span><span>${label}</span><span class="meta">${meta}</span>${icon('chev', 'chev')}</button>`;
  const some = (n: number, cap: number, what: string) => (n > cap ? `${cap} of ${n} ${what}s` : count(n, what));
  return html`<div class="view">
    <h1 class="large" tabindex="-1">Practice</h1>
    <p class="sub">Extra practice with words you’ve started. It never changes when cards come back.</p>
    <div class="tiles lib">
      ${drillInfo(d).map((i) => {
        const lock = drillLock(d, i.kind, studied);
        const sub = lock === 'words' ? `opens after ${DRILL_MIN} words` : lock === 'voice' ? `needs a ${d.pack.name} voice` : lock === 'media' ? 'add a song first' : i.hint;
        return html`<button class="tile go ${i.color}${lock ? ' locked' : ''}" data-act="drill" data-kind="${i.kind}">${icon(lock ? 'lock' : i.icon)}<b${raw(i.kind === 'gender' ? ` lang="${d.pack.lang}"` : '')}>${i.title}</b><span>${sub}</span></button>`;
      })}
    </div>
    ${tricky ? html`<p class="group-h">Needs work</p><div class="list">${row(tricky.id, 'Tricky cards', some(tricky.keys.length, TOPIC_RUN, 'card'), 'flag')}</div>` : ''}
    ${days.length
      ? html`<p class="group-h">Past lessons</p>
        <div class="list">${days.map((s) => row(s.id, dayLabel(s.title, now, h), `${count(s.keys.length, 'card')} · ${s.right} right`))}</div>`
      : ''}
    ${tops.length
      ? html`<p class="group-h">By topic</p>
        <div class="list">
          ${tops.map((s) => row(s.id, s.title, some(s.keys.length, TOPIC_RUN, 'card')))}
          ${hand ? row(hand.id, 'Handwriting: letters', some(hand.keys.length, HAND_RUN, 'letter'), 'pen') : ''}
        </div>`
      : html`<p class="notice">Do your first session on Today. Its cards then show up here to practice again.</p>`}
  </div>`;
}

/* ---------- A drill ---------- */

const ASK: Record<DrillKind, string> = {
  hear: 'Which word did you hear?',
  speak: 'Listen, then say it out loud. How did it go?',
  build: 'Put the words in order. Some don’t belong.',
  dictate: 'Write what you hear.',
  forms: 'Which form fits?',
  gender: 'Which one goes with this word?',
  gap: 'Which word is missing?',
};

function bar(run: DrillRun): Html {
  const n = run.questions.length;
  const w = (x: number) => ((100 * x) / n).toFixed(1);
  return html`<div class="sessionbar">
    <button class="x" data-act="drill-end" aria-label="End practice">${icon('x')}</button>
    <div class="bar" role="progressbar" aria-label="Progress" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${run.at}"><i style="width:${w(run.at)}%;--w0:${w(Math.max(0, run.at - 1))}%"></i></div>
    <span aria-hidden="true">${run.at}/${n}</span>
  </div>`;
}

const continueButton = html`<button class="btn primary" data-act="drill-next">Continue</button>`;

function result(run: DrillRun, body: unknown): Html {
  return html`<div class="feedback ${run.right ? 'right' : 'wrong'}"${FOCUS}><b>${run.right ? 'Right!' : 'Not quite.'}</b><div>${body}</div></div>`;
}

/** The choices; once answered, the right one and a wrong pick are marked. */
function choices(d: Data, run: DrillRun, q: Question, wide = false): Html {
  const state = (o: string) => (!run.checked ? '' : o === q.answer ? ' right' : o === run.picked ? ' wrong' : ' dim');
  return html`<div class="options${wide ? ' wide' : ''}" role="group" aria-label="Choices">
    ${q.options!.map((o, i) => html`<button class="opt${state(o)}" lang="${d.pack.lang}" data-act="drill-pick" data-i="${i}"${raw(run.checked ? ' disabled' : '')}><kbd aria-hidden="true">${i + 1}</kbd>${o}</button>`)}
  </div>`;
}

const listenBig = (d: Data, q: Question) =>
  html`<div class="listen-big">${speakButton(d, q.answer, 'xl')}<button class="pill plain" data-act="speak" data-slow="1" data-say="${q.answer}">Slow</button></div>`;

function hearDrill(d: Data, run: DrillRun, q: Question, item: Item): Html {
  const picked = run.picked === q.answer ? undefined : d.pack.items.find((i) => i.kind === 'word' && i.text === run.picked);
  return html`${listenBig(d, q)}
    ${choices(d, run, q)}
    ${run.checked ? result(run, html`${tl(d, wordOf(item))}: ${meaningOf(item)}${picked ? html`<br>You picked ${tl(d, wordOf(picked))}: ${meaningOf(picked)}` : ''}`) : ''}
    <div class="spacer"></div>
    ${run.checked ? continueButton : ''}`;
}

function speakDrill(d: Data, run: DrillRun, q: Question): Html {
  return html`<div class="card center"><p class="ru big-line"${FOCUS}>${tl(d, q.answer)}</p><p class="en">${q.ex!.en}</p></div>
    ${listenBig(d, q)}
    ${canRecord()
      ? html`<div class="pills">
          <button class="pill plain" data-act="drill-record" aria-pressed="${!!run.recording}">${icon(run.recording ? 'stop' : 'mic')}${run.recording ? 'Stop' : run.take ? 'Record again' : 'Record yourself'}</button>
          ${run.take ? html`<button class="pill plain" data-act="drill-take">${icon('play')}Your take</button>` : ''}
        </div>
        <p class="hint">Your take stays in memory only: it is never saved or sent.</p>`
      : ''}
    <div class="spacer"></div>
    <div class="duo"><button class="btn soft" data-act="drill-self" data-ok="0">Again later</button><button class="btn primary" data-act="drill-self" data-ok="1">Sounded good</button></div>`;
}

function buildDrill(d: Data, run: DrillRun, q: Question): Html {
  const lang = d.pack.lang;
  return html`<div class="card"><p class="prompt"${focusIf(!run.checked)}>${q.ex!.en}</p>
      <div class="line" lang="${lang}" aria-label="Your sentence">${run.order.length
        ? run.order.map((t, i) => html`<button class="tilew" data-act="drill-remove" data-i="${i}"${raw(run.checked ? ' disabled' : '')}>${q.tiles![t]}</button>`)
        : html`<span class="sub" lang="en">Tap the words below.</span>`}</div></div>
    ${run.checked
      ? result(run, html`<div class="row"><span lang="${lang}">${q.answer}</span>${speakButton(d, q.answer, 'sm')}</div>`)
      : html`<div class="bank" lang="${lang}">${q.tiles!.map((t, i) => html`<button class="tilew" data-act="drill-add" data-i="${i}"${raw(run.order.includes(i) ? ' disabled' : '')}>${t}</button>`)}</div>`}
    <div class="spacer"></div>
    ${run.checked ? continueButton : html`<div class="duo"><button class="link" data-act="drill-giveup">Show answer</button><button class="btn primary" data-act="drill-check"${raw(run.order.length ? '' : ' disabled')}>Check</button></div>`}`;
}

function dictateDrill(d: Data, run: DrillRun, q: Question): Html {
  return html`${listenBig(d, q)}
    <form class="answer" id="answer-form" data-form="drill" autocomplete="off">
      <input id="answer" lang="${d.pack.lang}" value="${run.typed}" aria-label="The sentence you hear" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done"${raw(run.checked ? ' readonly' : ' data-focus')}>
    </form>
    ${run.checked
      ? result(run, html`<div class="row dict" lang="${d.pack.lang}">${(run.marks ?? []).map((w) => html`<span class="${w.state}">${w.text}</span>`)}</div>
          ${run.marks?.some((w) => w.state === 'accent') ? 'Check the accents on the underlined words. ' : ''}${q.ex!.en}`)
      : accentKeys(d)}
    <div class="spacer"></div>
    ${run.checked ? continueButton : html`<div class="duo"><button class="link" data-act="drill-giveup">Show answer</button><button class="btn primary" type="submit" form="answer-form">Check</button></div>`}`;
}

function formsDrill(d: Data, run: DrillRun, q: Question, item: Item): Html {
  return html`<div class="card">
      <div class="chips"><span class="chip" lang="${d.pack.lang}">${wordOf(item)}</span><span class="chip">${meaningOf(item)}</span></div>
      <p class="en prompt">${q.ex!.en}</p>
      <p class="ru" style="margin-top:0.625rem"${focusIf(!run.checked)}>${sentence(d, q.ex!, run.checked ? 'mark' : 'blank')}</p>
    </div>
    ${choices(d, run, q)}
    ${run.checked ? result(run, html`<div class="row"><span lang="${d.pack.lang}">${q.answer}</span>${speakButton(d, q.ex!.text, 'sm')}</div>${q.note ?? ''}`) : ''}
    <div class="spacer"></div>
    ${run.checked ? continueButton : ''}`;
}

function genderDrill(d: Data, run: DrillRun, q: Question, item: Item): Html {
  const hint = genderHint(d.pack.lang, d.matcher.key(item.text), q.answer);
  return html`<div class="card center"><div class="word" lang="${d.pack.lang}"${focusIf(!run.checked)}>${wordOf(item)}</div><p class="en">${meaningOf(item)}</p></div>
    ${choices(d, run, q, true)}
    ${run.checked ? result(run, html`<div class="row"><span lang="${d.pack.lang}">${q.answer} ${wordOf(item)}</span></div>${hint ?? ''}`) : ''}
    <div class="spacer"></div>
    ${run.checked ? continueButton : ''}`;
}

/** A line of one of your songs with a word missing. Hearing the line is part of it. */
function gapDrill(d: Data, run: DrillRun, q: Question, item: Item): Html {
  const from = d.media.find((x) => x.id === q.media!.id);
  const heard = !!partOf(d, q.media!.id, q.media!.line) || canSpeak(d.pack.tts);
  // Once it's answered, the picture gives its room to the answer.
  return html`<div class="listen-big">${from && !run.checked ? art(from, 1, 132) : ''}${heard ? html`<button class="pill" data-act="drill-line">${icon('speaker')}Play the line</button>` : ''}</div>
    <p class="gapline"${focusIf(!run.checked)}>${sentence(d, q.ex!, run.checked ? 'mark' : 'blank')}</p>
    <p class="hint">from <span lang="${d.pack.lang}">${from?.title ?? ''}</span></p>
    ${run.checked ? result(run, html`<div class="row"><span lang="${d.pack.lang}">${q.answer}</span></div>${wordOf(item) === q.answer ? '' : html`${tl(d, wordOf(item))}: `}${meaningOf(item)}${q.ex!.en ? html`<br>${q.ex!.en}` : ''}`) : ''}
    <div class="spacer"></div>
    ${choices(d, run, q)}
    ${run.checked ? continueButton : ''}`;
}

export function drillView(d: Data, run: DrillRun): Html {
  const q = run.questions[run.at];
  const item = d.byId.get(q.itemId)!;
  const info = drillInfo(d).find((i) => i.kind === run.kind);
  const body =
    run.kind === 'hear' ? hearDrill(d, run, q, item)
    : run.kind === 'speak' ? speakDrill(d, run, q)
    : run.kind === 'build' ? buildDrill(d, run, q)
    : run.kind === 'dictate' ? dictateDrill(d, run, q)
    : run.kind === 'forms' ? formsDrill(d, run, q, item)
    : run.kind === 'gap' ? gapDrill(d, run, q, item)
    : genderDrill(d, run, q, item);
  return html`<div class="view session">${bar(run)}
    <div class="chips"><span class="chip lav caps">${info?.title}</span>${run.first.has(q) && !run.checked ? html`<span class="chip lemon caps">Once more</span>` : ''}</div>
    <h1 class="hint ask" tabindex="-1">${ASK[run.kind]}</h1>
    ${body}
  </div>`;
}

export function drillSummary(d: Data, run: DrillRun): Html {
  const right = [...run.first.values()].filter(Boolean).length;
  const missed = [...run.first].filter(([, ok]) => !ok).flatMap(([q]) => d.byId.get(q.itemId) ?? []);
  return html`<div class="view session">
    ${mascot('cheer', 150, 'mid')}
    <div class="center">
      <h1 class="large" lang="${d.pack.lang}"${FOCUS}>${langInfo(d.pack.lang).cheer}</h1>
      <p class="sub" style="margin-top:0.375rem">${drillInfo(d).find((i) => i.kind === run.kind)?.title}: ${right} of ${run.first.size} right first try.</p>
    </div>
    ${missed.length
      ? html`<p class="group-h">Worth another look</p>
        <div class="list">${missed.map((i) => html`<a class="li" href="#word/${encodeURIComponent(i.id)}"><b lang="${d.pack.lang}">${wordOf(i)}</b><span class="meta">${meaningOf(i)}</span>${icon('chev', 'chev')}</a>`)}</div>`
      : ''}
    <div class="spacer"></div>
    <button class="btn soft" data-act="drill-again">Another round</button>
    ${run.media
      ? html`<button class="btn primary" data-act="drill-end">Back to ${tl(d, d.media.find((x) => x.id === run.media)?.title ?? 'My media')}</button>`
      : html`<button class="btn primary" data-act="home" data-to="practice">Back to Practice</button>`}
  </div>`;
}
