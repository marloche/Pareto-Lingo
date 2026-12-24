// Graded stories in Brazilian Portuguese, read by a person and illustrated, from Storybooks Brasil (part of
// Global Storybooks; the stories come from the African Storybook project). Only the stories whose page says
// CC BY are used; the ones under a non-commercial license are left out.
// Run: node scripts/fetch-pt-stories.ts   (needs ffmpeg on PATH; downloads go to data/raw/pt-stories)
// Writes public/packs/pt/stories.json and public/stories/pt/<id>/<page>.jpg and .m4a (page 01 is the cover).
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { localDate } from './lib/fetch.ts';
import type { StoriesFile, Story } from '../src/core/reader.ts';

const TEXT_COMMIT = 'cb52c0b54a615b5fb662b16376780c0545058f87';
const IMAGE_COMMIT = '0df409752c86adc92685816e19e6085c4e4496f1';
const TEXT = `https://raw.githubusercontent.com/global-asp/storybooks-brasil/${TEXT_COMMIT}/stories`;
const IMAGES = `https://raw.githubusercontent.com/global-asp/gsn-imagebank/${IMAGE_COMMIT}`;
const AUDIO = 'https://globalstorybooks.net/media/audio/pt';
const UA = { 'User-Agent': 'language-pack-build/1.0' };
const RAW = 'data/raw/pt-stories';
const OUT = 'public/stories/pt';

/** The stories under CC BY, easiest first. */
const IDS = `0156 0302 0008 0087 0327 0095 0001 0004 0027 0089 0111 0210 0296 0337 0342
  0006 0066 0110 0141 0158 0201 0315 0324 0072 0243 0291 0294 0052 0262`.trim().split(/\s+/);

mkdirSync(RAW, { recursive: true });
const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

async function get(url: string, dest: string): Promise<string> {
  if (existsSync(dest) && statSync(dest).size > 0) return dest;
  for (let wait = 5; ; wait *= 2) {
    const r = await fetch(url, { headers: UA });
    if (r.ok) {
      writeFileSync(dest, Buffer.from(await r.arrayBuffer()));
      await pause(120);
      return dest;
    }
    if ((r.status !== 429 && r.status < 500) || wait > 80) throw new Error(`HTTP ${r.status} for ${url}`);
    await pause(wait * 1000);
  }
}

const ENTITY: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', hellip: '…', ndash: '–', mdash: '—' };
const clean = (s: string) =>
  s
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITY[n.toLowerCase()] ?? m)
    .replace(/\s+/g, ' ')
    .trim();

/** A story page's text blocks, its title and its credits. */
function parse(page: string) {
  const credit = (alt: string) => clean(new RegExp(`alt="${alt}"[^>]*></span>([\\s\\S]*?)</h3>`).exec(page)?.[1] ?? '');
  return {
    title: clean(/<h1><span class="def">([\s\S]*?)<\/span>/.exec(page)?.[1] ?? ''),
    pages: [...page.matchAll(/level\d-txt def"><h3>([\s\S]*?)<\/h3>/g)].map((m) => clean(m[1])),
    credit,
    level: Number(/stories\/pt\/level(\d)/.exec(/alt="N[ií]vel"[\s\S]{0,200}/.exec(page)?.[0] ?? '')?.[1] ?? 0),
    licenses: [...new Set([...page.matchAll(/rel="license" href="https?:\/\/creativecommons\.org\/licenses\/([a-z-]+)\/([\d.]+)/g)].map((m) => `${m[1]} ${m[2]}`))],
    source: /href="(https?:\/\/[^"]*africanstorybook\.org\/reader\.php\?id=\d+)"/.exec(page)?.[1] ?? '',
  };
}

const stories: Story[] = [];
let bytes = 0;
for (const id of IDS) {
  const [pt, en] = await Promise.all(
    ['pt', 'en'].map(async (l) => parse(readFileSync(await get(`${TEXT}/${l}/${id}/index.html`, join(RAW, `${id}-${l}.html`)), 'utf8'))),
  );
  if (pt.licenses.length !== 1 || !/^by [34]\.0$/.test(pt.licenses[0])) throw new Error(`${id}: license is ${pt.licenses.join(', ') || 'missing'}, not CC BY`);
  if (!pt.title || !pt.pages.length || pt.pages.length !== en.pages.length) throw new Error(`${id}: ${pt.pages.length} Portuguese pages, ${en.pages.length} English ones`);
  const dir = join(OUT, id);
  mkdirSync(dir, { recursive: true });
  const names = ['01', ...pt.pages.map((_, i) => String(i + 2).padStart(2, '0'))];
  for (const n of names) {
    const [jpg, mp3] = await Promise.all([get(`${IMAGES}/${id}/${n}.jpg`, join(RAW, `${id}-${n}.jpg`)), get(`${AUDIO}/${id}/mp3/${n}.mp3`, join(RAW, `${id}-${n}.mp3`))]);
    copyFileSync(jpg, join(dir, `${n}.jpg`));
    const m4a = join(dir, `${n}.m4a`);
    if (!existsSync(m4a)) {
      // Speech: mono AAC, evened out in loudness; about half the size of the originals.
      const c = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', mp3, '-af', 'loudnorm=I=-18:TP=-2', '-ac', '1', '-ar', '24000', '-c:a', 'aac', '-b:a', '40k', '-movflags', '+faststart', m4a]);
      if (c.status !== 0) throw new Error(`${mp3}: ffmpeg failed: ${c.stderr}`);
    }
    bytes += statSync(m4a).size + statSync(jpg).size;
  }
  stories.push({
    id,
    level: pt.level,
    title: pt.title,
    en: en.title,
    by: pt.credit('Escrito por'),
    art: pt.credit('Ilustrado po'),
    translator: pt.credit('Traduzido por'),
    reader: pt.credit('Lido por'),
    license: `CC ${pt.licenses[0].toUpperCase()}`,
    url: `https://global-asp.github.io/storybooks-brasil/stories/pt/${id}/`,
    pages: pt.pages.map((text, i) => ({ text, en: en.pages[i] })),
  });
  console.log(`${id} L${pt.level} ${pt.title} · ${pt.pages.length} pages · ${pt.licenses[0]}`);
}
stories.sort((a, b) => a.level - b.level || a.pages.join().length - b.pages.join().length);
const file: StoriesFile = { schema: 1, lang: 'pt', version: localDate(new Date()), stories };
writeFileSync('public/packs/pt/stories.json', JSON.stringify(file));
const words = stories.flatMap((s) => s.pages.flatMap((p) => p.text.split(/\s+/))).length;
console.log(`wrote ${stories.length} stories, ${words} words, ${(bytes / 1e6).toFixed(1)} MB of audio and pictures`);
