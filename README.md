# Новогодний стол 2027 — Едим Дома (прототип)

Прототип новогоднего лендинга edimdoma.ru для согласования дизайна. Исходник: экспорт Google Stitch
(`stitch_festive_new_year_recipe_landing.zip` → `code.html`). **Не продакшен**: сайт закрыт от индексации
(`<meta name="robots" content="noindex, nofollow">`, заголовок `X-Robots-Tag` и `robots.txt` с `Disallow: /`).

Дальше лендинг будет перенесён в Next.js-фронтенд. Тема Tailwind в `tailwind.config.js` готова к переносу как есть.

## Структура

```
/
├── index.html               главный (и единственный) экран, адаптивный: десктоп + мобилка
├── assets/
│   ├── css/styles.css       собранный Tailwind (минифицирован, генерируется)
│   ├── js/main.js           мобильное меню, таймер, подгрузка рецептов
│   ├── data/recipes.json    данные рецептов (npm run recipes)
│   └── img/                 локальные изображения (см. «Изображения»)
├── src/input.css            точка входа Tailwind
├── tailwind.config.js       тема, перенесённая из inline tailwind.config экспорта
├── scripts/
│   ├── build-dist.mjs       копирует сайт в dist/ для Vercel
│   ├── images.json          соответствие «имя файла → исходная ссылка Stitch»
│   └── localize-images.mjs  подменяет внешние ссылки на локальные файлы
├── robots.txt
├── vercel.json
└── package.json
```

## Команды

```bash
npm ci              # установка
npm run build       # Tailwind → assets/css/styles.css (minify) + копия сайта в dist/
npm run dev         # пересборка CSS при изменениях
npm start           # локальный сервер (serve .) → http://localhost:3000
npm run images      # подставить локальные картинки вместо ссылок Stitch
```

## Сборка и деплой

- Tailwind CDN (`cdn.tailwindcss.com`) заменён на сборку Tailwind CSS v3.4 с плагинами `forms` и
  `container-queries` — теми же, что подключал CDN. Классы в разметке не менялись.
- Vercel собирает проект сам: `buildCommand: npm run build`, `outputDirectory: dist`. В `dist/` попадают только
  `index.html`, `robots.txt` и `assets/` — конфиги, `node_modules` и исходники наружу не отдаются.
- `assets/css/styles.css` при этом **закоммичен**, чтобы страница открывалась через `npx serve .` сразу
  после клонирования, без сборки. После правок разметки запускайте `npm run build` и коммитьте CSS.
- `vercel.json`: `cleanUrls: true`, `X-Robots-Tag: noindex, nofollow` для всех путей,
  `Cache-Control: public, max-age=31536000, immutable` для `/assets/*`.
  Поэтому при сборке ссылки на `styles.css` и `main.js` в `dist/index.html` получают `?v=<хеш содержимого>`
  (`scripts/build-dist.mjs`) — после изменения CSS/JS посетители сразу получают новую версию. Картинки при замене
  нужно класть под новым именем. `/assets/data/*` (список рецептов) не кэшируется.
- Проект на Vercel: `edimdoma-ny-2027`.

## Изображения — ⚠️ пока внешние ссылки

Оставшаяся картинка Stitch (hero) — по ссылкам. Stitch отдаёт картинки по ссылкам `lh3.googleusercontent.com/aida/...`. **Они доступны только после входа в
Google-аккаунт владельца проекта Stitch** (без авторизации — редирект на accounts.google.com), поэтому
скачать их автоматически не удалось, и у посетителей без этого входа картинки будут битыми.

Как исправить:
1. Скачайте картинки из Stitch (или откройте ссылки ниже в браузере, где вы вошли в Google, и сохраните).
2. Положите их в `assets/img/` с именами из таблицы (расширение может быть `.jpg`, `.png` или `.webp`).
3. `npm run images && npm run build`, затем закоммитьте и задеплойте.

