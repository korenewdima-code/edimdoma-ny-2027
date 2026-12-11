# Новогодний стол 2027 — Едим Дома

Лендинг `https://www.edimdoma.ru/novyj-god`. Статическая страница, собирается на Vercel
и отдаётся на edimdoma.ru через nginx-прокси (конфиг — [`deploy/nginx-novyj-god.conf`](deploy/nginx-novyj-god.conf)).

- Рабочая копия на Vercel: https://edimdoma-ny-2027.vercel.app/novyj-god (закрыта от индексации, см. ниже).
- Индексироваться должна только версия на edimdoma.ru: все canonical, og:*, JSON-LD и sitemap указывают туда.

## Конфиг — `site.config.json`

| Ключ | Значение | Где используется |
|---|---|---|
| `SITE_URL` | `https://www.edimdoma.ru` | Organization, WebSite, крошки, иконки |
| `PAGE_PATH` | `/novyj-god` | путь страницы и её ассетов (`/novyj-god/assets/…`) |
| `CANONICAL_URL` | `https://www.edimdoma.ru/novyj-god` | canonical, og:url, og:image, JSON-LD, sitemap |
| `VERCEL_HOST` | `edimdoma-ny-2027.vercel.app` | только для справки и nginx |

`vercel.json` не умеет читать этот файл: если `PAGE_PATH` поменяется, поправьте пути в `vercel.json`
и в конфиге nginx вручную.

## Структура

```
/
├── site.config.json            адреса (см. выше)
├── data/
│   ├── content.json            ВЕСЬ контент: страница, подборки, рецепты, видео, статьи
│   └── recipe-urls.txt         порядок рецептов для npm run content
├── src/
│   ├── index.template.html     вёрстка с подстановками {{…}}
│   └── input.css               Tailwind + пара правил для подгрузки рецептов
├── scripts/
│   ├── build.js                content.json + шаблон → dist/ (карточки, мета, OG, JSON-LD, sitemap, картинки)
│   ├── check.mjs               проверка собранной страницы (JSON-LD, мета, h1, alt, ссылки)
│   ├── fetch-content.py        обновляет рецепты и статьи в content.json с edimdoma.ru
│   └── make-og.mjs             рисует OG-картинку 1200×630 (нужен Google Chrome)
├── assets/
│   ├── css/styles.css          собранный Tailwind (генерируется, встраивается в <head>)
│   ├── js/main.js              мобильное меню, таймер, раскрытие рецептов, плеер VK
│   ├── img/                    исходные картинки (JPG)
│   └── og/og-novyj-god-2027.jpg
├── deploy/nginx-novyj-god.conf конфиг прокси для DevOps
├── tailwind.config.js
├── vercel.json
└── robots.txt                  robots.txt только для vercel.app (Disallow: /), на edimdoma.ru не попадает
```

Выход сборки (`dist/`):

```
dist/
├── novyj-god/index.html        страница
├── novyj-god/assets/…          JS, картинки (WebP + JPG, имена с хешем содержимого), OG
├── novyj-god/site.webmanifest
├── sitemap-novyj-god.xml
├── robots.txt                  копия robots.txt (для vercel.app)
└── serve.json                  правила для локального `serve dist`
```

## Команды

```bash
npm ci
npm run build      # Tailwind → scripts/build.js → scripts/check.mjs
npm run dev        # build + локальный сервер http://localhost:4173/novyj-god
npm run content    # обновить рецепты/статьи в data/content.json с edimdoma.ru
npm run og         # перерисовать OG-картинку (локально, нужен Chrome)
npm run check      # только проверка dist/
```

Деплой: `npx vercel --prod` (Vercel сам выполняет `npm ci` и `npm run build`).

## Как менять контент

Всё в `data/content.json`, после правки — `npm run build`:

- `page` — title, description, og-тексты, h1, даты публикации/изменения, hero, OG-картинка.
- `collections[]` — подборки: `name`, `url`, `image`, `imageAlt`, `count`.
- `recipes[]` — рецепты в порядке вывода. Проще всего менять `data/recipe-urls.txt` и запускать
  `npm run content`: скрипт возьмёт с edimdoma.ru название, описание, время (`totalTime`, ISO 8601),
  выход, рейтинг, автора, дату, категорию и кухню, скачает фото. Рецепты без фото пропускаются.
- `videos[]` — ролики VK Видео: `name` (полное), `shortName` (для карточки), `description`,
  `thumbnail`, `uploadDate` (с таймзоной), `duration` (ISO 8601), `durationLabel`, `url`, `embedUrl`.
  Первый ролик — большой плеер.
- `articles[]` — `type` («Статья»/«Новость»), `headline`, `url`, `image`, `thumb`, `description`,
  даты и автор (`npm run content` подтягивает их с сайта). Первая — большая карточка.
- Поле `_todo` у элемента — список полей с условными значениями. Сборка печатает их списком.

Карточки, ссылки и JSON-LD строятся из одних и тех же данных — разметка не может разойтись с тем,
что видит пользователь. `npm run check` дополнительно сверяет, что каждый URL из JSON-LD есть на странице.

## SEO

### Индексация

- `<meta name="robots" content="index, follow, max-image-preview:large">`.
- На `*.vercel.app` — заголовок `X-Robots-Tag: noindex, nofollow` (vercel.json, условие по host).
  nginx при проксировании ставит заголовок `X-Edimdoma-Proxy: 1` — с ним Vercel noindex не отдаёт
  (условие `missing`), а nginx дополнительно вырезает `X-Robots-Tag`.
