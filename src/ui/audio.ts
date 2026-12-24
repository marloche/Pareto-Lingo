// Sound: a recording that comes with the app where there is one, else a voice on this device. Tapping the
// same speaker again soon after plays it slowly, for catching what you missed.
import type { Allow } from '../core/queue.ts';
import { canSpeak, speak, stopSpeech } from './speech.ts';
import { sayable, type Data } from './state.ts';

const VOICE = { normal: 0.9, slow: 0.55 };
const FILE = { normal: 1, slow: 0.7 };
/** Tapped again within this time, a speaker plays slowly. */
const AGAIN_MS = 15_000;

/** One player for all recordings, so two never play over each other. */
const player = typeof Audio === 'undefined' ? undefined : new Audio();

/** The recording of a word or phrase, if the pack has one. */
export const recording = (d: Data, text: string): string | undefined => d.recorded.get(d.matcher.key(text));

/** Whether this text can be heard on this device at all. */
export const canHear = (d: Data, text: string) => !!recording(d, text) || canSpeak(d.pack.tts);

/** Which cards can be studied here now: listening needs something to hear, and both extra kinds can be switched off. */
export const allowCards = (d: Data): Allow => (item, mode) =>
  mode === 'read' || (mode === 'listen' ? d.settings.listenCards && canHear(d, item.text) : d.settings.typeCards);

export function stopSound(): void {
  stopSpeech();
  if (player && !player.paused) player.pause();
}

/** Plays a file that comes with the app. */
export function playFile(src: string, o: { slow?: boolean; onFail?: () => void; onEnd?: () => void } = {}): void {
  if (!player || !src) return;
  stopSpeech();
  player.src = src;
  player.playbackRate = o.slow ? FILE.slow : FILE.normal;
  player.onended = o.onEnd ?? null;
  player.play().catch((e: unknown) => {
    // Playing something else interrupts this one; that is no failure.
    if ((e as { name?: string }).name !== 'AbortError') o.onFail?.();
  });
}

/** Reads a word or sentence aloud. False when nothing on this device can. */
export function say(d: Data, text: string, slow = false): boolean {
  const file = recording(d, text);
  if (!file && !canSpeak(d.pack.tts)) return false;
  // If a recording can't play (offline and not saved yet), the voice reads it.
  const voice = () => speak(sayable(d, text), d.pack.tts, slow ? VOICE.slow : VOICE.normal);
  if (file) {
    playFile(file, { slow, onFail: voice });
  } else {
    if (player && !player.paused) player.pause();
    voice();
  }
  return true;
}

let last = { what: '', at: 0, slow: false };
/** Whether this tap on a speaker should play slowly: the second tap on the same one, then normal again. */
export function slowNow(what: string, now = Date.now()): boolean {
  const slow = last.what === what && now - last.at < AGAIN_MS && !last.slow;
  last = { what, at: now, slow };
  return slow;
}

/* ---------- Your own voice ---------- */

/** Recording yourself needs a microphone and a browser that can record; both are asked for only when used. */
export const canRecord = () => typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

/**
 * Starts recording. The returned function stops and gives the take as an address to play. The take stays
 * in memory: it is never saved or sent anywhere.
 */
export async function record(): Promise<() => Promise<string>> {
  stopSound();
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const rec = new MediaRecorder(stream);
  const parts: Blob[] = [];
  rec.ondataavailable = (e) => parts.push(e.data);
  const ended = new Promise<string>((resolve) => {
    rec.onstop = () => {
      // Let go of the microphone at once, so the phone's recording light goes off.
      for (const t of stream.getTracks()) t.stop();
      resolve(URL.createObjectURL(new Blob(parts, { type: rec.mimeType })));
    };
  });
  rec.start();
  return () => {
    if (rec.state !== 'inactive') rec.stop();
    return ended;
  };
}