| # | Файл | alt | Исходная ссылка Stitch |
|---|---|---|---|
| 1 | `hero.jpg` | Праздничный новогодний стол со свечами, еловыми ветвями и золотыми украшениями | https://lh3.googleusercontent.com/aida/ALJJyrD0tWf5ZQvYpChGU-sZRh-6rK_cxaGWG8S3HgjeIdmimA4-a19ueu5yrbm1NtrP8qwKyJkghImpEpZhdrsZB3Cv8N8us6S82FgueVGRxA5kZdaiYHhXySEFV42WwKE7xgIsvuNvCpFiMI62GJRTk61e-t_7unG9etR_Y5TvtyW01dnQVszboTbNOoutHQzrQLlirgUfCeYhjs1kxBMU1aiScGd0HgylgVLRnrFO2PPxtCNiIp8zj_y8iQKvNas |

## Ссылки-заглушки, которые нужно связать с реальными URL edimdoma.ru

В экспорте нет буквальных `href="#"`: все ссылки ведут на якоря этой же страницы (`#recipes`, `#collections`,
`#video`, `#articles`, `#top`). По сути это заглушки — ниже всё, что нужно заменить на настоящие адреса.

### Шапка и навигация (шапка, мобильное меню, подвал)

| Строка в index.html | Сейчас | Элемент |
|---|---|---|
| 31 | `#top` | Едим Дома |
| 39 | `#recipes` | Рецепты |
| 40 | `#collections` | Подборки |
| 41 | `#video` | Видео |
| 42 | `#articles` | Статьи |
| 57 | `#recipes` | Рецепты |
| 58 | `#collections` | Подборки |
| 59 | `#video` | Видео |
| 60 | `#articles` | Статьи |
| 729 | `#recipes` | Рецепты |
| 730 | `#collections` | Подборки |
| 731 | `#video` | Видео |
| 732 | `#articles` | Статьи |
| 733 | `#top` | О проекте |

### Подборки / теги — ✅ связаны

Блок «Подборки к празднику» показывает 8 тегов edimdoma.ru (два ряда по 4) (количество рецептов — с их страниц на 11.12.2026):

| Тег | Ссылка | Обложка |
|---|---|---|
| Оливье (73) | https://www.edimdoma.ru/retsepty/tags/488-olivie | `assets/img/tags/olivie.jpg` — фото рецепта 151089 |
| Салат цезарь с курицей (80) | https://www.edimdoma.ru/retsepty/tags/96626-salat-tsezar-s-kuritsey | `assets/img/tags/salat-tsezar-s-kuritsey.jpg` — 147950 |
| Гусь в духовке (72) | https://www.edimdoma.ru/retsepty/tags/505-gus-v-duhovke | `assets/img/tags/gus-v-duhovke.jpg` — 137723 |
| Салат из кальмаров (104) | https://www.edimdoma.ru/retsepty/tags/31478-salat-iz-kalmarov | `assets/img/tags/salat-iz-kalmarov.jpg` — 151494 |
| Новогоднее меню (1 274) | https://www.edimdoma.ru/retsepty/tags/5301-novogodnee-menyu | `assets/img/tags/novogodnee-menyu.jpg` — 154831 |
| Рыба (6 196) | https://www.edimdoma.ru/retsepty/tags/173-ryba | `assets/img/tags/ryba.jpg` — 155049 |
| Выпечка (10 000) | https://www.edimdoma.ru/retsepty/tags/183-vypechka | `assets/img/tags/vypechka.jpg` — 155594 |
| Гарниры (682) | https://www.edimdoma.ru/retsepty/tags/286-garniry | `assets/img/tags/garniry.jpg` — 151402 |

Обложки выбраны вручную из рецептов тега (первые фото на страницах тегов часто не по теме или рекламные).
У «Выпечки» сайт отдаёт ровно 10 000 — похоже на верхний предел счётчика, а не на точное число.

Все ссылки на edimdoma.ru (теги, рецепты, статьи) открываются в новой вкладке (`target="_blank" rel="noopener"`); якоря навигации по странице — в той же.

### Видео — ✅ связаны, играют на странице

Ролики VK Видео (сообщество «Едим Дома», oid -17079934). Обложки, названия и длительность — из embed-плеера VK,
обложки сохранены локально в `assets/img/video/` (ссылки vkuserphoto подписаны и могут меняться).

