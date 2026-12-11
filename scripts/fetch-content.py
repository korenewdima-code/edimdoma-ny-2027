#!/usr/bin/env python3
"""Обновляет data/content.json реальными данными с edimdoma.ru.

- recipes[]: порядок и состав — из data/recipe-urls.txt. Для каждого рецепта берёт JSON-LD
  schema.org/Recipe со страницы (название, описание, время, выход, рейтинг, автор, дата,
  категория, кухня) и при необходимости скачивает фото в assets/img/recipes/<id>.jpg.
  Рецепты без фото на сайте пропускаются (их нельзя показать в карточке).
- articles[]: для каждой статьи из content.json берёт JSON-LD Article
  (headline, даты, автор, описание). Картинки статей не трогает.

Если страница не ответила, прежние данные элемента сохраняются.
Запуск: npm run content   (или python3 scripts/fetch-content.py)
"""
import json, re, sys, time, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONTENT = ROOT / "data" / "content.json"
URLS = ROOT / "data" / "recipe-urls.txt"
IMG_DIR = ROOT / "assets" / "img" / "recipes"
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36"


def get(url, retries=4):
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=40) as r:
                return r.read()
        except Exception:
            if attempt == retries - 1:
                raise
            time.sleep(3 * (attempt + 1))


def ld_of(html, type_):
    for block in re.findall(r'application/ld\+json">(.*?)</script>', html, re.S):
        try:
            data = json.loads(block)
        except ValueError:
            continue
        for d in data if isinstance(data, list) else [data]:
            if isinstance(d, dict) and d.get("@type") == type_:
                return d
    return {}


def first(v):
    if isinstance(v, list):
        v = v[0] if v else None
    if isinstance(v, dict):
        v = v.get("url") or v.get("name")
    return v


def as_str(v):
    if isinstance(v, list):
        v = ", ".join(str(x) for x in v if x)
    return str(v).strip() if v not in (None, "") else None


def recipe_from(url, old):
    rid = int(re.search(r"/retsepty/(\d+)", url).group(1))
    ld = ld_of(get(url).decode("utf-8", "replace"), "Recipe")
    if not ld:
        raise ValueError("нет JSON-LD Recipe")
    img_src = first(ld.get("image"))
    img_path = IMG_DIR / f"{rid}.jpg"
    if img_src and not img_path.exists():
        img_path.write_bytes(get(img_src))
    rating = ld.get("aggregateRating") or {}
    author = ld.get("author") or {}
    rec = {
        "id": rid,
        "name": (ld.get("name") or old.get("name") or "").strip(),
        "url": url,
        "image": f"/assets/img/recipes/{rid}.jpg" if img_src else None,
        "description": as_str(ld.get("description")),
        "totalTime": ld.get("totalTime") or None,
        "recipeYield": as_str(ld.get("recipeYield")),
        "ratingValue": rating.get("ratingValue"),
        "ratingCount": rating.get("ratingCount"),
        "author": author.get("name") if isinstance(author, dict) else as_str(author),
        "datePublished": ld.get("datePublished"),
        "recipeCategory": as_str(ld.get("recipeCategory")),
        "recipeCuisine": as_str(ld.get("recipeCuisine")),
    }
    return rec


def article_from(a):
    ld = ld_of(get(a["url"]).decode("utf-8", "replace"), "Article")
    if not ld:
        raise ValueError("нет JSON-LD Article")
    author = ld.get("author") or {}
    a = dict(a)
    a.update({
        "headline": ld.get("headline") or a["headline"],
        "description": as_str(ld.get("description")) or a.get("description"),
        "datePublished": ld.get("datePublished"),
        "dateModified": ld.get("dateModified"),
        "author": author.get("name") if isinstance(author, dict) else as_str(author),
    })
    a["_todo"] = [f for f in a.get("_todo", []) if f not in ("datePublished", "dateModified", "author")]
    if not a["_todo"]:
        a.pop("_todo")
    return a


def main():
    IMG_DIR.mkdir(parents=True, exist_ok=True)
    content = json.loads(CONTENT.read_text(encoding="utf-8"))
    old = {r["id"]: r for r in content.get("recipes", [])}
    urls = [u.strip() for u in URLS.read_text(encoding="utf-8").splitlines() if u.strip().startswith("http")]
    recipes, failed, skipped = [], [], []
    for i, url in enumerate(urls, 1):
        rid = int(re.search(r"/retsepty/(\d+)", url).group(1))
        try:
            r = recipe_from(url, old.get(rid, {}))
        except Exception as e:
            failed.append(f"{url} — {e}")
            if rid in old:
                recipes.append(old[rid])
            continue
        if not r["image"]:
            skipped.append(url)
            continue
        recipes.append(r)
        print(f"[{i}/{len(urls)}] {r['name']}", file=sys.stderr)
    content["recipes"] = recipes

    arts = []
    for a in content.get("articles", []):
        try:
            arts.append(article_from(a))
        except Exception as e:
            failed.append(f"{a['url']} — {e}")
            arts.append(a)
    content["articles"] = arts

    CONTENT.write_text(json.dumps(content, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"рецептов: {len(recipes)}, без фото пропущено: {len(skipped)}, ошибок: {len(failed)}")
    for f in skipped:
        print("  без фото:", f)
    for f in failed:
        print("  ошибка:", f)


if __name__ == "__main__":
    main()
