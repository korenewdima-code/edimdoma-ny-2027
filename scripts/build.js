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
//   dist/sitemap-novyj-god.xml
//
// Запуск: npm run build (сначала собирается Tailwind CSS).
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, copyFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, basename, extname, join } from 'node:path';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const cfg = JSON.parse(read('site.config.json'));
const content = JSON.parse(read('data/content.json'));
const { SITE_URL, PAGE_PATH, CANONICAL_URL, SITE_NAME } = cfg;

const DIST = join(ROOT, 'dist');
const OUT = join(DIST, PAGE_PATH);          // dist/novyj-god
const CACHE = join(ROOT, '.cache', 'img');  // локальный кеш перекодированных картинок
const todos = [];

// ---------- утилиты ----------
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const hashOf = (buf, n = 10) => createHash('sha256').update(buf).digest('hex').slice(0, n);
const abs = (p) => (/^https?:/.test(p) ? p : CANONICAL_URL + p);  // /assets/… → https://www.edimdoma.ru/novyj-god/assets/…
const url = (p) => PAGE_PATH + p;                                // /assets/… → /novyj-god/assets/…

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
function copyVersioned(p) {
  const buf = readFileSync(join(ROOT, p));
  mkdirSync(dirname(join(OUT, p)), { recursive: true });
  writeFileSync(join(OUT, p), buf);
  return `${url(p)}?v=${hashOf(buf)}`;
}

const imgCache = new Map();
// Делает WebP нужных ширин и JPG-фолбэк (не шире исходника). Возвращает URL-ы и размеры.
async function variants(src, widths) {
  const key = src + '|' + widths.join(',');
  if (imgCache.has(key)) return imgCache.get(key);
  const file = join(ROOT, src);
  const buf = readFileSync(file);
  const h = hashOf(buf, 8);
  const meta = await sharp(buf).metadata();
  const ws = [...new Set(widths.map((w) => Math.min(w, meta.width)))].sort((a, b) => a - b);
  const dir = dirname(src);
  const name = basename(src, extname(src));
  const out = { width: meta.width, height: meta.height, webp: [], jpg: null };

  const emit = async (rel, make) => {
    const cached = join(CACHE, rel);
    if (!existsSync(cached)) {
      mkdirSync(dirname(cached), { recursive: true });
      writeFileSync(cached, await make());
    }
    mkdirSync(dirname(join(OUT, rel)), { recursive: true });
    copyFileSync(cached, join(OUT, rel));
    return url(rel);
  };

  for (const w of ws) {
    const rel = `${dir}/${name}.${h}.${w}.webp`;
    out.webp.push({ w, url: await emit(rel, () => sharp(buf).resize({ width: w }).webp({ quality: 72, effort: 5 }).toBuffer()) });
  }
  const maxW = ws[ws.length - 1];
  out.jpg = await emit(`${dir}/${name}.${h}.jpg`, () =>
    sharp(buf).resize({ width: maxW }).jpeg({ quality: 78, mozjpeg: true, progressive: true }).toBuffer());
  out.jpgWidth = maxW;
  out.jpgHeight = Math.round((meta.height * maxW) / meta.width);
  imgCache.set(key, out);
  return out;
}

// <picture> с WebP-srcset и JPG-фолбэком. width/height — против CLS.
async function picture(src, { widths, sizes, alt, cls = '', lazy = true, priority = false }) {
  const v = await variants(src, widths);
  const srcset = v.webp.map((x) => `${x.url} ${x.w}w`).join(', ');
  const loading = lazy ? ' loading="lazy" decoding="async"' : ' decoding="async"';
  const fp = priority ? ' fetchpriority="high"' : '';
  return `<picture class="contents"><source type="image/webp" srcset="${srcset}" sizes="${sizes}">` +
    `<img src="${v.jpg}" width="${v.jpgWidth}" height="${v.jpgHeight}" alt="${esc(alt)}"${loading}${fp} class="${cls}"></picture>`;
}

// ---------- секции ----------
async function renderCollections(items) {
  const out = [];
  for (const [i, c] of items.entries()) {
    const pic = await picture(c.image, {
      widths: [320, 580], sizes: '(min-width: 1280px) 290px, (min-width: 1024px) 23vw, 46vw',
      alt: c.imageAlt, lazy: i >= 4,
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
              <span class="material-symbols-outlined text-warm-gold" aria-hidden="true">arrow_forward</span>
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
      widths: [290, 580], sizes: '(min-width: 1280px) 280px, (min-width: 1024px) 22vw, (min-width: 640px) 45vw, 92vw',
      alt: `${r.name} — фото готового блюда`, cls: 'w-full h-full object-cover',
    });
    const t = fmtTime(r.totalTime);
    const time = t
      ? `<div class="flex items-center gap-gutter-md text-on-surface-variant"><span class="inline-flex items-center gap-gutter-xs font-body text-body-md tabular-nums" data-design-text-token="body-md"><span class="material-symbols-outlined text-label-lg" aria-hidden="true">schedule</span><span class="sr-only">Время приготовления: </span>${esc(t)}</span></div>`
      : '';
    const rating = r.ratingValue
      ? `<div class="flex items-center justify-between pt-gutter-sm border-t border-surface-container"><span class="inline-flex items-center gap-gutter-xs font-label text-label-lg text-on-surface tabular-nums" data-design-text-token="label-lg"><span class="material-symbols-outlined text-warm-gold text-label-lg" style="font-variation-settings: 'FILL' 1;" aria-hidden="true">star</span><span class="sr-only">Рейтинг </span>${Number(r.ratingValue).toFixed(1)}</span></div>`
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
                  <span class="material-symbols-outlined text-headline-lg" style="font-variation-settings: 'FILL' 1;" aria-hidden="true">play_arrow</span>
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
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }, null, 1).replace(/</g, '\\u003c');
}