| Место | Ролик | Ссылка | Длит. |
|---|---|---|---|
| большой плеер | Рецепты легких и вкусных салатов от Юлии Высоцкой | https://vkvideo.ru/video-17079934_456241550 | 36:34 |
| список, 1 | Шоколадное печенье на Новый год (6+) | https://vkvideo.ru/video-17079934_456241236 | 08:15 |
| список, 2 | Быстрые сырные закуски к новогоднему столу (6+) | https://vkvideo.ru/video-17079934_456240695 | 11:24 |
| список, 3 | Новогодний торт с лимонным кремом и меренгой (18+) | https://vkvideo.ru/video-17079934_456241269 | 09:12 |
| список, 4 | Новогодний шоколадный пирог с имбирными цукатами (18+) | https://vkvideo.ru/video-17079934_456240405 | 08:43 |

Как работает (`initVideo` в `assets/js/main.js`):
- до клика показывается своя обложка с кнопкой Play — плеер VK не грузится, страница остаётся лёгкой;
- клик по большой карточке или по ролику справа загружает в большое окно iframe
  `https://vkvideo.ru/video_ext.php?oid=…&id=…&hd=2&autoplay=1`; выбранный ролик в списке подсвечивается;
- без JS, а также по Ctrl/Cmd-клику или средней кнопкой ролик открывается на vkvideo.ru в новой вкладке.
- Названия в списке сокращены (без «от Юлии Высоцкой | #сладкоесолёное №…»), полное — в alt и title плеера.
  Возрастная маркировка из названий VK (6+, 18+) вынесена в подпись рядом с рубрикой.
- Перед роликом VK может показать рекламный преролл — это настройка VK, не лендинга.

### Статьи и новости — ✅ связаны

Даты убраны, у всех статей бейдж «Статья». Название — заголовок H1 статьи, фото — заглавное (og:image, 1200×675),
у большой карточки ещё и описание (meta description). Для списка фото уменьшены до 480 px (`*-thumb.jpg`).

| Место | Статья | Ссылка | Фото |
|---|---|---|---|
| большая карточка | Чем заправить "Цезарь": 3 соуса вместо магазинной заправки — оригинальный, без анчоусов и "на скорую руку" | https://www.edimdoma.ru/jivem_doma/posts/45357-chem-zapravit-tsezar-3-sousa-vmesto-magazinnoy-zapravki-originalnyy-bez-anchousov-i-na-skoruyu-ruku | `assets/img/articles/45357.jpg` |
| список, 1 | Печем новогоднее печенье: подборка рецептов от «Едим Дома» | https://www.edimdoma.ru/jivem_doma/posts/24307-pechem-novogodnee-pechenie-podborka-retseptov-ot-edim-doma | `assets/img/articles/24307-thumb.jpg` |
| список, 2 | Секреты приготовления рваной говядины и свинины | https://www.edimdoma.ru/jivem_doma/posts/32264-sekrety-prigotovleniya-rvanoy-govyadiny-i-svininy | `assets/img/articles/32264-thumb.jpg` |
| список, 3 | Традиционные блюда для новогоднего стола | https://www.edimdoma.ru/jivem_doma/posts/23796-traditsionnye-blyuda-dlya-novogodnego-stola | `assets/img/articles/23796-thumb.jpg` |
| список, 4 | Готовим утку в духовке: 10 лучших рецептов от «Едим Дома» | https://www.edimdoma.ru/jivem_doma/posts/23222-gotovim-utku-v-duhovke-10-luchshih-retseptov-ot-edim-doma | `assets/img/articles/23222-thumb.jpg` |
| список, 5 | Праздничные мясные блюда на Новый год: 20 рецептов от «Едим Дома» | https://www.edimdoma.ru/jivem_doma/posts/21819-prazdnichnye-myasnye-blyuda-na-novyy-god-20-retseptov-ot-edim-doma | `assets/img/articles/21819-thumb.jpg` |

### Соцсети (подвал)

| Строка в index.html | Сейчас | Элемент |
|---|---|---|
| 737 | `#top` | ВКонтакте |
| 740 | `#top` | Telegram |
| 743 | `#top` | YouTube |

### Элементы, которые вообще не являются ссылками, но должны ими стать

| Где | Элемент | Что нужно |
|---|---|---|
| Блок «Лучшие новогодние рецепты» | Кнопка «Все новогодние рецепты» (`<button>`) | Заменить на `<a>` на новогодний тег/подборку |
| Шапка | Кнопка «Поиск рецептов» | Повесить переход на поиск edimdoma.ru |

## Блок «Лучшие новогодние рецепты»

- Список рецептов — `data/recipe-urls.txt` (131 ссылка, порядок = порядок на странице).
- `npm run recipes` (Python 3, без зависимостей) обходит страницы, берёт из JSON-LD (schema.org/Recipe)
  название, фото, время и рейтинг, скачивает фото в `assets/img/recipes/<id>.jpg` и пишет `assets/data/recipes.json`.
  Затем `npm run build`.
- Карточки рендерит `assets/js/main.js`: первые 8 сразу, дальше по 8 при приближении к концу списка
  (IntersectionObserver + запасной обработчик scroll). Если пользователь ушёл по якорю ниже списка
  («Видео», «Статьи»), подгрузка не срабатывает, чтобы контент не сдвигался.
- Из карточки убраны сложность и количество сохранений. Время и рейтинг показываются, если они есть на сайте;
  номера 1–3 на первых трёх карточках сохранены из макета. Карточка целиком — ссылка на рецепт.
- `/assets/data/*` не кэшируется на год (в отличие от css/js/img), чтобы обновлённый список подхватывался сразу.

Особенности данных (на 11.12.2026):
- **Без фото на сайте — 5 рецептов**, показываются в конце списка с иконкой-заглушкой: 1197 «Салат «царский»»,
  6327 «Курица под кайфом», 7850 «Холодец из куриных лапок с окорочком», 34439 «Шапка мономаха…»,
  16402 «Салат "козёл в огороде"».
- Время не указано у 26 рецептов, рейтинга нет у 5 — у них эти строки скрыты.
- Долгие рецепты показываются в сутках: например, 50975 «Мандариновая настойка» — «49 сут» (на сайте 1176 ч 30 мин).
- Названия взяты как есть с сайта, включая разнобой в регистре и кавычках («Салат "цезарь"», «Торт «пражский»»).

## Что изменено относительно экспорта Stitch

- `cdn.tailwindcss.com` + inline `tailwind.config` → `tailwind.config.js` + собранный `assets/css/styles.css`.
- Добавлены `meta robots noindex, nofollow`, `meta description`, `preconnect` к Google Fonts.
  `lang="ru"` и `<title>` в экспорте уже были правильные.
- Таймер «До Нового года» теперь считает на JS до 01.01.2027 00:00 МСК (UTC+3) с правильными склонениями
  («22 дня 14 часов»); в последние сутки показывает часы и минуты, после полуночи — «С Новым годом!».
- Inline-скрипт мобильного меню вынесен в `assets/js/main.js` (логика та же).
- `loading="lazy"` у всех картинок, кроме hero (`fetchpriority="high"`) и первого ряда подборок.
  alt у всех `<img>` уже были на русском — оставлены.
- Починка: `body` имел фиксированный `min-h-[1024px]` — артефакт Stitch (он сам пометил его
  `data-stitch-vh="min-h-[1024px]===min-h-screen"`); заменён на `min-h-screen`.
- Дизайн, цвета, тексты и классы вёрстки не менялись.

## Замечания по вёрстке (не исправлялись)

- «Все новогодние рецепты» и «Поиск» — кнопки без действия (см. выше).
- Подгрузка рецептов при скролле стоит в середине лендинга: пока список не догружен до конца (131 карточка, ~17 пачек), до блоков «Видео» и «Статьи» скроллом не дойти — только через навигацию.
- Ссылки соцсетей и «О проекте» ведут на `#top`.
- Иконки Material Symbols грузятся всем шрифтом (variable, ~300 КБ+) ради ~10 иконок, с `display=block`:
  до загрузки шрифта иконки невидимы. При переносе в Next.js лучше заменить на SVG.
- У `<img>` нет `width`/`height` — возможен сдвиг макета при загрузке (контейнеры с `aspect-*` его в основном гасят).
- Логотип в шапке/подвале — иконка `auto_awesome` + текст, не настоящий логотип «Едим Дома».
- `© 2026` в подвале — к запуску после Нового года стоит обновить.
