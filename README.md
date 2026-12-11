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
│   ├── js/main.js           мобильное меню + таймер до Нового года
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
  Имена файлов в `assets/` без хешей, поэтому после изменения CSS/JS/картинок у вернувшихся посетителей может
  открыться старая версия до жёсткого обновления. Для прототипа это приемлемо; при переносе в Next.js вопрос уйдёт сам.
- Проект на Vercel: `edimdoma-ny-2027`.

## Изображения — ⚠️ пока внешние ссылки

Stitch отдаёт картинки по ссылкам `lh3.googleusercontent.com/aida/...`. **Они доступны только после входа в
Google-аккаунт владельца проекта Stitch** (без авторизации — редирект на accounts.google.com), поэтому
скачать их автоматически не удалось, и у посетителей без этого входа картинки будут битыми.

Как исправить:
1. Скачайте картинки из Stitch (или откройте ссылки ниже в браузере, где вы вошли в Google, и сохраните).
2. Положите их в `assets/img/` с именами из таблицы (расширение может быть `.jpg`, `.png` или `.webp`).
3. `npm run images && npm run build`, затем закоммитьте и задеплойте.

| # | Файл | alt | Исходная ссылка Stitch |
|---|---|---|---|
| 1 | `hero.jpg` | Праздничный новогодний стол со свечами, еловыми ветвями и золотыми украшениями | https://lh3.googleusercontent.com/aida/ALJJyrD0tWf5ZQvYpChGU-sZRh-6rK_cxaGWG8S3HgjeIdmimA4-a19ueu5yrbm1NtrP8qwKyJkghImpEpZhdrsZB3Cv8N8us6S82FgueVGRxA5kZdaiYHhXySEFV42WwKE7xgIsvuNvCpFiMI62GJRTk61e-t_7unG9etR_Y5TvtyW01dnQVszboTbNOoutHQzrQLlirgUfCeYhjs1kxBMU1aiScGd0HgylgVLRnrFO2PPxtCNiIp8zj_y8iQKvNas |
| 2 | `collection-salaty.jpg` | Праздничные новогодние салаты | https://lh3.googleusercontent.com/aida/ALJJyrDTgkmfR_mCPW5go4_exQxM2rRYX1NZhHUytpEMelnk4jgGg58j2dIyB2tdsWljlBuqp4FoCiOQ7hmlAgvTWBGyRRFcUi5xOs-JFfuXsgBR6P3upyJcalem1AHfSviFAj8LZLzzu5hs6SssHUb-AXACz7BXAtfA5MKeGT1ZZ1uDlx1MNunPM9P6PQfk7Binb_ZzrwbG_iEgD4BSn62nsIxJagO5-DjPsWn-4G_1yBu2-tzoH5E |
| 3 | `collection-zakuski.jpg` | Новогодние закуски и канапе | https://lh3.googleusercontent.com/aida/ALJJyrDEeJEV2LgS83ht4OKxm8ollG1aDC8c3k_kJ9A8Wh2fqJciiUL9Jg4TWIQC5T0bLSjO0CHG9SoRESkJni3wbueaphjHb4ySCyvlt0bj0J0Z2o7G8_aFmmQlaSwFnuSvy1pyZR8iSeLJbCezn3cRzT1cBd_6oVcxCi3UDwKoX2Sy0ZXa53szyiNUH6tN4C88Mkg0tgeJsy3_DUlw1UO8svvWPywzux8C8DoLQ2Gy3jDO1qnWYhPyE14Rvw |
| 4 | `collection-goryachee.jpg` | Горячие блюда на Новый год | https://lh3.googleusercontent.com/aida/ALJJyrDYu-Sptb-jBdw9we-6RAm9hBdYJcZAh1_XdgBo_uwyUeQ1hvmNNuIGjtEUufjQH8tD709pvDz7_dAD1msKrhvoXldwbJD--9MwZJxbt13yrA085K0gHzLyuTDGRA3hbVCJK615JSGVumd2xVcoLZu4FC9ew_2u4NK0P_dNsKyGBryTZWJ8YYKgjZ3QmPEaLCcgcxFV918KOxEoPNdSs5c_fY3d8yhmrUTprSycdJYx10c8 |
| 5 | `collection-garniry.jpg` | Праздничные гарниры | https://lh3.googleusercontent.com/aida/ALJJyrDdJG7ar9iWSuJkbq-rhQvaHOIasfXMuCHHMbLvEQoQlmRH-ZRw78dCAON3Trsf5UlrEaco6EVfKFNWd-khHSBJv7D3lvV5rocEs6l3qS0JSe9hwvky3UDiVYMt64c4Vtn3cQ5BKDtNkUFBvfccld6VnGWNn05QIJLt2TLHicZyu9CX4aHYNY6Xu3bG_iBzxL_NPvY-WzL-3bS-5TQab8zn2AQAGUHxpAWh955tu3xxunfF |
| 6 | `collection-deserty.jpg` | Новогодние десерты и торты | https://lh3.googleusercontent.com/aida/ALJJyrBvgUk8NZj6vpdo1mweP0irmWkKTXcSj3aLqs-mixov0pbClpkb42Ev2L6flIdYkuRroZ6NSjTZ0VuuysRqEx_jxsliARWunqQxcNG0lWQcBRJzCO_Akih4MwdhCnA-11GLmtc06oZqvCvgVC6rbH45w2tFzEkkyqZ5_kHlOa2OzLPMTNcLzY3yaQfHZEJdB3sTx5RBSCDNY3py620rKlmDS5LOkVGnUqrYHC1aHJ3-DUzC_kxIkw |
| 7 | `collection-vypechka.jpg` | Домашняя новогодняя выпечка | https://lh3.googleusercontent.com/aida/ALJJyrCrsEz9JRAVPFaxbO3YEApXdQMXoo3NGvvVg_lteUPlqConcxLm5Sstk1NP6jE0ysXkcebnALva17C3cUL6m07Pv0ehiV2ghhdpjJgrYUgiEvRjcE07Xo09Ky044wpDwQ3PUsQ0miGkIx6fTgPNsWY5QUDzWXrHxf-VK58_Zvn6cRTUNKQm0-z_fwr7vMtURMjdq9-Ivzr-eCax7gWXmCBdxRf7onRIX-F5BWc3yxiUvrt0rIw |
| 8 | `collection-napitki.jpg` | Праздничные напитки и глинтвейн | https://lh3.googleusercontent.com/aida/ALJJyrAFH0K4imvF3VpXFSgTiSD19tnj3reBsv124h1-3XrL9zrEQiaFCC5a-RoyqtyFEKthJhFAK3QQnlFtvla_OCg0Urmpk9vyT7d6nU3cxTZ-iXI-VVi_Jsoi_dFUP5F_-x-D3Zq8-9VNLUzumxwXMeU7mPzqzy0_HrxO1gR_6xqQ7H_BNr9rDatvKiFNnTnI1ifDSjUul8NO1ga-8HGC39bjm6rghyAgLyz5OFqqTLqfUsYUiA |
| 9 | `collection-menu-na-kompaniyu.jpg` | Готовое новогоднее меню на большую компанию | https://lh3.googleusercontent.com/aida/ALJJyrCGHWlpbeRI8dtejzSJmcL5r8jhQ6WN60nHlU2uk3hxjj3W6W6pDLR7gZawAcp-06g6-0L1Inrjv1Y31qbAWLkE6Q1NHqrHDjJyrb2V0GiE0wX16SsGq0sd8sYNQouzeg2NGFig67JyhCoafDmSH9rG6YSGv7_Hv-Zvm3Mf--CGfg5A7IqgEpJCSrH0VnZkto8FLRrY7fW_0981Y8eePAGJNXqkcIiC9TbiMFTjRQm0zbQkW88Mdld3bl4U |
| 10 | `recipe-olivie-s-yazykom.jpg` | Оливье с языком | https://lh3.googleusercontent.com/aida/ALJJyrBfUrnzp2h_w2yYOWG58JYodv9T5kGy3e5nq4Mtyp1qn09pmf_SmXRiPNeCFpTfg37l2O99pQ1m93WwMJJrCqXeBHI_aI2LNQEru2HpROp4hRdAvL13BfTvnVZV-GWpp8IwVTdy2a0MfSp1pcvdyyKsn9sIRjVar493GsOq_q3xfo4-_XGHZWVcIExiOKxYjwhobHWqHWszPba3ocpr9x0U_OZcPz4gkMwP6F7urBqpX5PHoEOtF5U5xg |
| 11 | `recipe-seledka-pod-shuboy.jpg` | Селёдка под шубой | https://lh3.googleusercontent.com/aida/ALJJyrC7kCRrtku8mUc7OygNIkeQCiTF1GJwsoZGSVz3_YOyLkCSDsF3Tssp9I3B0Ud1yXLkS3lpoZKrak1BhqZXAO4DZMJ0uUo7tfA3gHP7jCo8pAjLD27NwrgLux-mDfjWekejKr6zEz4QEIEmhz5AgS4mtWoX07aeFWWwGgMWpF51Fczj3kXJu1N1VBXCeX5_fQ04ORtXkKVZJ-EZsZKRVkB5eRzNyWQjlfAE5XEWUDARM13UjNiEWQ |
| 12 | `recipe-utka-s-yablokami.jpg` | Утка с яблоками | https://lh3.googleusercontent.com/aida/ALJJyrAmTdyIHfeC1BcRFyHMZEIfL8NAbTsjADx8BJXP20zu49ADumtL1KEvyTmJTXhpMIOsO4ZzD21fTiMJIeInXTcjsPc2J0NKfd-Qj87jVL7cCZ3fguDG1UvxXP9xcXP0ekU2D_cX1IYuIUE-KRXB1SP8P_vld92XR_lPHpuR3y8YFTJtK_Vzk0JKcLSgtyYBi-oiW-apxffOSz3CApZfd-KLePM1yRihhoDS-NnkubyObT1lvw |
| 13 | `recipe-holodets.jpg` | Холодец | https://lh3.googleusercontent.com/aida/ALJJyrAsd3vQJ7k1tUUirW4ApL-haXE9aoZTkGh1LyNIrZTi6X--wOzsW6Juftv_EIJuJG--gdRv9RqltWXoBhg_8Nw7mdNWWN5AgW8av8JBtK-nivKb6UT6PPNNk2TKviJKuWunvrnCscJYx5fssG2veph4CRQSPhJPCgPjxAJVG4EBVZAEmuXY5tHUYrn_ptg0trVJjI2_sP1pqUyty-F9IMHzfcm6J9n82aNsGsDDbc5NZ8nFijr6xlXhx750 |
| 14 | `recipe-medovik.jpg` | Медовик | https://lh3.googleusercontent.com/aida/ALJJyrBOk0AhfGbbaJpYlVnpJF9MejKqpqhZL89sYSslpgXmOSGUwXgk103rJVUt6xr1UOHo_6Ah322fV60UG72z7OqU-q8BZ0AleB22ldgkjZXuR8GaRtW7FVu-iWX8sSEjKlYjGlL84Hx3l0ZyE3_504CwWch4biOEI5q2ORP67cSAUVm6sIfEOiSdqvZXwafyK14hCiUaWkXU0YG8H3pqFp_kTV2fNPboWnVg4jQ8AfWZ4X4iQm9fl48G |
| 15 | `recipe-salat-mimoza.jpg` | Салат Мимоза | https://lh3.googleusercontent.com/aida/ALJJyrDZ8Pdg88eAviPL10dT5eZt5Fz-W5Ki7eBNcNXUq_j6Olo1QWFtHGHGGfodOyWgS9-UfCNllOr3QQnEbUS6GpxWp5tjCpKkqfbPGFH0p2iXQAjzGWgIi5fSH9izfuREGMAvEHbHbooSvYQ5v-6rNp_qDwPOC_LfUIeXNaiwnfyCB5VAJsO1vePgl-XVysKRoKopgtjVMD5Uyn2Addysokuo7jXLG3ESKjQRq_3pvFWSbUXcIhyL3NZO |
| 16 | `recipe-buzhenina.jpg` | Буженина в духовке | https://lh3.googleusercontent.com/aida/ALJJyrDdt2MFVPESyo7jqQKq4ty1ZV1X0EShnqsZqmeAz3zVhI-61lCBhsgComT4UjH7O5MM72-VG8etPpszwO2cAzdAXleWngp-kKPNTX0WggbwpJ0OGKJdCA_aMMtYUNdm9VBL7gLC7R18uCVZPbmv8pfDf_4uqGUU8KCVSYqBhF-1HRS_cyGC4Z8KYsOFor1JhqdIybjOE0P3VMSAvkHVzjTCMiGvdg_X269vbq_Ue3vzESLiIeHwmx9f3fvQ |
| 17 | `recipe-tartaletki-s-ikroy.jpg` | Тарталетки с икрой | https://lh3.googleusercontent.com/aida/ALJJyrAZUXzHb6oesw2KnTjaBwcLPeaza_df2qcXjaFi6_B9CrmlBO_qMtbrWgVegix4ZqERiuKaqLWmaRyBkYjsWFK4KHhz3DCOKrZmK2y0vlhnNhfpkOUN_3jY2B7qmYc60oxALB2UtkMbjUnEUGw0fhc28OEFCZYb1dgbFbe7YocgLYBnU_atbDClo9eHeetfqoJbT-ondQeyy8dLg_3g7MupPhtLFL28uhRu8DWTfTN1k4qg_km6kWgdz74 |
| 18 | `video-utka-s-yablokami.jpg` | Секреты идеальной утки с яблоками и хрустящей корочкой | https://lh3.googleusercontent.com/aida/ALJJyrCkepk6ksyObNhhn0iq8gP9MQQAPs8n1JMwC6QnIO18T6cBdblNsFyw3EVBY0_JFN8U0-cJmBO52oPy01Iwk1EUJbDc7B9MLJlGpRWQJ1mUzuNVRh0jUzgTB998YK3IvcNTKst_iURqwmFVx2Kbl7Wa7vMnj7AlF3JAiVVMEVxVQUD74yELTgG2fRmqbX-cDikVEdCeMuHBst96efhOhfQlXLt-JXEqFwPQLiKQE5tSLGvfsFUPRgmVOA |
| 19 | `video-imbirnoe-pechenye.jpg` | Роспись имбирного печенья | https://lh3.googleusercontent.com/aida/ALJJyrDYZpi2vRz9BQY8GugcDoTeTGPhWWJg3KxzltsqNev1I3mnU4gAFkfx0aZs6uNu8EDKzLp5J8drVMKO_tRGHfqZoyPiAm1PazghHogQz-R1HdS15wy5fQtOBzYwBqAJ_CLeUTKvfPOkb6XyD2P1TFGswSy-23l_PNTf4nfKz8_NgA5yMX1Yi5wH_ixbpQaJEcUwUQVUpKbZLjxMUJQMEoWNBxGeEyqaeB7-d7YvNeLJlBnzNDeSFRs |
| 20 | `video-kokteyli-s-igristym.jpg` | Новогодние коктейли и игристое | https://lh3.googleusercontent.com/aida/ALJJyrAgoOFx4Lgz9yFA8YWm9ggBNbSfWYK42Y5ONomnMVS9B3nqDImgemRbjW71O9wCYUEbadhFrjJhDJzlP0zjzAaoEarCssBzSUEEpHtsKDv9Pd3hpM9-t2qKGFxCrjR4ilZ5lJiz6eqLN-DD09O2NT93J0U_cDggUKnx_g_FDCwNHFP1Wt8lF1n-kkgNNWevI2AcBW2Q1BXNN02AuSsE0SvvDqGAfQ1pJW-AjMb_pPKuzwz8Fvn1D9Ud |
| 21 | `video-medovik.jpg` | Домашний медовик без раскатки | https://lh3.googleusercontent.com/aida/ALJJyrDqsVticKhty2bonTXa9HOLBKlPb7SQsvmPxYLhMSq3V61r-kPX1--SejFjiHvkXVH0quemyh6aAR0EW8PbLUsA6229lWiy-LtBopNPy-wL56Z9aep-PYGAr8fUmjArFDttS2GYZAYXTWnXj4IRIp6L0nB6K2a1p1GGyXWm_9TFzd-ojtDLQ3zSqpkbFSW6WIVRYXW7OMC8OeyZp17E-gJ1xXdrv1j5nti1V7gZMxzV0Rt2LXaDK9c |
| 22 | `video-domashniy-sous.jpg` | Домашний майонез для оливье | https://lh3.googleusercontent.com/aida/ALJJyrCXdN6z3rUQyWf1YDY-kvqhSIX9ztJ2qn77lYOx77d3cZrh7VlkQzxVO90PiBCWLo1l0aJJ78TEpOVkVWToHCLiiCLjvNPphKa1tQ9_TvM_SbmnFn39h5h4JQEsBupX2fsPvYeQS742YBc-j-kD9y_AyI48lgl0p7CCfUglRgsMSIZZB91smBIeQ3fscCMk8zSmXbczoIqclRaUPuB7XsmBMjY6uRYOhPC9yu3gUhVawr2csPpqo1Y7 |
| 23 | `article-servirovka-stola.jpg` | Сервировка новогоднего стола при свечах | https://lh3.googleusercontent.com/aida/ALJJyrBZKw6rrNn7_r7iftHJD6Qm7O-tvbYKHdTa5osr0hcYhttv2R3uGMUCeVP3zVmRtKKhcyG_H7DrjXZzSqI_KQTgklR-qbC8XLJC9a3gU_ft6RNcFyYtjDadINgLyN8gyMIIoL-BnzRuAt0-7L18Ka6Z7dj2-tQ-aIr4Svf2AuAf8C6GKnJ7PERWdVMDu0JmZf0IDU92dZxK_o_BUhgDhbIX33tBn-BQ4MUBsODIKay5EAdOVQNzHt9ooXfj |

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

