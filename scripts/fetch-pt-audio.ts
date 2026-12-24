// Recordings of single words by Brazilian speakers from Wikimedia Commons (most made with Lingua Libre).
// Portuguese and African recordings are left out: the pack teaches Brazilian Portuguese.
// Run: node scripts/fetch-pt-audio.ts   (after build-pt.ts; needs ffmpeg on PATH; downloads go to data/raw/pt-audio)
// Only the first 300 words, and slow on purpose (about an hour the first time): Commons refuses fast or large
// downloads, so this takes the small MP3 copies one at a time and gives up when it is refused twice.
// Stop and start it freely; what is already here isn't downloaded again.
// Writes public/audio/pt/<word>.m4a, public/audio/pt/credits.txt and scripts/lib/pt-word-audio.json;
// build-pt.ts then links each recording to its word.
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createInterface } from 'node:readline';
import { join } from 'node:path';
import { ptKey, ptPlain } from '../src/lang/pt.ts';
import type { Pack } from '../src/core/types.ts';

const RAW = 'data/raw/pt-audio';
const OUT = 'public/audio/pt';
const LIST = join(RAW, 'commons-list.json');
const API = 'https://commons.wikimedia.org/w/api.php';
const UA = { 'User-Agent': 'language-pack-build/1.0' };
/** Words that get a recording, counted from the most frequent; the device's voice reads the rest. */
const TOP = 300;
const PAUSE = 15_000;
mkdirSync(RAW, { recursive: true });
mkdirSync(OUT, { recursive: true });
if (spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).error) throw new Error('ffmpeg not found on PATH (winget install Gyan.FFmpeg).');

/** Brazilian speakers, best first: clear microphones and a widely heard accent before the rest. */
const SPEAKERS = ['JnpoJuwan', 'Juliano P. Junho (Jjunho)', 'Wiktionairy', 'Ed Guimaraes', 'NMaia', 'Stríðsdrengur', 'Trooper57', 'Cathodography', 'Vitorperrut555', 'Delta Atelo', 'Sillim', 'Davi6596', 'MedK1'];
/** MedK1 speaks with the r of the countryside of São Paulo and Minas, so not for words where that r sits before a consonant or at the end. */
const CODA_R = /r(?:$|[^aeiouáéíóúâêôãõàry])/;

const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
let refusals = 0;
async function get(url: string): Promise<Response> {
  for (;;) {
    const r = await fetch(url, { headers: UA });
    if (r.status !== 429 || ++refusals > 1) return r;
    const after = Math.max(Number(r.headers.get('retry-after')) || 0, 600);
    console.log(`HTTP 429: waiting ${after} s`);
    await pause(after * 1000);
  }
}
const api = async (query: Record<string, string>) => (await (await get(`${API}?${new URLSearchParams({ action: 'query', format: 'json', ...query })}`)).json()) as any;

/** Every Portuguese Lingua Libre file on Commons, by name. */
async function linguaLibre(): Promise<string[]> {
  if (existsSync(LIST)) return JSON.parse(readFileSync(LIST, 'utf8'));
  const names: string[] = [];
  for (let next: string | undefined = ''; next !== undefined; ) {
    const r: any = await api({ list: 'categorymembers', cmtitle: 'Category:Lingua Libre pronunciation-por', cmtype: 'file', cmlimit: '500', ...(next ? { cmcontinue: next } : {}) });
    names.push(...r.query.categorymembers.map((m: any) => m.title.slice('File:'.length)));
    next = r.continue?.cmcontinue;
    await pause(500);
  }
  writeFileSync(LIST, JSON.stringify(names));
  return names;
}

const pack = JSON.parse(readFileSync('public/packs/pt/pack.json', 'utf8')) as Pack;
const wanted = new Map(pack.items.filter((i) => i.kind === 'word' && i.pos !== 'phrase').slice(0, TOP).map((i) => [ptKey(i.text), i.order]));

interface Take { word: string; file: string; speaker: string; better: number }
const takes = new Map<string, Take>();
const offer = (word: string, file: string, speaker: string) => {
  const key = ptKey(word);
  const better = SPEAKERS.indexOf(speaker);
  if (!wanted.has(key) || (better < 0 && speaker !== 'file')) return;
  if (speaker === 'MedK1' && CODA_R.test(key)) return;
  const rank = speaker === 'file' ? SPEAKERS.length - 1.5 : better; // "Pt-br-….ogg" files: just before MedK1
  const now = takes.get(key);
  if (!now || rank < now.better) takes.set(key, { word: key, file, speaker, better: rank });
};
for (const f of await linguaLibre()) {
  const m = /^LL-Q5146 \(por\)-(.+?)-(.+)\.wav$/.exec(f);
  if (m) offer(m[2], f, m[1]);
}
for await (const line of createInterface({ input: createReadStream('data/raw/pt/dictionary.jsonl', 'utf8') })) {
  if (!line.includes('"audio"')) continue;
  const e = JSON.parse(line) as { word: string; sounds?: { audio?: string }[] };
  for (const s of e.sounds ?? []) {
    if (!s.audio) continue;
    const m = /^LL-Q5146 \(por\)-(.+?)-.+\.wav$/.exec(s.audio);
    if (m) offer(e.word, s.audio, m[1]);
    else if (/^pt-br[- ]/i.test(s.audio)) offer(e.word, s.audio, 'file');
  }
}
const list = [...takes.values()].sort((a, b) => wanted.get(a.word)! - wanted.get(b.word)!);
console.log(`${list.length} of ${wanted.size} words have a Brazilian recording`);

