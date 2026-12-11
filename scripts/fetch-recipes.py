#!/usr/bin/env python3
"""Собирает данные рецептов с edimdoma.ru для блока «Лучшие новогодние рецепты».

Читает data/recipe-urls.txt (по ссылке на строку, порядок сохраняется),
берёт название, фото, время и рейтинг из JSON-LD (schema.org/Recipe) страницы рецепта,
скачивает фото в assets/img/recipes/<id>.jpg и пишет assets/data/recipes.json.
Рецепты без фото ставятся в конец списка.

Запуск: npm run recipes   (или python3 scripts/fetch-recipes.py)
"""
import json, re, sys, time, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
URLS = ROOT / "data" / "recipe-urls.txt"
IMG_DIR = ROOT / "assets" / "img" / "recipes"
OUT = ROOT / "assets" / "data" / "recipes.json"
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36"


def get(url, retries=3):
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read()
        except Exception as e:
            if attempt == retries - 1:
                raise
            time.sleep(2 * (attempt + 1))


def recipe_ld(html):
    for block in re.findall(r'application/ld\+json">(.*?)</script>', html, re.S):
        try:
            data = json.loads(block)
        except ValueError:
            continue
        for d in data if isinstance(data, list) else [data]:
            if isinstance(d, dict) and d.get("@type") == "Recipe":
                return d
    return {}


def image_url(v):
    if isinstance(v, list):
        v = v[0] if v else None
    if isinstance(v, dict):
        v = v.get("url")
    return v


def fmt_time(iso):
    """PT1H40M → «1 ч 40 мин», PT27H → «1 сут 3 ч» (как в макете: «5 ч», «1 ч 15 мин»)."""
    m = re.fullmatch(r"PT(?:(\d+)H)?(?:(\d+)M)?", iso or "")
    if not m or not any(m.groups()):
        return None
    h, mins = int(m.group(1) or 0), int(m.group(2) or 0)
    days, h = divmod(h, 24)
    parts = []
    if days:
        parts.append(f"{days} сут")
    if h:
        parts.append(f"{h} ч")
    if mins and not days:
        parts.append(f"{mins} мин")
    return " ".join(parts) or None


def main():
    IMG_DIR.mkdir(parents=True, exist_ok=True)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    urls = [u.strip() for u in URLS.read_text(encoding="utf-8").splitlines() if u.strip().startswith("http")]
    with_photo, without_photo, failed = [], [], []
    for i, url in enumerate(urls, 1):
        rid = re.search(r"/retsepty/(\d+)", url).group(1)
        try:
            r = recipe_ld(get(url).decode("utf-8", "replace"))
        except Exception as e:
            failed.append(url)
            print(f"[{i}/{len(urls)}] ОШИБКА {url}: {e}", file=sys.stderr)
            continue
        name = re.sub(r"\s+", " ", (r.get("name") or "")).strip()
        img = image_url(r.get("image"))
        local = None
        if img:
            dest = IMG_DIR / f"{rid}.jpg"
            if not dest.exists():
                dest.write_bytes(get(img))
            local = f"/assets/img/recipes/{rid}.jpg"
        rating = (r.get("aggregateRating") or {}).get("ratingValue")
        item = {
            "id": int(rid),
            "name": name,
            "url": url,
            "image": local,
            "time": fmt_time(r.get("totalTime")),
            "rating": f"{float(rating):.1f}" if rating else None,
        }
        (with_photo if local else without_photo).append(item)
        print(f"[{i}/{len(urls)}] {name}", file=sys.stderr)
        time.sleep(0.3)
    items = with_photo + without_photo
    OUT.write_text(json.dumps(items, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"Готово: {len(items)} рецептов, без фото: {len(without_photo)}, ошибок: {len(failed)}")
    for u in failed:
        print("  не загрузился:", u)


if __name__ == "__main__":
    main()
