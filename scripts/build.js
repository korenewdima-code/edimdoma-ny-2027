// Сборка лендинга: src/index.template.html + data/content.json + site.config.json → dist/
//
// - Карточки, ссылки и JSON-LD строятся из одних и тех же данных, поэтому разметка всегда совпадает
//   с видимым контентом.
// - Картинки: WebP в нескольких ширинах + JPG-фолбэк, имена с хешем содержимого (кеш на год безопасен).
// - CSS/JS: ?v=<хеш>.
// - Все абсолютные ссылки (canonical, og:*, JSON-LD, sitemap) — от CANONICAL_URL, не от vercel.app.
//
// Выход:
//   dist/<PAGE_PATH>/index.html        страница
//   dist/<PAGE_PATH>/assets/…          CSS, JS, картинки
//   dist/<PAGE_PATH>/site.webmanifest
//   dist/sitemap-novyj-god-2027.xml
//
// Запуск: npm run build (сначала собирается Tailwind CSS).
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, copyFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, basename, extname, join } from 'node:path';
import sharp from 'sharp';
import { minify } from 'html-minifier-terser';
import { minify as terser } from 'terser';
import { createImages } from './images.js';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const cfg = JSON.parse(read('site.config.json'));
const content = JSON.parse(read('data/content.json'));
const { SITE_URL, PAGE_PATH, CANONICAL_URL, SITE_NAME } = cfg;

const DIST = join(ROOT, 'dist');
const OUT = join(DIST, PAGE_PATH);          // dist/novyj-god-2027
const CACHE = join(ROOT, '.cache', 'img');  // локальный кеш перекодированных картинок
const todos = [];

// ---------- утилиты ----------
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const hashOf = (buf, n = 10) => createHash('sha256').update(buf).digest('hex').slice(0, n);
const abs = (p) => (/^https?:/.test(p) ? p : CANONICAL_URL + p);  // /assets/… → https://www.edimdoma.ru/novyj-god-2027/assets/…
const url = (p) => PAGE_PATH + p;                                // /assets/… → /novyj-god-2027/assets/…

function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}
const fmtCount = (n) => n.toLocaleString('ru-RU').replace(/ /g, ' ');

// PT1H40M → «1 ч 40 мин», PT27H → «1 сут 3 ч»
function fmtTime(iso) {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?$/.exec(iso || '');
  if (!m || (!m[1] && !m[2])) return null;
  let h = +(m[1] || 0); const min = +(m[2] || 0);
  const days = Math.floor(h / 24); h %= 24;
  const parts = [];
  if (days) parts.push(`${days} сут`);
  if (h) parts.push(`${h} ч`);
  if (min && !days) parts.push(`${min} мин`);
  return parts.join(' ') || null;
}

function collectTodos(kind, items) {
  for (const it of [].concat(items)) {
    for (const f of it._todo || []) todos.push(`${kind}: ${it.name || it.headline || it.title || ''} → ${f}`);
  }
}

// ---------- ассеты ----------
// Статические файлы — с хешем содержимого в имени (main.3f2a1c9b.js): кеш на год, immutable.
function copyHashed(p, buf = readFileSync(join(ROOT, p))) {
  const rel = `${dirname(p)}/${basename(p, extname(p))}.${hashOf(buf, 8)}${extname(p)}`;
  mkdirSync(dirname(join(OUT, rel)), { recursive: true });
  writeFileSync(join(OUT, rel), buf);
  return url(rel);
}

const { variants, picture } = createImages({ root: ROOT, out: OUT, publicPrefix: PAGE_PATH, cacheDir: CACHE });