### Подборки / теги (блок «Подборки к празднику»)

| Строка в index.html | Сейчас | Элемент |
|---|---|---|
| 115 | `#recipes` | Салаты |
| 128 | `#recipes` | Закуски |
| 141 | `#recipes` | Горячее |
| 154 | `#recipes` | Гарниры |
| 167 | `#recipes` | Десерты |
| 180 | `#recipes` | Выпечка |
| 193 | `#recipes` | Напитки |
| 206 | `#recipes` | Меню на компанию |

### Видео (блок «Новогоднее видео»)

| Строка в index.html | Сейчас | Элемент |
|---|---|---|
| 529 | `#video` | Секреты идеальной утки с яблоками и хрустящей корочкой |
| 549 | `#video` | Роспись имбирного печенья глазурью |
| 563 | `#video` | Три праздничных коктейля с игристым |
| 577 | `#video` | Домашний медовик: тонкие коржи за 20 минут |
| 591 | `#video` | Идеальный домашний соус для зимних салатов |

### Статьи и новости

| Строка в index.html | Сейчас | Элемент |
|---|---|---|
| 645 | `#articles` | Читать статью → |
| 655 | `#articles` | Открыт большой новогодний конкурс рецептов «Едим Дома» |
| 666 | `#articles` | Что приготовить заранее: чек-лист заготовок за два дня до праздника |
| 677 | `#articles` | Как выбрать красную икру к новогоднему столу: советы эксперта |
| 688 | `#articles` | Специальный зимний выпуск кулинарной школы онлайн |
| 699 | `#articles` | Пять согревающих безалкогольных напитков для зимних вечеров |

