// Read aloud with a voice that runs on the device (Web Speech API). Online voices (Chrome's "Google"
// voices, Edge's "Online (Natural)" ones) send the text to a server, so they are never used: the app
// makes no network calls beyond loading itself.

let voices: SpeechSynthesisVoice[] = [];

const synth = () => (typeof speechSynthesis === 'undefined' ? undefined : speechSynthesis);

function load() {
  const s = synth();
  if (s) voices = s.getVoices();
}

/** Starts listening for the voice list, which some browsers fill in after page load. */
export function initSpeech(): void {
  const s = synth();
  if (!s) return;
  load();
  s.addEventListener?.('voiceschanged', load);
}

/**
 * Nicer voices first. iPhone lists downloaded "premium" and "enhanced" voices next to the small built-in one,
 * and a set of robot-like ones (Eloquence: Eddy, Flo, Grandma…) that would otherwise come first by name.
 */
function quality(v: SpeechSynthesisVoice): number {
  const id = `${v.voiceURI} ${v.name}`.toLowerCase();
  if (/eloquence|espeak|\b(?:eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/.test(id)) return 0;
  return id.includes('premium') ? 3 : id.includes('enhanced') ? 2 : 1;
}

const region = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().replace('_', '-');

function find(lang: string): SpeechSynthesisVoice | undefined {
  const want = lang.toLowerCase();
  const local = voices.filter((v) => v.localService).sort((a, b) => quality(b) - quality(a));
  return local.find((v) => region(v) === want) ?? local.find((v) => region(v).split('-')[0] === want.split('-')[0]);
}

/**
 * The on-device voice for a language ("ru-RU"), exact match first. With no match the list is read
 * again: iPhone may fill it in late without telling, and a voice added while the app is open shows
 * up only in a fresh read.
 */
export function voiceFor(lang: string): SpeechSynthesisVoice | undefined {
  const v = find(lang);
  if (v) return v;
  load();
  return find(lang);
}

export const canSpeak = (lang: string) => !!synth() && !!voiceFor(lang);

/** The voice in use has another accent than the pack ("pt-PT" for "pt-BR"): that region, else undefined. */
export function otherAccent(lang: string): string | undefined {
  const v = voiceFor(lang);
  if (!v || region(v) === lang.toLowerCase()) return undefined;
  const country = region(v).split('-')[1]?.toUpperCase();
  return country && new Intl.DisplayNames(['en'], { type: 'region' }).of(country);
}

export const stopSpeech = () => synth()?.cancel();

export function speak(text: string, lang: string, rate = 0.9): void {
  const s = synth();
  const voice = voiceFor(lang);
  if (!s || !voice || !text.trim()) return;
  // Stop only what is playing: in Chrome, speaking straight after an idle cancel() can be dropped.
  if (s.speaking || s.pending) s.cancel();
  // Chrome can leave speech paused after the tab was in the background; then nothing plays.
  if (s.paused) s.resume();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = voice.lang;
  u.voice = voice;
  u.rate = rate;
  s.speak(u);
}

/** iPhone only lets speech start from a tap; one silent utterance during a tap unlocks it for the visit. */
export function unlockSpeech(): void {
  const s = synth();
  if (!s) return;
  const u = new SpeechSynthesisUtterance('');
  u.volume = 0;
  s.speak(u);
}

export type Platform = 'iphone' | 'windows' | 'other';

export function platform(): Platform {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'iphone';
  if (/Windows/.test(ua)) return 'windows';
  return 'other';
}

/** Where to add a voice for a language on this device, in one sentence. */
export function voiceSteps(langName: string): string {
  switch (platform()) {
    case 'iphone':
      return `On iPhone: Settings → Accessibility → Spoken Content → Voices → ${langName}. Also check the ring/silent switch: in silent mode the voice may stay quiet.`;
    case 'windows':
      return `On Windows: Settings → Time & language → Speech → Add voices → ${langName}, then reopen the app.`;
    default:
      return `Add a ${langName} voice in this device's speech settings, then reopen the app.`;
  }
}