// SVG-спрайт иконок (контуры Material Symbols, вес 400; src/icons.json). Подключается через <use href="#i-…">.
function iconSprite() {
  const icons = JSON.parse(read('src/icons.json'));
  const used = new Set([...read('src/index.template.html').matchAll(/#i-([a-z_-]+)/g), ...read('scripts/build.js').matchAll(/#i-([a-z_-]+)"/g)].map((m) => m[1]));
  const symbols = [...used].filter((n) => icons[n]).map((n) => `<symbol id="i-${n}" viewBox="0 -960 960 960"><path d="${icons[n]}"/></symbol>`);
  const missing = [...used].filter((n) => !icons[n]);
  if (missing.length) throw new Error(`Нет иконок: ${missing.join(', ')}`);
  return `<svg xmlns="http://www.w3.org/2000/svg" style="display:none">${symbols.join('')}</svg>`;
}

// ---------- секции ----------
async function renderCollections(items) {
  const out = [];
  for (const [i, c] of items.entries()) {
    const pic = await picture(c.image, {
      widths: [400, 580], sizes: '(min-width: 1280px) 290px, (min-width: 1024px) 23vw, 46vw',
      alt: c.imageAlt, priority: 'low', // lazy + low: не конкурируют с hero (LCP) за канал
      cls: 'w-full h-full object-cover transition-transform duration-surface-enter ease-surface-enter group-hover:scale-105',
    });
    out.push(`          <a href="${esc(c.url)}" target="_blank" rel="noopener" data-component-id="card-interactive" data-component-type="card" data-component-variant="interactive" class="group relative block aspect-[4/3] rounded-md overflow-hidden border border-outline-variant bg-forest-dark">
            ${pic}
            <div class="absolute inset-0 bg-gradient-to-t from-forest-dark via-forest-dark/40 to-transparent"></div>
            <div class="absolute inset-x-0 bottom-0 p-gutter-md flex items-end justify-between">
              <div>
                <h3 class="font-title text-title-lg text-on-primary" data-design-text-token="title-lg">${esc(c.name)}</h3>
                <p class="font-label text-label-sm text-gold-light tabular-nums" data-design-text-token="label-sm">${fmtCount(c.count)} ${plural(c.count, 'рецепт', 'рецепта', 'рецептов')}</p>
              </div>
              <svg class="icon text-warm-gold" aria-hidden="true"><use href="#i-arrow_forward"></use></svg>
            </div>
          </a>`);
  }
  return out.join('\n\n');
}

const FIRST_RECIPES = 8;
async function renderRecipes(items) {
  const out = [];
  for (const [i, r] of items.entries()) {
    const pic = await picture(r.image, {
      widths: [400, 580], sizes: '(min-width: 1280px) 280px, (min-width: 1024px) 22vw, (min-width: 640px) 45vw, 92vw',
      alt: `${r.name} — фото готового блюда`, cls: 'w-full h-full object-cover', priority: 'low',
    });
    const t = fmtTime(r.totalTime);
    const time = t
      ? `<div class="flex items-center gap-gutter-md text-on-surface-variant"><span class="inline-flex items-center gap-gutter-xs font-body text-body-md tabular-nums" data-design-text-token="body-md"><svg class="icon text-label-lg" aria-hidden="true"><use href="#i-schedule"></use></svg><span class="sr-only">Время приготовления: </span>${esc(t)}</span></div>`
      : '';
    const rating = r.ratingValue
      ? `<div class="flex items-center justify-between pt-gutter-sm border-t border-surface-container"><span class="inline-flex items-center gap-gutter-xs font-label text-label-lg text-on-surface tabular-nums" data-design-text-token="label-lg"><svg class="icon text-warm-gold text-label-lg" aria-hidden="true"><use href="#i-star-fill"></use></svg><span class="sr-only">Рейтинг </span>${Number(r.ratingValue).toFixed(1)}</span></div>`
      : '';
    const deferred = i >= FIRST_RECIPES ? ' recipe-deferred' : '';
    out.push(`          <article class="recipe-card${deferred} h-full bg-surface-container-high border border-outline-variant rounded-md overflow-hidden flex flex-col transition-transform duration-state-change ease-state-change hover:-translate-y-0.5" data-component-id="card-elevated" data-component-type="card" data-component-variant="elevated">
            <a href="${esc(r.url)}" target="_blank" rel="noopener" class="group flex flex-col flex-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-warm-gold">
              <div class="relative aspect-[4/3] bg-surface-container">${pic}</div>
              <div class="p-gutter-md flex flex-col gap-gutter-sm flex-1 justify-between">
                <h3 class="font-title text-title-lg text-on-surface group-hover:text-secondary transition-colors duration-state-change ease-state-change" data-design-text-token="title-lg">${esc(r.name)}</h3>
                <div class="flex flex-col gap-gutter-sm">${time}${rating}</div>
              </div>
            </a>
          </article>`);
  }
  return out.join('\n');
}

async function renderVideoMain(v) {
  const pic = await picture(v.thumbnail, {
    widths: [640, 1024], sizes: '(min-width: 1280px) 690px, (min-width: 1024px) 56vw, 92vw',
    alt: `Видео: ${v.name}`,
    cls: 'w-full h-full object-cover transition-transform duration-surface-enter ease-surface-enter group-hover:scale-105',
  });
  return `            <a href="${esc(v.url)}" target="_blank" rel="noopener" id="video-player" data-vk-oid="${v.vkOwnerId}" data-vk-id="${v.vkId}" aria-label="Смотреть видео: ${esc(v.name)}" class="group relative block flex-1 min-h-[340px] rounded-md overflow-hidden border border-outline-variant bg-burgundy-dark">
              <div class="absolute inset-0">${pic}</div>
              <div class="absolute inset-0 bg-gradient-to-t from-forest-dark via-forest-dark/60 to-transparent"></div>
              <div class="absolute inset-0 flex items-center justify-center">
                <span class="w-16 h-16 rounded-full bg-accent text-on-accent flex items-center justify-center border-2 border-gold-light transition-transform duration-state-change ease-state-change group-hover:scale-110">
                  <svg class="icon text-headline-lg" aria-hidden="true"><use href="#i-play_arrow-fill"></use></svg>
                </span>
              </div>
              <div class="absolute inset-x-0 bottom-0 p-gutter-lg flex flex-col items-start gap-gutter-xs">
                <span class="px-gutter-sm py-gutter-xs rounded-sm bg-forest-dark/95 border border-outline-variant font-mono text-mono-md text-gold-light tabular-nums" data-design-text-token="mono-md">${esc(v.durationLabel)} • ${esc(v.category)}</span>
                <h3 class="font-headline text-headline-md text-on-primary text-balance" data-design-text-token="headline-md">${esc(v.shortName)}</h3>
              </div>
            </a>`;
}

async function renderVideoList(items) {
  const out = [];
  for (const v of items) {
    const pic = await picture(v.thumbnail, { widths: [288], sizes: '(min-width: 640px) 144px, 112px', alt: `Видео: ${v.name}`, cls: 'w-full h-full object-cover' });
    const label = [v.category, v.ageRating].filter(Boolean).join(' · ');
    out.push(`            <a href="${esc(v.url)}" target="_blank" rel="noopener" data-vk-oid="${v.vkOwnerId}" data-vk-id="${v.vkId}" class="group flex items-center gap-gutter-sm sm:gap-gutter-md p-gutter-sm rounded-md border border-outline-variant bg-burgundy-dark hover:bg-forest-dark transition-colors duration-state-change ease-state-change">
              <div class="relative w-28 sm:w-36 aspect-video rounded-sm overflow-hidden shrink-0">
                ${pic}
                <span class="absolute bottom-gutter-xs right-gutter-xs px-gutter-xs py-0.5 rounded-sm bg-forest-dark/90 text-gold-light font-mono text-label-sm tabular-nums" data-design-text-token="label-sm"><span class="sr-only">Длительность </span>${esc(v.durationLabel)}</span>
              </div>
              <div class="flex flex-col gap-gutter-xs">
                <h3 class="font-title text-title-md text-on-secondary group-hover:text-warm-gold transition-colors duration-state-change ease-state-change" data-design-text-token="title-md">${esc(v.shortName)}</h3>
                <span class="font-label text-label-sm text-gold-light" data-design-text-token="label-sm">${esc(label)}</span>
              </div>
            </a>`);
  }
  return out.join('\n\n');
}

async function renderArticleFeatured(a) {
  const pic = await picture(a.image, { widths: [480, 960], sizes: '(min-width: 1280px) 590px, (min-width: 1024px) 48vw, 92vw', alt: a.headline, cls: 'w-full h-full object-cover' });
  return `          <article data-component-id="card-action" data-component-type="card" data-component-variant="action" class="lg:col-span-6 bg-surface-container-high border border-outline-variant rounded-md overflow-hidden flex flex-col transition-transform duration-state-change ease-state-change hover:-translate-y-0.5">
            <a href="${esc(a.url)}" target="_blank" rel="noopener" class="group flex flex-col flex-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-warm-gold">
            <div class="aspect-[4/3] bg-surface-container">${pic}</div>
            <div class="p-gutter-lg flex flex-col gap-gutter-md flex-1 justify-between">
              <div class="flex flex-col gap-gutter-sm">
                <div class="flex items-center gap-gutter-md">
                  <span class="px-gutter-sm py-gutter-xs rounded-sm bg-secondary text-on-secondary font-label text-label-sm uppercase" data-design-text-token="label-sm">${esc(a.type)}</span>
                </div>
                <h3 class="font-headline text-headline-md text-on-surface text-balance group-hover:text-secondary transition-colors duration-state-change ease-state-change" data-design-text-token="headline-md">${esc(a.headline)}</h3>
                <p class="font-body text-body-md text-on-surface-variant text-pretty" data-design-text-token="body-md">${esc(a.description)}</p>
              </div>
              <div class="pt-gutter-md border-t border-outline-variant flex items-center justify-between">
                <span class="font-label text-label-lg text-secondary group-hover:text-primary transition-colors duration-state-change ease-state-change" data-design-text-token="label-lg">Читать статью →</span>
              </div>
            </div>
            </a>
          </article>`;
}

async function renderArticleList(items) {
  const out = [];
  for (const [i, a] of items.entries()) {
    const pad = i === 0 ? ' first:pt-0' : i === items.length - 1 ? ' last:pb-0' : '';
    const pic = await picture(a.thumb || a.image, { widths: [288], sizes: '(min-width: 640px) 144px, 112px', alt: a.headline, cls: 'w-full h-full object-cover' });
    out.push(`            <a href="${esc(a.url)}" target="_blank" rel="noopener" class="group py-gutter-md${pad} flex items-center gap-gutter-sm sm:gap-gutter-md">
              <div class="relative w-28 sm:w-36 aspect-video rounded-sm overflow-hidden shrink-0 bg-surface-container">${pic}</div>
              <div class="flex flex-col gap-gutter-xs">
                <div class="flex items-center gap-gutter-md">
                  <span class="px-gutter-sm py-0.5 rounded-sm bg-secondary text-on-secondary font-label text-label-sm uppercase" data-design-text-token="label-sm">${esc(a.type)}</span>
                </div>
                <h3 class="font-title text-title-lg text-on-surface group-hover:text-secondary transition-colors duration-state-change ease-state-change" data-design-text-token="title-lg">${esc(a.headline)}</h3>
              </div>
            </a>`);
  }
  return out.join('\n\n');
}

function renderBreadcrumbs(crumbs) {
  const items = crumbs.map((c, i) => i < crumbs.length - 1
    ? `<li><a href="${esc(c.url)}" class="hover:text-warm-gold underline-offset-4 hover:underline">${esc(c.name)}</a></li><li aria-hidden="true" class="text-warm-gold">/</li>`
    : `<li aria-current="page" class="text-on-primary">${esc(c.name)}</li>`).join('');
  return `<nav aria-label="Хлебные крошки" class="self-stretch">
          <ol class="flex flex-wrap items-center justify-center gap-gutter-xs font-label text-label-sm text-gold-light" data-design-text-token="label-sm">${items}</ol>
        </nav>`;
}

// ---------- обратный отсчёт (стартовое значение; дальше обновляет main.js) ----------
function countdownText(now = new Date()) {
  const target = Date.UTC(2026, 11, 31, 21, 0, 0); // 1 января 2027, 00:00 МСК
  const diff = target - now.getTime();
  if (diff <= 0) return 'С Новым годом!';
  const d = Math.floor(diff / 864e5), h = Math.floor((diff % 864e5) / 36e5);
  return `До Нового года: ${d} ${plural(d, 'день', 'дня', 'дней')} ${h} ${plural(h, 'час', 'часа', 'часов')}`;
}

// ---------- JSON-LD ----------
function jsonLd({ page, organization: org, collections, recipes, videos, articles }, img) {
  const ORG = `${SITE_URL}/#organization`;
  const WEBSITE = `${SITE_URL}/#website`;
  const PAGE = `${CANONICAL_URL}#webpage`;
  const graph = [
    {
      '@type': 'Organization', '@id': ORG, name: org.name, alternateName: org.alternateName, url: SITE_URL,
      logo: { '@type': 'ImageObject', url: org.logo, width: org.logoWidth, height: org.logoHeight },
      sameAs: org.sameAs,
    },
    {
      '@type': 'WebSite', '@id': WEBSITE, url: SITE_URL, name: SITE_NAME, inLanguage: 'ru', publisher: { '@id': ORG },
      potentialAction: {
        '@type': 'SearchAction',
        target: { '@type': 'EntryPoint', urlTemplate: org.searchUrlTemplate },
        'query-input': 'required name=search_term_string',
      },
    },
    {
      '@type': 'CollectionPage', '@id': PAGE, url: CANONICAL_URL, name: page.title, headline: page.h1,
      description: page.description, inLanguage: 'ru',
      datePublished: page.datePublished, dateModified: page.dateModified,
      isPartOf: { '@id': WEBSITE }, publisher: { '@id': ORG },
      primaryImageOfPage: { '@id': `${CANONICAL_URL}#primaryimage` },
      image: { '@id': `${CANONICAL_URL}#primaryimage` },
      breadcrumb: { '@id': `${CANONICAL_URL}#breadcrumb` },
      mainEntity: { '@id': `${CANONICAL_URL}#recipes` },
      hasPart: [
        { '@id': `${CANONICAL_URL}#collections` },
        { '@id': `${CANONICAL_URL}#articles` },
        ...videos.map((v) => ({ '@id': `${CANONICAL_URL}#video-${v.vkId}` })),
      ],
    },
    {
      '@type': 'ImageObject', '@id': `${CANONICAL_URL}#primaryimage`, url: abs(img.hero.url),
      width: img.hero.width, height: img.hero.height, caption: page.heroAlt, inLanguage: 'ru',
    },
    {
      '@type': 'BreadcrumbList', '@id': `${CANONICAL_URL}#breadcrumb`,
      itemListElement: page.breadcrumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: c.url })),
    },
    {
      '@type': 'ItemList', '@id': `${CANONICAL_URL}#recipes`, name: 'Лучшие новогодние рецепты',
      numberOfItems: recipes.length,
      itemListElement: recipes.map((r, i) => ({ '@type': 'ListItem', position: i + 1, url: r.url })),
    },
    {
      '@type': 'ItemList', '@id': `${CANONICAL_URL}#collections`, name: 'Подборки к празднику',
      numberOfItems: collections.length,
      itemListElement: collections.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, url: c.url })),
    },
    ...videos.map((v) => ({
      '@type': 'VideoObject', '@id': `${CANONICAL_URL}#video-${v.vkId}`, name: v.name, description: v.description,
      thumbnailUrl: [abs(img.videos[v.vkId])], uploadDate: v.uploadDate, duration: v.duration,
      embedUrl: v.embedUrl, url: v.url, inLanguage: 'ru', publisher: { '@id': ORG },
    })),
    {
      '@type': 'ItemList', '@id': `${CANONICAL_URL}#articles`, name: 'Статьи и новости',
      numberOfItems: articles.length,
      itemListElement: articles.map((a, i) => ({ '@type': 'ListItem', position: i + 1, url: a.url })),
    },
  ];
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
}

