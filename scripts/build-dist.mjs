// Собирает статическую выдачу для Vercel в ./dist (только то, что нужно сайту).
// /assets/* отдаются с Cache-Control на год (immutable), поэтому ссылки на CSS/JS в HTML
// получают ?v=<хеш содержимого>: после любого изменения браузер запросит новый файл.
import { cpSync, rmSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');

cpSync('assets', 'dist/assets', {
  recursive: true,
  filter: (src) => !src.endsWith('.gitkeep'),
});

const versioned = ['/assets/css/styles.css', '/assets/js/main.js'];
const hash = (p) => createHash('sha256').update(readFileSync('.' + p)).digest('hex').slice(0, 10);

for (const f of readdirSync('.')) {
  if (f === 'robots.txt') cpSync(f, `dist/${f}`);
  if (!f.endsWith('.html')) continue;
  let html = readFileSync(f, 'utf8');
  for (const p of versioned) {
    if (!html.includes(`"${p}"`)) throw new Error(`${f}: не найдена ссылка на ${p}`);
    html = html.split(`"${p}"`).join(`"${p}?v=${hash(p)}"`);
  }
  writeFileSync(`dist/${f}`, html);
}

console.log('dist/ готов');
