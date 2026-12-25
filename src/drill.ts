// Runs a drill (core/drills.ts makes the questions, ui/views-drill.ts draws them). Drills are extra
// practice: nothing here is saved or changes when cards come back.
import {
  buildQuestions, checkDictation, DRILL_MIN, formQuestions, genderQuestions, hearQuestions, isBuilt, sentenceQuestions, type DrillKind, type Question,
} from './core/drills.ts';
import { gapQuestions } from './core/lyrics.ts';
import type { Html } from './ui/html.ts';
import { canHear, loadSound, playFile, playPart, record, slowNow, stopSound } from './ui/audio.ts';
import { unlockSpeech, voiceSteps } from './ui/speech.ts';
import { drillLock, drillSummary, drillView, studiedWords } from './ui/views-drill.ts';
import { partOf } from './ui/views-songs.ts';
import { myMedia, type Data, type DrillRun, type Shell } from './ui/state.ts';
import { loadForms } from './library.ts';

/** After a right answer in the o / a drill, the next noun comes by itself. */
const NEXT_MS = 900;

export function makeDrills(app: Shell) {
  let run: DrillRun | undefined;
  let over = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Stops the recording that is running, and gives the take. */
  let stopRecording: (() => Promise<string>) | undefined;

  const question = () => run?.questions[run.at];

  /** @param media fill the gap: only this song or show */
  async function start(kind: DrillKind, media?: string): Promise<void> {
    const d = app.data();
    if (!d) return;
    const studied = studiedWords(d);
    const lock = drillLock(d, kind, studied);
    if (lock === 'voice') return app.toast(`This one needs a ${d.pack.name} voice on this device. ${voiceSteps(d.pack.name)}`, { label: 'OK', run: () => undefined });
    if (lock === 'media') return app.toast('This one is made from your own songs and shows.', { label: 'Add one', run: () => (location.hash = '#media/add') });
    if (lock) return app.toast(`Learn ${DRILL_MIN} words first, then this opens.`);
    unlockSpeech(); // has to happen inside the tap on iPhone
    const m = d.matcher;
    let questions: Question[] = [];
    if (kind === 'hear') questions = hearQuestions(studied, d.pack.items, (i) => canHear(d, i.text), m);
    else if (kind === 'speak' || kind === 'dictate') questions = sentenceQuestions(studied);
    else if (kind === 'gender') questions = genderQuestions(d.pack.lang, studied);
    else {
      const forms = await loadForms(d);
      if (kind === 'forms') questions = forms ? formQuestions(d.pack.lang, studied, forms, m) : [];
      else if (kind === 'gap') {
        questions = forms ? gapQuestions(myMedia(d).filter((x) => !media || x.id === media), forms, m, d.cards, d.byId) : [];
        // Their files, ready before the first question asks for one.
        await Promise.all([...new Set(questions.map((q) => q.media!.id))].map((id) => loadSound(d, id)));
        if (!questions.length) return app.toast(media ? 'Learn a few of its words first, then this drill has something to ask.' : 'Learn a few words of your songs first, then this drill has something to ask.');
      }
      else questions = buildQuestions(studied, m, (key) => (forms ? forms.find(key).length > 0 : false));
    }
    if (!questions.length) return app.toast('Not enough words for this one yet. Learn a few more, then try again.');
    run = { kind, questions, at: 0, startedAt: Date.now(), first: new Map(), checked: false, order: [], typed: '', ...(media ? { media } : {}) };
    over = false;
    app.show();
    speakQuestion();
  }

  /** Plays what the question is about, where hearing it doesn't give the answer away. */
  function speakQuestion(slow = false): void {
    const q = question();
    if (!run || !q) return;
    if (run.kind === 'gap') return playLine(slow, true);
    if (run.kind === 'hear' || run.kind === 'speak' || run.kind === 'dictate') app.say(q.answer, { slow, quiet: true });
    else if (run.checked) app.say(q.ex?.text ?? q.answer, { slow, quiet: true });
  }

  /** Fill the gap: the line as sung, or read by the voice when there is no file or time for it. */
  function playLine(slow = false, quiet = false): void {
    const d = app.data();
    const q = question();
    if (!d || !q?.media) return;
    const part = partOf(d, q.media.id, q.media.line);
    if (part) playPart(part.src, part.start, part.end, { slow, onFail: () => quiet || app.toast('That line couldn’t play.') });
    else app.say(q.ex!.text, { slow, quiet });
  }

  function answered(right: boolean): void {
    const q = question();
    if (!run || !q || run.checked) return;
    run.checked = true;
    run.right = right;
    if (!run.first.has(q)) {
      run.first.set(q, right);
      if (!right) run.questions.push(q); // asked once more at the end
    }
    app.show('screen');
    if (right) app.sparkle('.feedback', true);
    if (app.data()?.settings.speak && run.kind !== 'speak') speakQuestion();
    if (right && run.kind === 'gender' && !matchMedia('(prefers-reduced-motion: reduce)').matches) timer = setTimeout(next, NEXT_MS);
  }

  function next(): void {
    clearTimeout(timer);
    if (!run?.checked) return;
    leaveTake();
    run = { ...run, at: run.at + 1, checked: false, right: undefined, picked: undefined, order: [], typed: '', marks: undefined };
    if (run.at >= run.questions.length) over = true;
    app.show();
    if (!over) speakQuestion();
  }

  function check(): void {
    const d = app.data();
    const q = question();
    if (!d || !run || !q) return;
    if (run.checked) return next();
    if (run.kind === 'build') {
      if (!run.order.length) return;
      return answered(isBuilt(d.matcher, run.order.map((i) => q.tiles![i]), q.answer));
    }
    if (run.kind === 'dictate') {
      if (!run.typed.trim()) return document.querySelector<HTMLInputElement>('#answer')?.focus();
      const { words, verdict } = checkDictation(d.matcher, run.typed, q.answer);
      run.marks = words;
      // A forgotten accent is shown, and counts as right.
      return answered(verdict === 'right' || !words.some((w) => w.state === 'missing'));
    }
  }

  function leaveTake(): void {
    void stopRecording?.();
    stopRecording = undefined;
    if (run?.take) URL.revokeObjectURL(run.take);
    if (run) {
      run.take = undefined;
      run.recording = false;
    }
  }

  async function toggleRecording(): Promise<void> {
    const r = run;
    if (!r) return;
    if (stopRecording) {
      const take = stopRecording();
      stopRecording = undefined;
      r.recording = false;
      r.take = await take;
      if (run === r) app.show('keep');
      return playFile(r.take);
    }
    try {
      if (r.take) URL.revokeObjectURL(r.take);
      r.take = undefined;
      stopRecording = await record();
      r.recording = true;
      app.show('keep');
    } catch {
      app.toast('The microphone isn’t available. Allow it for this app in the browser’s settings, or say it without recording.');
    }
  }

  /** Ends the drill: to its summary when something was answered, else straight back. */
  function end(): void {
    clearTimeout(timer);
    leaveTake();
    stopSound();
    if (run?.first.size && !over) over = true;
    else run = undefined;
    app.show();
  }

  return {
    active: () => !!run,
    /** Leaves the drill without its summary (another tab was opened). */
    close(): void {
      clearTimeout(timer);
      leaveTake();
      run = undefined;
      over = false;
    },
    /** Changes with every question, so each one gets its entrance animation. */
    key: () => (run ? `drill:${run.startedAt}:${over ? 'end' : run.at}` : ''),
    view: (d: Data): Html => (over ? drillSummary(d, run!) : drillView(d, run!)),
    typed(value: string): void {
      if (run) run.typed = value;
    },
    submit: check,
    act(name: string, el: HTMLElement): boolean {
      const i = Number(el.dataset.i);
      const q = question();
      switch (name) {
        case 'drill':
          void start(el.dataset.kind as DrillKind, el.dataset.media);
          return true;
        case 'drill-line':
          playLine(slowNow(`line:${q?.media?.id}:${q?.media?.line}`));
          return true;
        case 'drill-pick':
          if (run && q?.options && !run.checked) {
            run.picked = q.options[i];
            answered(run.picked === q.answer);
          }
          return true;
        case 'drill-add':
          if (run && !run.checked && !run.order.includes(i)) {
            run.order.push(i);
            app.show('keep');
          }
          return true;
        case 'drill-remove':
          if (run && !run.checked) {
            run.order.splice(i, 1);
            app.show('keep');
          }
          return true;
        case 'drill-check':
          check();
          return true;
        case 'drill-giveup':
          if (run) {
            run.marks = run.kind === 'dictate' && q ? checkDictation(app.data()!.matcher, '', q.answer).words : undefined;
            answered(false);
          }
          return true;
        case 'drill-self':
          answered(el.dataset.ok === '1');
          next(); // you graded yourself: there is nothing left to show
          return true;
        case 'drill-next':
          next();
          return true;
        case 'drill-again':
          if (run) void start(run.kind, run.media);
          return true;
        case 'drill-record':
          void toggleRecording();
          return true;
        case 'drill-take':
          if (run?.take) playFile(run.take);
          return true;
        case 'drill-end':
          end();
          return true;
      }
      return false;
    },
    /** 1–4 choose, Enter or Space goes on, R plays again, S plays slowly, Esc ends. */
    onKey(e: KeyboardEvent, field: boolean, control: boolean): void {
      const q = question();
      if (!run) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        return end();
      }
      if (over || !q || field) return;
      const k = e.key.toLowerCase();
      if (k === 'r' || k === 's') {
        e.preventDefault();
        if (run.kind === 'gap') return playLine(k === 's');
        return app.say(run.kind === 'gender' || run.kind === 'hear' ? q.answer : (q.ex?.text ?? q.answer), { slow: k === 's' });
      }
      const n = Number(e.key) - 1;
      if (q.options && !run.checked && n >= 0 && n < q.options.length) {
        e.preventDefault();
        run.picked = q.options[n];
        return answered(run.picked === q.answer);
      }
      if ((e.key === 'Enter' || e.key === ' ') && !control) {
        e.preventDefault();
        if (run.checked) next();
        else check();
      }
    },
  };
}
