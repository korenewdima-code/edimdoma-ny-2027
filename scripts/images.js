// Картинки лендинга: AVIF + WebP + JPG-фолбэк через sharp, <picture> с srcset/sizes.
//
// - Ширины задаются под фактический размер в вёрстке (×2 для плотных экранов), но не больше исходника.
// - Имена с хешем содержимого и параметров: name.<hash>.<w>.avif — кеш на год безопасен.
// - Заглушка до загрузки — background-color по доминантному цвету картинки (0 байт сети).
// - Готовые файлы кешируются в .cache/img (повторная сборка не перекодирует).
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, basename, extname, join } from 'node:path';
import sharp from 'sharp';

const Q = { avif: 50, webp: 75, jpg: 78 };

export function createImages({ root, out, publicPrefix, cacheDir }) {
  const memo = new Map();
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

  async function emit(rel, make) {
    const cached = join(cacheDir, rel);
    if (!existsSync(cached)) {
      mkdirSync(dirname(cached), { recursive: true });
      writeFileSync(cached, await make());
    }
    mkdirSync(dirname(join(out, rel)), { recursive: true });
    copyFileSync(cached, join(out, rel));
    return publicPrefix + rel;
  }

  // crop: { aspect: ширина/высота } — центральный кроп (для мобильного hero)
  async function variants(src, widths, { crop = null, quality = {} } = {}) {
    const key = JSON.stringify([src, widths, crop, quality]);
    if (memo.has(key)) return memo.get(key);
    const buf = readFileSync(join(root, src));
    let base = sharp(buf);
    const meta = await base.metadata();
    let w0 = meta.width, h0 = meta.height;
    if (crop) {
      const cw = Math.min(w0, Math.round(h0 * crop.aspect));
      const ch = Math.round(cw / crop.aspect);
      const region = { left: Math.round((w0 - cw) / 2), top: Math.round((h0 - ch) / 2), width: cw, height: ch };
      base = sharp(await sharp(buf).extract(region).toBuffer());
      w0 = cw; h0 = ch;
    }
    const srcBuf = await base.toBuffer();
    const q = { ...Q, ...quality };
    const h = createHash('sha256').update(buf).update(key).digest('hex').slice(0, 8);
    const ws = [...new Set(widths.map((w) => Math.min(w, w0)))].sort((a, b) => a - b);
    const dir = dirname(src);
    const name = basename(src, extname(src)) + (crop ? '-m' : '');
    const res = { width: w0, height: h0, avif: [], webp: [], jpg: null };
    for (const w of ws) {
      const r = () => sharp(srcBuf).resize({ width: w });
      res.avif.push({ w, url: await emit(`${dir}/${name}.${h}.${w}.avif`, () => r().avif({ quality: q.avif, effort: 4 }).toBuffer()) });
      res.webp.push({ w, url: await emit(`${dir}/${name}.${h}.${w}.webp`, () => r().webp({ quality: q.webp, effort: 5 }).toBuffer()) });
    }
    const jw = ws[ws.length - 1];
    res.jpg = await emit(`${dir}/${name}.${h}.${jw}.jpg`, () =>
      sharp(srcBuf).resize({ width: jw }).jpeg({ quality: q.jpg, mozjpeg: true, progressive: true }).toBuffer());
    res.jpgWidth = jw;
    res.jpgHeight = Math.round((h0 * jw) / w0);
    const { dominant } = await sharp(srcBuf).stats();
    res.color = '#' + [dominant.r, dominant.g, dominant.b].map((x) => x.toString(16).padStart(2, '0')).join('');
    res.srcset = (fmt) => res[fmt].map((x) => `${x.url} ${x.w}w`).join(', ');
    memo.set(key, res);
    return res;
  }

  // <picture>: AVIF → WebP → JPG. width/height + фон доминантного цвета — против CLS и «дыр».
  async function picture(src, { widths, sizes, alt, cls = '', lazy = true, priority = false, quality }) {
    const v = await variants(src, widths, { quality });
    const loading = lazy ? ' loading="lazy" decoding="async"' : ' decoding="async"';
    // high — hero; low — всё, что не должно отнимать канал у hero и шрифтов на медленном 4G
    const fp = priority === true ? ' fetchpriority="high"' : priority === 'low' ? ' fetchpriority="low"' : '';
    return `<picture class="contents"><source type="image/avif" srcset="${v.srcset('avif')}" sizes="${sizes}">` +
      `<source type="image/webp" srcset="${v.srcset('webp')}" sizes="${sizes}">` +
      `<img src="${v.jpg}" width="${v.jpgWidth}" height="${v.jpgHeight}" alt="${esc(alt)}"${loading}${fp} class="${cls}" style="background-color:${v.color}"></picture>`;
  }

  return { variants, picture };
}