### Соцсети (подвал)

| Строка в index.html | Сейчас | Элемент |
|---|---|---|
| 737 | `#top` | ВКонтакте |
| 740 | `#top` | Telegram |
| 743 | `#top` | YouTube |

### Элементы, которые вообще не являются ссылками, но должны ими стать

| Где | Элемент | Что нужно |
|---|---|---|
| Блок «Лучшие новогодние рецепты» | 8 карточек рецептов: Оливье с языком, Селёдка под шубой, Утка с яблоками, Холодец, Медовик, Салат Мимоза, Буженина в духовке, Тарталетки с икрой | Карточки — это `<article>` без ссылки; обернуть в `<a>` на страницы рецептов |
| Блок «Лучшие новогодние рецепты» | Кнопка «Все новогодние рецепты» (`<button>`) | Заменить на `<a>` на новогодний тег/подборку |
| Шапка | Кнопка «Поиск рецептов» | Повесить переход на поиск edimdoma.ru |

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

- Карточки рецептов не кликабельны, «Все новогодние рецепты» и «Поиск» — кнопки без действия (см. выше).
- Ссылки соцсетей и «О проекте» ведут на `#top`.
- Иконки Material Symbols грузятся всем шрифтом (variable, ~300 КБ+) ради ~10 иконок, с `display=block`:
  до загрузки шрифта иконки невидимы. При переносе в Next.js лучше заменить на SVG.
- У `<img>` нет `width`/`height` — возможен сдвиг макета при загрузке (контейнеры с `aspect-*` его в основном гасят).
- Логотип в шапке/подвале — иконка `auto_awesome` + текст, не настоящий логотип «Едим Дома».
- `© 2026` в подвале — к запуску после Нового года стоит обновить.