// ---------- аналитика ----------
// Яндекс.Метрика (счётчик edimdoma.ru, METRIKA_ID в site.config.json).
// - Грузится после load + requestIdleCallback: не мешает первому экрану (0 сторонних запросов до LCP).
// - Параметры — как на edimdoma.ru, включая webvisor (решение заказчика, 12.2026). Вебвизор записывает DOM
//   и может ухудшать INP на слабых телефонах; грузится после load, поэтому на LCP не влияет.
// - Только на *.edimdoma.ru: визиты на рабочую копию vercel.app в счётчик сайта не попадают.
function analyticsSnippet() {
  const id = cfg.METRIKA_ID;
  if (!id) return '  <!-- Яндекс.Метрика: не задан METRIKA_ID в site.config.json -->\n';
  if (!/^\d+$/.test(String(id))) throw new Error('METRIKA_ID должен быть числом');
  const r = 'https://mc.yandex.ru/metrika/tag.js';
  return `  <script>/(^|\\.)edimdoma\\.ru$/.test(location.hostname)&&addEventListener('load',function(){(window.requestIdleCallback||setTimeout)(function(){` +
    `(function(m,e,t,r,i,k,a){m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};m[i].l=1*new Date();` +
    `for(var j=0;j<document.scripts.length;j++){if(document.scripts[j].src===r)return}` +
    `k=e.createElement(t),a=e.getElementsByTagName(t)[0],k.async=1,k.src=r,a.parentNode.insertBefore(k,a)})` +
    `(window,document,'script','${r}','ym');` +
    `ym(${id},'init',{webvisor:true,clickmap:true,referrer:document.referrer,url:location.href,accurateTrackBounce:true,trackLinks:true})},{timeout:3000})})</script>\n` +
    `  <noscript><div><img src="https://mc.yandex.ru/watch/${id}" width="1" height="1" style="position:absolute;left:-9999px" alt=""></div></noscript>\n`;
}

