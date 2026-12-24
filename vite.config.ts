import { readFileSync, readdirSync, statSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

// One stamp per build: names the offline cache and tells the app it was updated.
const BUILD = new Date().toISOString().slice(0, 16).replace('T', ' ');

/** Files the service worker keeps apart, once used: stories and word recordings (see sw.js). */
const MEDIA = /^(?:stories|audio)\/(pt)\//;

// Emits sw.js with the exact list of built files (packs included), so the app works offline after one visit;
// and media.json, the stories and recordings of each language, for "Keep audio and stories on this device".
function serviceWorker(): Plugin {
  return {
    name: 'service-worker',
    apply: 'build',
    generateBundle(_, bundle) {
      const pub = readdirSync('public', { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile() && !f.name.endsWith('.txt') && !f.name.endsWith('.md'))
        .map((f) => `${f.parentPath.replace(/\\/g, '/').replace(/^public\/?/, '')}/${f.name}`.replace(/^\//, ''));
      const media: Record<string, { files: string[]; bytes: number }> = {};
      for (const f of pub) {
        const lang = MEDIA.exec(f)?.[1];
        if (!lang) continue;
        media[lang] ??= { files: [], bytes: 0 };
        media[lang].files.push(f);
        media[lang].bytes += statSync(`public/${f}`).size;
      }
      this.emitFile({ type: 'asset', fileName: 'media.json', source: JSON.stringify(media) });
      const assets = [...Object.keys(bundle).filter((f) => f !== 'index.html'), 'media.json', ...pub.filter((f) => !MEDIA.test(f))];
      const source = readFileSync('sw.js', 'utf8')
        .replace('__VERSION__', BUILD)
        .replace('__ASSETS__', JSON.stringify(assets));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  base: './', // relative paths work on GitHub Pages under /<repo>/ and locally
  plugins: [serviceWorker()],
  define: { __BUILD__: JSON.stringify(BUILD) },
});
