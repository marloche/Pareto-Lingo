// Downloads the raw Portuguese sources into data/raw/pt (gitignored), then unpacks the .bz2 files.
// Run: npm run packs:fetch:pt            (skips files already downloaded)
//      npm run packs:fetch:pt -- --force (downloads everything again)
// Needs bzip2: Git for Windows ships it; macOS and Linux have it.
//
// The Wiktionary extract (60 MB packed, 610 MB unpacked) stays packed; build-pt.ts streams through it.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fetchAll, localDate } from './lib/fetch.ts';

const RAW = 'data/raw/pt';
const FORCE = process.argv.includes('--force');

// GitHub sources are pinned to a commit so a rebuild gives the same pack. Tatoeba and Kaikki only publish
// the latest export, so their download date (and Kaikki's checksum) is recorded instead.
const FREQ_SHA = '525f9b560de45753a5ea01069454e72e9aa541c6'; // hermitdave/FrequencyWords
const GSD_SHA = '58dccb570416fa13a52b6f6b398b17bea872907c'; // UniversalDependencies/UD_Portuguese-GSD
const PORTTINARI_SHA = '36e089fdf03ee8c2b4b6f643347b675b5d0f9d3f'; // UniversalDependencies/UD_Portuguese-Porttinari

const raw = (repo: string, sha: string, path: string) => `https://raw.githubusercontent.com/${repo}/${sha}/${path}`;
const FILES = [
  { url: raw('hermitdave/FrequencyWords', FREQ_SHA, 'content/2018/pt_br/pt_br_full.txt'), name: 'pt_br_full.txt' },
  { url: 'https://kaikki.org/dictionary/Portuguese/kaikki.org-dictionary-Portuguese.jsonl.gz', name: 'kaikki-portuguese.jsonl.gz' },
  ...['train', 'dev', 'test'].map((part) => ({ url: raw('UniversalDependencies/UD_Portuguese-GSD', GSD_SHA, `pt_gsd-ud-${part}.conllu`), name: `gsd-${part}.conllu` })),
  ...['train', 'dev', 'test'].map((part) => ({ url: raw('UniversalDependencies/UD_Portuguese-Porttinari', PORTTINARI_SHA, `pt_porttinari-ud-${part}.conllu`), name: `porttinari-${part}.conllu` })),
  { url: 'https://downloads.tatoeba.org/exports/per_language/por/por_sentences.tsv.bz2', name: 'por_sentences.tsv.bz2' },
  { url: 'https://downloads.tatoeba.org/exports/per_language/eng/eng_sentences.tsv.bz2', name: 'eng_sentences.tsv.bz2' },
  { url: 'https://downloads.tatoeba.org/exports/per_language/por/por-eng_links.tsv.bz2', name: 'por-eng_links.tsv.bz2' },
];

mkdirSync(RAW, { recursive: true });
await fetchAll(RAW, FILES, FORCE, ['kaikki-portuguese.jsonl.gz']);

// Cut-down copies that the build made from the previous download.
for (const made of ['dictionary.jsonl', 'pairs.json']) rmSync(join(RAW, made), { force: true });

const kaikki = join(RAW, 'kaikki-portuguese.jsonl.gz');
writeFileSync(
  join(RAW, 'fetched.json'),
  JSON.stringify(
    {
      fetchedAt: localDate(new Date()),
      kaikkiDate: localDate(statSync(kaikki).mtime),
      kaikkiSha256: createHash('sha256').update(readFileSync(kaikki)).digest('hex'),
      freqSha: FREQ_SHA,
      gsdSha: GSD_SHA,
      porttinariSha: PORTTINARI_SHA,
    },
    null,
    2,
  ),
);
console.log('done: raw sources are in', RAW);