// ---------- <head> ----------
function renderHead(page, assets, ld) {
  const og = assets.og;
  return `  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(page.title)}</title>
  <meta name="description" content="${esc(page.description)}">
  <meta name="robots" content="index, follow, max-image-preview:large">
  <link rel="canonical" href="${CANONICAL_URL}">
  <meta name="theme-color" content="${cfg.THEME_COLOR}">
  <meta name="format-detection" content="telephone=no">

  <!-- Иконки: файлы самого edimdoma.ru, корневые пути — тот же домен, без лишнего соединения
       (на vercel.app их отдаёт rewrite из vercel.json). favicon.svg на сайте нет — TODO -->
  <link rel="icon" href="/favicon.ico" sizes="any">
  <link rel="icon" type="image/png" sizes="32x32" href="/new/favicon-32x32.png">
  <link rel="apple-touch-icon" sizes="180x180" href="/new/apple-touch-icon-180x180.png">
  <link rel="manifest" href="${url('/site.webmanifest')}">

  <!-- Open Graph: VK, Telegram, OK, Facebook -->
  <meta property="og:type" content="website">
  <meta property="og:locale" content="${cfg.LOCALE}">
  <meta property="og:site_name" content="${esc(SITE_NAME)}">
  <meta property="og:title" content="${esc(page.ogTitle)}">
  <meta property="og:description" content="${esc(page.ogDescription)}">
  <meta property="og:url" content="${CANONICAL_URL}">
  <meta property="og:image" content="${og.url}">
  <meta property="og:image:secure_url" content="${og.url}">
  <meta property="og:image:type" content="image/jpeg">
  <meta property="og:image:width" content="${og.width}">
  <meta property="og:image:height" content="${og.height}">
  <meta property="og:image:alt" content="${esc(page.ogImageAlt)}">
  <meta property="vk:image" content="${og.url}">
  <!-- Twitter / X -->
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(page.ogTitle)}">
  <meta name="twitter:description" content="${esc(page.ogDescription)}">
  <meta name="twitter:image" content="${og.url}">
  <meta name="twitter:image:alt" content="${esc(page.ogImageAlt)}">

  <script>document.documentElement.classList.add('js')</script>
  <!-- До LCP — ни одного стороннего домена: шрифты свои, иконки — inline SVG -->
  <link rel="preload" as="image" type="image/avif" imagesrcset="${assets.hero.mobile}" imagesizes="100vw" media="(max-width: 639px)" fetchpriority="high">
  <link rel="preload" as="image" type="image/avif" imagesrcset="${assets.hero.desktop}" imagesizes="100vw" media="(min-width: 640px)" fetchpriority="high">
  <link rel="preload" as="font" type="font/woff2" href="${assets.fonts['playfair-display.woff2']}" crossorigin>
  <!-- Весь CSS (Tailwind после purge, ~6 КБ gzip) встроен: отдельного блокирующего запроса нет -->
  <style>${assets.css}</style>
${assets.analytics}
  <script type="application/ld+json">
${ld}
  </script>`;
}

