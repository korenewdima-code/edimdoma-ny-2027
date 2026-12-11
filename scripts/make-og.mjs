// Собирает OG-картинку assets/og/og-novyj-god-2027.jpg (1200×630, JPG ≤ 300 КБ)
// в стилистике hero: фото стола под тёмно-зелёной вуалью, логотип «Едим Дома», заголовок.
// Всё важное — в центральной зоне ~860×420: VK и Telegram обрезают края превью.
//
// Нужен установленный Google Chrome (скриншот HTML в headless-режиме) и сеть (Google Fonts).
// Запуск: npm run og   (на Vercel не выполняется — готовый файл лежит в репозитории)
import { execFileSync } from 'node:child_process';
import { writeFileSync, readFileSync, mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const content = JSON.parse(readFileSync(join(ROOT, 'data/content.json'), 'utf8'));
const OUT = join(ROOT, content.page.ogImage);
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const hero = pathToFileURL(join(ROOT, content.page.heroImage)).href;
const html = `<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700&family=Raleway:wght@500;600&display=block" rel="stylesheet">
<link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,400,1,0&icon_names=auto_awesome,star&display=block" rel="stylesheet">
<style>
  *{margin:0;padding:0;box-sizing:border-box}
  html,body{width:1200px;height:630px;overflow:hidden}
  body{position:relative;background:#183625;font-family:Raleway,sans-serif;color:#F7F1E3}
  .bg{position:absolute;inset:0;background:url('${hero}') center/cover}
  .veil{position:absolute;inset:0;background:radial-gradient(ellipse at center, rgba(24,54,37,.72) 0%, rgba(24,54,37,.86) 60%, rgba(24,54,37,.95) 100%)}
  .frame{position:absolute;inset:28px;border:2px solid #C9A24B;border-radius:12px}
  .frame:after{content:"";position:absolute;inset:8px;border:1px solid rgba(201,162,75,.5);border-radius:8px}
  .c{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;text-align:center}
  .logo{display:flex;align-items:center;gap:14px}
  .logo .ring{width:52px;height:52px;border:2px solid #C9A24B;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#C9A24B}
  .ms{font-family:'Material Symbols Outlined';font-size:30px;line-height:1}
  .logo b{font-family:'Playfair Display',serif;font-weight:600;font-size:36px;color:#F7F1E3}
  h1{font-family:'Playfair Display',serif;font-weight:700;font-size:92px;line-height:1.02;letter-spacing:-1px;color:#F7F1E3;text-shadow:0 2px 18px rgba(0,0,0,.35)}
  .orn{display:flex;align-items:center;gap:16px;width:300px;color:#C9A24B}
  .orn i{flex:1;height:2px;background:#C9A24B}
  .orn .ms{font-size:26px}
  p{font-weight:600;font-size:30px;color:#FFEFD4}
</style></head><body>
<div class="bg"></div><div class="veil"></div><div class="frame"></div>
<div class="c">
  <div class="logo"><span class="ring"><span class="ms">auto_awesome</span></span><b>Едим Дома</b></div>
  <h1>Новогодний стол 2027</h1>
  <div class="orn"><i></i><span class="ms">star</span><i></i></div>
  <p>Лучшие рецепты на Новый год</p>
</div>
</body></html>`;

const dir = mkdtempSync(join(tmpdir(), 'og-'));
const page = join(dir, 'og.html');
const png = join(dir, 'og.png');
writeFileSync(page, html);
execFileSync(CHROME, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
  '--allow-file-access-from-files', '--virtual-time-budget=8000',
  `--window-size=1200,630`, `--screenshot=${png}`, pathToFileURL(page).href,
], { stdio: 'ignore' });

mkdirSync(join(OUT, '..'), { recursive: true });
let q = 86, buf;
do {
  buf = await sharp(png).resize(1200, 630, { fit: 'cover' }).jpeg({ quality: q, mozjpeg: true, progressive: true }).toBuffer();
  q -= 4;
} while (buf.length > 280 * 1024 && q > 50);
writeFileSync(OUT, buf);
console.log(`${content.page.ogImage}: 1200×630, ${(buf.length / 1024).toFixed(0)} КБ (quality ${q + 4})`);
