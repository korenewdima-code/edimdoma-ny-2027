#!/usr/bin/env python3
"""Готовит самостоятельно раздаваемые шрифты лендинга (разовая операция, результат в git).

Из вариативных TTF Google Fonts (github.com/google/fonts, лицензия OFL) делает по одному
woff2 на семейство: только кириллица + латиница, только используемый диапазон веса:
  Playfair Display 600–700  (заголовки)
  Raleway          400–600  (текст, подписи)
  Red Hat Mono     500–600  (длительности видео)
и пишет src/fonts.css: @font-face с font-display: swap + метрические фолбэки
(size-adjust / ascent-override / descent-override / line-gap-override по системным шрифтам),
чтобы подмена шрифта не сдвигала вёрстку.

Запуск:
  python3 -m venv .venv && .venv/bin/pip install fonttools brotli
  .venv/bin/python scripts/make-fonts.py <папка с PlayfairDisplay[wght].ttf, Raleway[wght].ttf, RedHatMono[wght].ttf>
"""
import io
import sys
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools import subset

ROOT = Path(__file__).resolve().parent.parent
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "fonts-src"
OUT = ROOT / "assets" / "fonts"
CSS = ROOT / "src" / "fonts.css"

# Каждое семейство режется на два файла по unicode-range. Браузер качает файл, только если на странице
# есть символы из его диапазона: текст лендинга русский, латинские буквы есть лишь в футере («edimdoma.ru»),
# поэтому на первом экране грузится только основной файл — меньше конкуренции с hero (LCP).
SUBSETS = [
    # основной: кириллица + цифры + знаки препинания + типографика (« » — … № ₽ → •)
    ("", "U+0000-0040,U+005B-0060,U+007B-00BF,U+00D7,U+00F7,U+0400-045F,U+0490-0491,U+04B0-04B1,"
         "U+2000-206F,U+20AC,U+20BD,U+2116,U+2122,U+2190-2193,U+2212,U+2215,U+FEFF,U+FFFD"),
    # латинские буквы
    ("-latin", "U+0041-005A,U+0061-007A,U+00C0-00D6,U+00D8-00F6,U+00F8-00FF,U+0131,U+0152-0153,"
               "U+02BB-02BC,U+02C6,U+02DA,U+02DC"),
]

FAMILIES = [
    # file, css family, weight range, fallback css family, system fallback files (macOS) + local() names
    ("PlayfairDisplay[wght].ttf", "Playfair Display", (600, 700), "Playfair Fallback",
     "/System/Library/Fonts/Supplemental/Georgia.ttf", ["Georgia", "Times New Roman", "Noto Serif"]),
    ("Raleway[wght].ttf", "Raleway", (400, 600), "Raleway Fallback",
     "/System/Library/Fonts/Supplemental/Arial.ttf", ["Arial", "Helvetica", "Roboto"]),
    ("RedHatMono[wght].ttf", "Red Hat Mono", (500, 600), "Red Hat Mono Fallback",
     "/System/Library/Fonts/Supplemental/Courier New.ttf", ["Courier New", "Courier", "Roboto Mono"]),
]

SAMPLE = ("Новогодний стол рецепты салаты закуски горячее десерты видео статьи "
          "праздник подборки the quick brown fox 0123456789")


def avg_width(font, text):
    cmap = font.getBestCmap()
    hmtx = font["hmtx"]
    ws = [hmtx[cmap[ord(c)]][0] for c in text if ord(c) in cmap]
    return sum(ws) / len(ws) / font["head"].unitsPerEm


def vmetrics(font):
    upm = font["head"].unitsPerEm
    os2 = font["OS/2"]
    if os2.fsSelection & (1 << 7):  # USE_TYPO_METRICS
        a, d, g = os2.sTypoAscender, -os2.sTypoDescender, os2.sTypoLineGap
    else:
        a, d, g = font["hhea"].ascent, -font["hhea"].descent, font["hhea"].lineGap
    return a / upm, d / upm, g / upm


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    css = ["/* Сгенерировано scripts/make-fonts.py — не править руками */"]
    for fname, family, (wmin, wmax), fb_family, fb_file, fb_local in FAMILIES:
        font = TTFont(SRC / fname)
        font = instancer.instantiateVariableFont(font, {"wght": (wmin, wmax)} if wmin != wmax else {"wght": wmin})
        buf = io.BytesIO(); font.save(buf)  # перечитываем после instancer для каждого subset
        slug = family.lower().replace(" ", "-")
        outs = []
        for suffix, unicodes in SUBSETS:
            buf.seek(0); f = TTFont(io.BytesIO(buf.getvalue()))
            opts = subset.Options()
            opts.flavor = "woff2"
            opts.layout_features = ["kern", "liga", "calt", "locl", "tnum", "lnum", "pnum"]
            opts.name_IDs = ["*"]
            opts.notdef_outline = True
            opts.hinting = False  # хинтинг на экранах с HiDPI не нужен, экономит ~20%
            sub = subset.Subsetter(opts)
            sub.populate(unicodes=subset.parse_unicodes(unicodes))
            sub.subset(f)
            out = OUT / f"{slug}{suffix}.woff2"
            f.flavor = "woff2"
            f.save(out)
            outs.append((out, unicodes))

        # метрики для фолбэка считаем по «типичному» весу семейства
        ref = TTFont(SRC / fname)
        ref = instancer.instantiateVariableFont(ref, {"wght": wmin})
        fb = TTFont(fb_file)
        size_adjust = avg_width(ref, SAMPLE) / avg_width(fb, SAMPLE)
        a, d, g = vmetrics(ref)
        for out, unicodes in outs:
            css.append(
                f"@font-face{{font-family:'{family}';font-style:normal;font-weight:{wmin} {wmax};font-display:swap;"
                f"src:url('/assets/fonts/{out.name}') format('woff2');unicode-range:{unicodes}}}"
            )
        css.append(
            f"@font-face{{font-family:'{fb_family}';src:{','.join(f'local({n!r})' for n in fb_local)};"
            f"size-adjust:{size_adjust * 100:.2f}%;ascent-override:{a / size_adjust * 100:.2f}%;"
            f"descent-override:{d / size_adjust * 100:.2f}%;line-gap-override:{g / size_adjust * 100:.2f}%}}"
        )
        for out, _ in outs:
            print(f"{out.relative_to(ROOT)}: {out.stat().st_size / 1024:.1f} КБ")
        print(f"  {family}: size-adjust {size_adjust * 100:.1f}%")
    CSS.write_text("\n".join(css) + "\n", encoding="utf-8")
    print(f"{CSS.relative_to(ROOT)} записан")


if __name__ == "__main__":
    main()