// ---------- SEO-текст ----------
function renderSeoText(collections) {
  const link = (slug, text) => {
    const c = collections.find((x) => x.url.includes(slug));
    if (!c) throw new Error(`SEO-текст: нет подборки ${slug}`);
    return `<a href="${esc(c.url)}" target="_blank" rel="noopener" class="text-secondary underline underline-offset-2 hover:text-primary">${text}</a>`;
  };
  const p = (html) => `<p class="font-body text-body-md text-on-surface-variant" data-design-text-token="body-md">${html}</p>`;
  const h3 = (t) => `<h3 class="font-title text-title-lg text-on-surface mt-gutter-md" data-design-text-token="title-lg">${t}</h3>`;
  return `<!-- ЧЕРНОВИК ДЛЯ РЕДАКТОРА: SEO-текст «Что приготовить на Новый год 2027» (scripts/build.js → renderSeoText).
         Перед запуском вычитать, проверить факты и при необходимости переписать. -->
    <section id="about" aria-labelledby="about-title" data-editor-draft="true" class="bg-surface-container-low py-section border-t border-outline-variant">
      <div class="max-w-3xl mx-auto px-gutter-lg flex flex-col gap-gutter-sm">
        <h2 id="about-title" class="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface text-center mb-gutter-md" data-design-text-token="headline-lg">Что приготовить на Новый год 2027</h2>
        ${p(`Праздничный стол редко собирают с нуля: в меню на Новый год почти всегда есть место классике и паре новых блюд. Удобнее всего начать с плана — два-три салата, одна-две холодные закуски, горячее с гарниром и десерт. Готовые идеи для любого состава гостей собраны в подборке ${link('novogodnee-menyu', '«Новогоднее меню»')}.`)}
        ${h3('Салаты')}
        ${p(`Без них новогодний стол не обходится: ${link('olivie', 'оливье')}, ${link('tsezar', 'салат цезарь с курицей')}, лёгкий ${link('kalmarov', 'салат из кальмаров')}. Овощи и мясо для салатов можно отварить и нарезать накануне, а заправлять лучше за час до подачи — так салаты не потекут и останутся свежими.`)}
        ${h3('Закуски')}
        ${p('Тарталетки, рулетики из лаваша, фаршированные яйца, сельдь домашнего посола и холодец ставят на стол первыми: пока готовится горячее, гостям есть чем заняться. Большинство холодных закусок спокойно переносят ночь в холодильнике.')}
        ${h3('Горячее и гарниры')}
        ${p(`Главное блюдо вечера — запечённая птица или мясо. ${link('gus-v-duhovke', 'Гусь в духовке')}, утка с яблоками, буженина или ${link('ryba', 'рыба')}, запечённая целиком с лимоном и травами. К горячему подойдут картофель, рис с овощами или тушёная капуста — варианты есть в подборке ${link('garniry', '«Гарниры»')}.`)}
        ${h3('Десерты и выпечка')}
        ${p(`Медовик, наполеон, имбирное печенье и кексы удобно печь за один-два дня до праздника: коржи успевают пропитаться, а печенье можно украсить вместе с детьми. Ещё больше идей — в разделе ${link('vypechka', '«Выпечка»')}.`)}
        ${h3('Год Козы')}
        ${p('По восточному календарю 2027 — год Огненной Козы (Овцы); по лунному календарю он наступает 6 февраля 2027 года. Считается, что символ года любит зелень, овощи, сыр и выпечку, поэтому на столе стоит оставить место свежим салатам, овощным закускам и сырной тарелке.')}
        ${h3('Бюджетный стол')}
        ${p('Сэкономить без потери праздника помогают сезонные овощи, курица вместо гуся или утки, домашние соусы вместо покупных и выпечка вместо дорогого торта. Салаты с крупами, яйцами и овощами получаются сытными и недорогими.')}
        ${h3('Что приготовить заранее')}
        ${p('За два-три дня — холодец, маринованную сельдь, коржи для торта и печенье. Накануне — отварить овощи для салатов, замариновать мясо, приготовить соусы и нарезку. 31 декабря останется заправить салаты, запечь горячее и накрыть на стол.')}
      </div>
    </section>`;
}

