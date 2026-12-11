// Подменяет внешние ссылки Stitch (lh3.googleusercontent.com) на локальные файлы из assets/img/.
// Положите картинки в assets/img/ под именами из scripts/images.json (расширение любое: jpg/png/webp)
// и запустите: npm run images
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const images = JSON.parse(readFileSync('scripts/images.json', 'utf8'));
const files = readdirSync('assets/img');
let html = readFileSync('index.html', 'utf8');
const missing = [];
let replaced = 0;

for (const { file, url } of images) {
  const local = files.find((f) => f.replace(/\.(jpe?g|png|webp|avif)$/i, '') === file);
  if (!local) {
    if (html.includes(url)) missing.push(file);
    continue;
  }
  if (html.includes(url)) {
    html = html.split(url).join(`/assets/img/${local}`);
    replaced++;
  }
}

writeFileSync('index.html', html);
console.log(`Заменено ссылок: ${replaced}`);
if (missing.length) console.log(`Ещё нет локальных файлов (${missing.length}): ${missing.join(', ')}`);
