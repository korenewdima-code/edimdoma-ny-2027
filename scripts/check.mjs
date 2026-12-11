// Проверка собранной страницы: JSON-LD, мета-теги, заголовки, alt, локальные ссылки.
// Запуск: npm run check (после npm run build)
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const cfg = JSON.parse(readFileSync(join(ROOT, 'site.config.json'), 'utf8'));
const html = readFileSync(join(ROOT, 'dist', cfg.PAGE_PATH, 'index.html'), 'utf8');
const errors = [];
const ok = (cond, msg) => { if (!cond) errors.push(msg); };

// --- JSON-LD ---
const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
ok(blocks.length === 1, `JSON-LD блоков: ${blocks.length} (нужен 1)`);
const ld = JSON.parse(blocks[0][1]);
const graph = ld['@graph'];
const byType = (t) => graph.filter((n) => n['@type'] === t);
const ids = new Set(graph.map((n) => n['@id']));
const required = {
  Organization: ['@id', 'name', 'url', 'logo', 'sameAs'],
  WebSite: ['@id', 'url', 'name', 'potentialAction'],
  CollectionPage: ['@id', 'name', 'description', 'url', 'inLanguage', 'datePublished', 'dateModified', 'isPartOf', 'publisher', 'primaryImageOfPage'],
  BreadcrumbList: ['itemListElement'],
  ItemList: ['name', 'itemListElement'],
  VideoObject: ['name', 'description', 'thumbnailUrl', 'uploadDate', 'duration', 'embedUrl'],
};
for (const [t, fields] of Object.entries(required)) {
  const nodes = byType(t);
  ok(nodes.length > 0, `нет ${t}`);
  for (const n of nodes) for (const f of fields) ok(n[f] !== undefined && n[f] !== null && n[f] !== '', `${t} ${n['@id'] || ''}: нет ${f}`);
}
for (const v of byType('VideoObject')) {
  ok(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?([+-]\d{2}:\d{2}|Z)$/.test(v.uploadDate), `VideoObject ${v.name}: uploadDate без таймзоны`);
  ok(/^PT(\d+H)?(\d+M)?(\d+S)?$/.test(v.duration), `VideoObject ${v.name}: duration не ISO 8601`);
}
// все URL абсолютные, все ссылки @id ведут на узлы графа
(function walk(node, path) {
  if (Array.isArray(node)) return node.forEach((x, i) => walk(x, `${path}[${i}]`));
  if (node && typeof node === 'object') {
    const keys = Object.keys(node);
    if (keys.length === 1 && keys[0] === '@id') ok(ids.has(node['@id']), `${path}: ссылка на несуществующий @id ${node['@id']}`);
    for (const [k, v] of Object.entries(node)) {
      if (typeof v === 'string' && /(^url$|Url$|^item$|^logo$|^@id$|^embedUrl$|^sameAs$)/.test(k)) ok(/^https:\/\//.test(v), `${path}.${k}: не абсолютный URL ${v}`);
      if (Array.isArray(v) && /(Url$|^sameAs$)/.test(k)) v.forEach((u) => ok(/^https:\/\//.test(u), `${path}.${k}: не абсолютный URL ${u}`));
      walk(v, `${path}.${k}`);
    }
  }
})(graph, '@graph');
ok(!/TODO/.test(blocks[0][1]), 'в JSON-LD осталось слово TODO');
ok(!/vercel\.app/.test(html), 'в HTML есть ссылки на vercel.app');

// JSON-LD ↔ видимый контент
const recipesList = graph.find((n) => n['@id'].endsWith('#recipes'));
for (const li of recipesList.itemListElement) ok(html.includes(`<a href="${li.url}"`), `рецепт из JSON-LD не найден на странице: ${li.url}`);
const cols = graph.find((n) => n['@id'].endsWith('#collections'));
for (const li of cols.itemListElement) ok(html.includes(`<a href="${li.url}"`), `подборка из JSON-LD не найдена: ${li.url}`);
const arts = graph.find((n) => n['@id'].endsWith('#articles'));
for (const li of arts.itemListElement) ok(html.includes(`<a href="${li.url}"`), `статья из JSON-LD не найдена: ${li.url}`);
for (const v of byType('VideoObject')) ok(html.includes(`<a href="${v.url}"`), `видео из JSON-LD не найдено: ${v.url}`);

// --- мета ---
const meta = (attr, name) => (html.match(new RegExp(`<meta ${attr}="${name}" content="([^"]*)"`)) || [])[1];
const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
const desc = meta('name', 'description') || '';
ok(/^<!DOCTYPE html>\s*<html lang="ru">/.test(html), 'нет <html lang="ru">');
ok(title.length > 0 && title.length <= 61, `title ${title.length} символов`);
ok(desc.length >= 140 && desc.length <= 160, `description ${desc.length} символов (нужно 140–160)`);
ok(html.includes(`<link rel="canonical" href="${cfg.CANONICAL_URL}">`), 'нет canonical');
ok(meta('name', 'robots') === 'index, follow, max-image-preview:large', 'robots meta');
for (const p of ['og:type', 'og:locale', 'og:site_name', 'og:title', 'og:description', 'og:url', 'og:image', 'og:image:width', 'og:image:height', 'og:image:alt', 'og:image:type', 'vk:image'])
  ok(meta('property', p), `нет ${p}`);
for (const p of ['twitter:card', 'twitter:title', 'twitter:description', 'twitter:image', 'twitter:image:alt']) ok(meta('name', p), `нет ${p}`);
ok((meta('property', 'og:description') || '').length <= 200, 'og:description длиннее 200');
ok(meta('property', 'og:url') === cfg.CANONICAL_URL, 'og:url ≠ CANONICAL_URL');
ok((meta('property', 'og:image') || '').startsWith(cfg.CANONICAL_URL + '/'), 'og:image не от CANONICAL_URL');

// --- структура ---
ok((html.match(/<h1[\s>]/g) || []).length === 1, 'h1 должен быть ровно один');
// пиксель Метрики в <noscript> — служебный, alt="" для него правильный
const imgHtml = html.replace(/<img src="https:\/\/mc\.yandex\.ru\/watch\/[^>]*>/g, '');
ok(!/<img(?![^>]*\balt="[^"]+")[^>]*>/.test(imgHtml), 'есть img без alt');
ok(!/<img(?![^>]*\bwidth=)[^>]*>/.test(imgHtml), 'есть img без width/height');
ok(!/rel="[^"]*nofollow/.test(html), 'есть rel=nofollow');
ok(/<nav aria-label="Хлебные крошки"/.test(html), 'нет хлебных крошек');
for (const m of html.matchAll(/(?:src|href|srcset|imagesrcset)="([^"]+)"/g)) {
  for (const part of m[1].split(',')) {
    const p = part.trim().split(/\s+/)[0];
    if (p.startsWith(cfg.PAGE_PATH + '/')) ok(existsSync(join(ROOT, 'dist', p.split('?')[0])), `нет файла ${p}`);
  }
}

const seoText = html.slice(html.indexOf('id="about"'), html.indexOf('</section>', html.indexOf('id="about"')))
  .replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
ok(seoText.length >= 1500 && seoText.length <= 2500, `SEO-текст ${seoText.length} знаков`);

console.log(`JSON-LD: ${graph.length} узлов (${[...new Set(graph.map((n) => n['@type']))].join(', ')})`);
console.log(`title ${title.length} симв., description ${desc.length} симв., SEO-текст ${seoText.length} знаков`);
if (errors.length) { console.error('ОШИБКИ:\n  ' + errors.join('\n  ')); process.exit(1); }
console.log('Проверка пройдена');