// ---------- сборка ----------
async function main() {
  rmSync(DIST, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });

  const { page, collections, recipes, videos, articles } = content;
  for (const [k, v] of Object.entries({ page, collections, recipes, videos, articles })) collectTodos(k, v);

  page.breadcrumbs = [
    { name: 'Главная', url: `${SITE_URL}/` },
    { name: 'Новый год 2027', url: CANONICAL_URL },
  ];

  // Картинки, которые нужны в <head> и JSON-LD
  // Hero (LCP): на мобилке — отдельный центральный кроп под пропорции блока, на десктопе — полный кадр.
  // Под hero тёмная вуаль 75%, поэтому AVIF сжимается сильнее без видимой разницы.
  const heroQ = { avif: 42, webp: 65 };
  const hero = await variants(page.heroImage, [800, 1200], { quality: heroQ });
  const heroM = await variants(page.heroImage, [400, 750, 844], { crop: { aspect: 1.25 }, quality: heroQ });
  const heroPicture = `<picture class="contents">` +
    `<source media="(max-width: 639px)" type="image/avif" srcset="${heroM.srcset('avif')}" sizes="100vw">` +
    `<source media="(max-width: 639px)" type="image/webp" srcset="${heroM.srcset('webp')}" sizes="100vw">` +
    `<source type="image/avif" srcset="${hero.srcset('avif')}" sizes="100vw">` +
    `<source type="image/webp" srcset="${hero.srcset('webp')}" sizes="100vw">` +
    `<img src="${hero.jpg}" width="${hero.jpgWidth}" height="${hero.jpgHeight}" alt="${esc(page.heroAlt)}" fetchpriority="high" decoding="async" class="absolute inset-0 w-full h-full object-cover" style="background-color:${hero.color}"></picture>`;

  const ogBuf = readFileSync(join(ROOT, page.ogImage));
  const ogMeta = await sharp(ogBuf).metadata();
  mkdirSync(dirname(join(OUT, page.ogImage)), { recursive: true });
  copyFileSync(join(ROOT, page.ogImage), join(OUT, page.ogImage));
  const og = { url: `${abs(page.ogImage)}?v=${hashOf(ogBuf, 8)}`, width: ogMeta.width, height: ogMeta.height };
  if (og.width !== 1200 || og.height !== 630) throw new Error('OG-картинка должна быть 1200×630');
  if (ogBuf.length > 300 * 1024) throw new Error('OG-картинка больше 300 КБ');

  const videoThumbs = {};
  for (const v of videos) videoThumbs[v.vkId] = (await variants(v.thumbnail, v === videos[0] ? [640, 1024] : [288])).jpg;

  const assets = {
    js: copyHashed('/assets/js/main.js', Buffer.from((await terser(read('assets/js/main.js'), { ecma: 2017, compress: true, mangle: true })).code)),
    hero: { mobile: heroM.srcset('avif'), desktop: hero.srcset('avif') },
    fonts: {},
    og,
    analytics: analyticsSnippet(),
  };
  // Шрифты: копируем с хешем и подставляем пути в CSS
  let css = read('assets/css/styles.css');
  css = css.replace(/url\((['"]?)\/assets\/fonts\/([^'")]+)\1\)/g, (_, q, f) => {
    assets.fonts[f] = assets.fonts[f] || copyHashed(`/assets/fonts/${f}`);
    return `url(${assets.fonts[f]})`;
  });
  if (!assets.fonts['playfair-display.woff2']) throw new Error('В CSS нет @font-face Playfair Display');
  assets.css = css.replace(/<\/style/gi, '<\\/style');
  const ld = jsonLd(content, { hero: { url: hero.jpg.replace(PAGE_PATH, ''), width: hero.jpgWidth, height: hero.jpgHeight }, videos: Object.fromEntries(Object.entries(videoThumbs).map(([k, u]) => [k, u.replace(PAGE_PATH, '')])) });

  const allRecipes = collections.find((c) => c.url.includes('novogodnee-menyu'));
  const parts = {
    HEAD: renderHead(page, assets, ld),
    CANONICAL_URL,
    SITE_URL,
    H1: esc(page.h1),
    SUBTITLE: esc(page.subtitle),
    COUNTDOWN: countdownText(),
    BREADCRUMBS: renderBreadcrumbs(page.breadcrumbs),
    HERO_PICTURE: heroPicture,
    COLLECTIONS: await renderCollections(collections),
    RECIPES: await renderRecipes(recipes),
    ALL_RECIPES_URL: esc(allRecipes.url),
    VIDEO_MAIN: await renderVideoMain(videos[0]),
    VIDEO_LIST: await renderVideoList(videos.slice(1)),
    ARTICLE_FEATURED: await renderArticleFeatured(articles[0]),
    ARTICLE_LIST: await renderArticleList(articles.slice(1)),
    SEO_TEXT: renderSeoText(collections),
  };

  let html = read('src/index.template.html').replace(/^<!-- Шаблон\.[\s\S]*?-->\n/m, '');
  html = html.replace(/\{\{ASSET:([^}]+)\}\}/g, (_, p) => {
    if (p === '/assets/js/main.js') return assets.js;
    throw new Error(`Неизвестный ассет ${p}`);
  });
  html = html.replace(/\{\{(?!ICON_SPRITE)([A-Z0-9_]+)\}\}/g, (_, k) => {
    if (!(k in parts)) throw new Error(`Нет значения для {{${k}}}`);
    return parts[k];
  });
  html = html.replace('{{ICON_SPRITE}}', iconSprite());
  // Минификация HTML (JSON-LD и встроенный CSS не трогаем — они уже компактные)
  html = await minify(html, {
    collapseWhitespace: true, conservativeCollapse: true, removeComments: true, collapseBooleanAttributes: true,
    removeRedundantAttributes: true, removeScriptTypeAttributes: false, sortAttributes: false, minifyJS: true, minifyCSS: false,
    ignoreCustomComments: [/^\s*ЧЕРНОВИК/],
  });
  writeFileSync(join(OUT, 'index.html'), html);

  // Web App Manifest
  writeFileSync(join(OUT, 'site.webmanifest'), JSON.stringify({
    name: `${page.h1} — ${SITE_NAME}`, short_name: SITE_NAME, lang: 'ru',
    start_url: PAGE_PATH, scope: `${PAGE_PATH}`, display: 'browser',
    theme_color: cfg.THEME_COLOR, background_color: '#FBF6EE',
    icons: [
      { src: `${SITE_URL}/new/favicon-192x192.png`, sizes: '192x192', type: 'image/png' },
      { src: `${SITE_URL}/new/apple-touch-icon-180x180.png`, sizes: '180x180', type: 'image/png' },
    ],
  }, null, 2));

  // Sitemap: лежит в корне сайта (/sitemap-novyj-god-2027.xml), т.к. URL страницы — /novyj-god-2027 без слеша
  const lastmod = page.dateModified;
  writeFileSync(join(DIST, 'sitemap-novyj-god-2027.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
  <url>
    <loc>${CANONICAL_URL}</loc>
    <lastmod>${lastmod}</lastmod>
    <image:image><image:loc>${abs(hero.jpg.replace(PAGE_PATH, ''))}</image:loc></image:image>
    <image:image><image:loc>${abs(page.ogImage)}</image:loc></image:image>
  </url>
</urlset>
`);

  // robots.txt самого vercel.app (Disallow: /) — без изменений; на edimdoma.ru действует основной robots.txt
  copyFileSync(join(ROOT, 'robots.txt'), join(DIST, 'robots.txt'));

  // Локальный просмотр через `serve dist`: те же правила, что в vercel.json
  writeFileSync(join(DIST, 'serve.json'), JSON.stringify({
    cleanUrls: true, trailingSlash: false,
    redirects: [{ source: '/', destination: PAGE_PATH, type: 302 }],
  }, null, 2));

  // Проверки
  const h1 = (html.match(/<h1[\s>]/g) || []).length;
  if (h1 !== 1) throw new Error(`h1 на странице: ${h1}`);
  const noAlt = (html.match(/<img(?![^>]*\balt=")[^>]*>/g) || []);
  if (noAlt.length) throw new Error(`img без alt: ${noAlt.length}`);
  for (const m of html.matchAll(/(?:src|href|srcset|imagesrcset)="([^"]+)"/g)) {
    for (const part of m[1].split(',')) {
      const p = part.trim().split(/\s+/)[0];
      if (!p.startsWith(PAGE_PATH + '/')) continue;
      const file = join(DIST, p.split('?')[0]);
      if (!existsSync(file) || !statSync(file).isFile()) throw new Error(`Битая ссылка на локальный файл: ${p}`);
    }
  }

  const kb = (statSync(join(OUT, 'index.html')).size / 1024).toFixed(0);
  console.log(`dist${PAGE_PATH}/index.html готов (${kb} КБ): ${collections.length} подборок, ${recipes.length} рецептов, ${videos.length} видео, ${articles.length} статей`);
  if (todos.length) {
    console.log(`\nTODO в data/content.json (${todos.length}):`);
    for (const t of todos) console.log('  - ' + t);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