// ---------- <head> ----------
function renderHead(page, assets, ld) {
  const og = assets.og;
  // Только нужные начертания; Google Fonts сам отдаёт кириллический subset через unicode-range.
  const fonts = 'https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700&amp;family=Raleway:wght@400;500;600;700&amp;family=Red+Hat+Mono:wght@500&amp;display=swap';
  // Material Symbols: только 6 используемых иконок (icon_names), а не весь шрифт
  const icons = 'https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,400,0..1,0&amp;icon_names=arrow_forward,auto_awesome,menu,play_arrow,schedule,star&amp;display=block';
  // Шрифты грузятся без блокировки отрисовки: текст сразу виден системным шрифтом (font-display: swap)
  const asyncCss = (href, after = '') => `<link rel="preload" as="style" href="${href}" onload="this.onload=null;this.rel='stylesheet';${after}">\n  <noscript><link rel="stylesheet" href="${href}"></noscript>`;
  // Иконки-лигатуры прячем, пока не загрузился их шрифт (иначе мелькнут слова вроде «arrow_forward»)
  const showIcons = `var d=document.documentElement;document.fonts.load('24px &quot;Material Symbols Outlined&quot;','star').then(function(){d.classList.add('icons')},function(){d.classList.add('icons')})`;
  return `  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(page.title)}</title>
  <meta name="description" content="${esc(page.description)}">
  <meta name="robots" content="index, follow, max-image-preview:large">
  <link rel="canonical" href="${CANONICAL_URL}">
  <meta name="theme-color" content="${cfg.THEME_COLOR}">
  <meta name="format-detection" content="telephone=no">

  <!-- Иконки: файлы edimdoma.ru (favicon.svg на сайте нет — TODO) -->
  <link rel="icon" href="${SITE_URL}/favicon.ico" sizes="any">
  <link rel="icon" type="image/png" sizes="32x32" href="${SITE_URL}/new/favicon-32x32.png">
  <link rel="apple-touch-icon" sizes="180x180" href="${SITE_URL}/new/apple-touch-icon-180x180.png">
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

  <script>document.documentElement.classList.add('js');if(!document.fonts)document.documentElement.classList.add('icons');setTimeout(function(){document.documentElement.classList.add('icons')},4000)</script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="preload" as="image" type="image/webp" imagesrcset="${assets.hero.srcset}" imagesizes="100vw" fetchpriority="high">
  ${asyncCss(fonts)}
  ${asyncCss(icons, showIcons)}
  <style>${assets.css}</style>
  <style>
    .material-symbols-outlined{display:inline-block;width:1em;height:1em;line-height:1!important;box-sizing:content-box;overflow:hidden;white-space:nowrap;direction:ltr;vertical-align:middle}
    .js:not(.icons) .material-symbols-outlined{color:transparent!important}
  </style>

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
  const hero = await variants(page.heroImage, [640, 828, 1200]);
  const heroPicture = `<picture class="contents"><source type="image/webp" srcset="${hero.webp.map((x) => `${x.url} ${x.w}w`).join(', ')}" sizes="100vw">` +
    `<img src="${hero.jpg}" width="${hero.jpgWidth}" height="${hero.jpgHeight}" alt="${esc(page.heroAlt)}" fetchpriority="high" decoding="async" class="absolute inset-0 w-full h-full object-cover"></picture>`;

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
    // CSS (~22 КБ, ~6 КБ gzip) встраивается в <head>: нет блокирующего запроса, быстрее первая отрисовка
    css: read('assets/css/styles.css').replace(/<\/style/gi, '<\\/style'),
    js: copyVersioned('/assets/js/main.js'),
    hero: { srcset: hero.webp.map((x) => `${x.url} ${x.w}w`).join(', ') },
    og,
  };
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
  html = html.replace(/\{\{([A-Z0-9_]+)\}\}/g, (_, k) => {
    if (!(k in parts)) throw new Error(`Нет значения для {{${k}}}`);
    return parts[k];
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

  // Sitemap: лежит в корне сайта (/sitemap-novyj-god.xml), т.к. URL страницы — /novyj-god без слеша
  const lastmod = page.dateModified;
  writeFileSync(join(DIST, 'sitemap-novyj-god.xml'), `<?xml version="1.0" encoding="UTF-8"?>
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