- `robots.txt` на Vercel не трогаем (`Disallow: /`, действует только на vercel.app).
  **На edimdoma.ru действует основной robots.txt — проверьте, что `/novyj-god` в нём не закрыт.**
  На 11.12.2026 правил, закрывающих `/novyj-god`, в нём нет.

### Мета и соцсети

title, description, canonical, theme-color, format-detection, иконки (файлы edimdoma.ru),
manifest, Open Graph (+ `vk:image`), Twitter/X `summary_large_image`.
OG-картинка: `assets/og/og-novyj-god-2027.jpg`, 1200×630, ~70 КБ, всё важное — в центре.

### Микроразметка (один `<script type="application/ld+json">` с `@graph`)

Organization (`https://www.edimdoma.ru/#organization` — тот же `@id`, что на главной edimdoma.ru),
WebSite + SearchAction (`/search?q=`), CollectionPage (`…/novyj-god#webpage`), ImageObject,
BreadcrumbList, ItemList рецептов (только url, summary-page), ItemList подборок, VideoObject × 5,
ItemList статей.

### Sitemap

`https://www.edimdoma.ru/sitemap-novyj-god.xml` — одна страница с `lastmod` и `image:image` (hero и OG).
Лежит в корне, а не в `/novyj-god/`: по протоколу sitemap может перечислять только URL ниже своей папки.
**Добавьте её в общий sitemap-индекс edimdoma.ru или в Яндекс.Вебмастер / Google Search Console.**
`lastmod` = `page.dateModified` из content.json — обновляйте при правках.

### SEO-текст

Блок «Что приготовить на Новый год 2027» внизу страницы (~2200 знаков, со ссылками на подборки) —
**черновик для редактора**: функция `renderSeoText` в `scripts/build.js`, в HTML помечен
`data-editor-draft="true"`.

### Скорость

- CSS встроен в `<head>` (≈6 КБ gzip), JS — `defer`.
- Шрифты Google Fonts: preconnect, загрузка без блокировки отрисовки, `display=swap`, только нужные
  начертания (кириллица — через unicode-range). Material Symbols — только 6 иконок (`icon_names`).
- Hero: `<link rel="preload" as="image" fetchpriority="high">`, без lazy. Остальные картинки — lazy,
  `decoding="async"`, явные width/height, `<picture>` с WebP-srcset под размер вывода и JPG-фолбэком.
- Видео: обложка-фасад, iframe VK — только по клику.
- Рецепты: все 126 карточек в HTML; первые 8 видны сразу, остальные раскрываются по 8 при прокрутке.
- Lighthouse (локально, 11.12.2026): mobile Performance 97, desktop 100; Accessibility 100;
  Best Practices 96 (cookie сторонних фавиконов edimdoma.ru — на самом edimdoma.ru их не будет);
  SEO 100 без аудита `is-crawlable` (его валит `robots.txt` vercel.app, на edimdoma.ru не применяется).

## Данные и TODO

Реальные данные: рецепты, подборки, статьи (даты, авторы, описания) — с edimdoma.ru;
Organization/sameAs/поиск — из разметки главной edimdoma.ru; даты двух роликов — со страниц VK.

Условные значения (нужно заполнить в `data/content.json`, убрать из `_todo`):

| Где | Поле | Сейчас |
|---|---|---|
| page | `datePublished`, `dateModified` | 2026-12-15T10:00+03:00 — поставить дату запуска |
| videos (все 5) | `description` | шаблон «<название>. Видеорецепт «Едим Дома»…» |
| видео 456241236, 456240695, 456241269 | `uploadDate` | 2022-12-15, 2021-12-15, 2022-12-25 — оценка по id ролика |
| видео 456241550, 456240405 | `uploadDate` | 21.04.2023 и 26.12.2020 — с VK, время 12:00 условное |
| head | `favicon.svg` | на edimdoma.ru нет SVG-иконки |
| подвал | «О проекте» | ведёт на `#top` — нужен реальный URL |
| видео | бейдж «Мастер-класс», рубрики «Выпечка/Закуски/Десерты» | подобраны вручную |

## Чек-лист после запуска на edimdoma.ru

- [ ] `curl -I https://www.edimdoma.ru/novyj-god` — 200, **нет** `X-Robots-Tag`.
- [ ] Яндекс.Вебмастер → Инструменты → Валидатор микроразметки; Индексирование → Переобход страниц;
      добавить sitemap.
- [ ] Google Rich Results Test и https://validator.schema.org/ — без ошибок.
- [ ] VK: https://vk.com/dev/pages.clearCache (или отправить ссылку в личку и проверить превью).
- [ ] Telegram: отправить ссылку боту @WebpageBot для сброса кэша превью.
- [ ] Facebook Sharing Debugger (https://developers.facebook.com/tools/debug/) → Scrape Again.
- [ ] Проверить, что `/novyj-god` не закрыт в https://www.edimdoma.ru/robots.txt.

## Замечания по вёрстке (не исправлялись)

- Раскрытие рецептов при прокрутке стоит в середине страницы: пока список не раскрыт до конца,
  до «Видео» и «Статей» скроллом не дойти — только через навигацию.
- Логотип в шапке/подвале — иконка `auto_awesome` + текст, не настоящий логотип «Едим Дома».
- title — 61 символ (текст из ТЗ); Google обрезает по ширине в пикселях, а не по символам.