/** "avó" and "avô" need different file names on every system, so a word with marks gets a short code. */
const slug = (word: string) => {
  const plain = ptPlain(word).replace(/[^a-z0-9]+/g, '-');
  return plain === word ? plain : `${plain}_${createHash('sha1').update(word).digest('hex').slice(0, 4)}`;
};
const strip = (s = '') => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

interface Meta { word: string; path: string; file: string; page: string; author: string; license: string }
const INFO = join(RAW, 'info.json');
const info: Record<string, { url: string; page: string; author: string; license: string }> = existsSync(INFO) ? JSON.parse(readFileSync(INFO, 'utf8')) : {};
const need = list.filter((t) => !info[t.file]);
for (let k = 0; k < need.length; k += 50) {
  const titles = need.slice(k, k + 50).map((t) => `File:${t.file}`);
  const r = await api({ prop: 'imageinfo', iiprop: 'url|extmetadata', titles: titles.join('|') });
  const norm = new Map<string, string>((r.query.normalized ?? []).map((n: any) => [n.to, n.from]));
  for (const p of Object.values(r.query.pages) as any[]) {
    const i = p.imageinfo?.[0];
    if (!i) continue;
    const m = i.extmetadata;
    info[(norm.get(p.title) ?? p.title).slice('File:'.length)] = { url: i.url.split('?')[0], page: i.descriptionurl, author: strip(m.Artist?.value) || 'unknown', license: strip(m.LicenseShortName?.value) };
  }
  await pause(1000);
}
writeFileSync(INFO, JSON.stringify(info));

const meta: Meta[] = [];
const refused = new Map<string, number>();
let fetched = 0;
const save = () => {
  writeFileSync('scripts/lib/pt-word-audio.json', `[\n${meta.map((m) => JSON.stringify(m)).join(',\n')}\n]\n`);
  writeFileSync(
    join(OUT, 'credits.txt'),
    `Word recordings in this folder, from Wikimedia Commons. Changes: trimmed, loudness evened out, converted to mono AAC.\n\n${meta.map((m) => `${m.path.split('/').at(-1)} · “${m.word}” · ${m.author} · ${m.license} · ${m.page}`).join('\n')}\n`,
  );
};
for (const t of list) {
  const i = info[t.file];
  if (!i) continue;
  // CC BY and BY-SA ask for the author's name, so a file without one can't be used.
  if (!/^(?:CC BY(?:-SA)? [234]\.0|CC0|Public domain)/i.test(i.license) || (i.author === 'unknown' && /^CC BY/i.test(i.license))) {
    refused.set(i.license, (refused.get(i.license) ?? 0) + 1);
    continue;
  }
  const out = join(OUT, `${slug(t.word)}.m4a`);
  if (!existsSync(out)) {
    const raw = join(RAW, `${slug(t.word)}.mp3`);
    if (!existsSync(raw)) {
      // Commons keeps a small MP3 of every sound file; the originals are uncompressed.
      const r = await get(i.url.replace('/commons/', '/commons/transcoded/') + `/${i.url.split('/').at(-1)}.mp3`);
      if (r.status === 429) {
        console.log('Refused again: stopping here. Run it again another day for the rest.');
        break;
      }
      if (!r.ok) {
        console.log(`${t.word}: HTTP ${r.status}, left out`);
        continue;
      }
      writeFileSync(raw, Buffer.from(await r.arrayBuffer()));
      fetched++;
      await pause(PAUSE);
    }
    // Silence cut from both ends, loudness evened out, mono AAC.
    const cut = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03';
    const c = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-af', `${cut},areverse,${cut},areverse,loudnorm=I=-18:TP=-2`, '-ac', '1', '-ar', '24000', '-c:a', 'aac', '-b:a', '40k', '-movflags', '+faststart', out]);
    if (c.status !== 0 || statSync(out).size < 1500) {
      console.log(`${t.word}: unusable recording, left out ${String(c.stderr).slice(0, 120)}`);
      continue;
    }
  }
  meta.push({ word: t.word, path: `audio/pt/${slug(t.word)}.m4a`, file: t.file, page: i.page, author: i.author, license: i.license });
  if (meta.length % 50 === 0) {
    save();
    console.log(`${meta.length} ready (${fetched} downloaded now)`);
  }
}
save();
const by = new Map<string, number>();
for (const m of meta) by.set(`${m.author} (${m.license})`, (by.get(`${m.author} (${m.license})`) ?? 0) + 1);
console.log(`wrote ${meta.length} recordings, ${(meta.reduce((s, m) => s + statSync(join('public', m.path)).size, 0) / 1e6).toFixed(1)} MB`);
console.log([...by].sort((a, b) => b[1] - a[1]).map(([a, n]) => `  ${n} ${a}`).join('\n'));
if (refused.size) console.log('licenses not used:', [...refused].map(([l, n]) => `${l || 'none'} ×${n}`).join(', '));
