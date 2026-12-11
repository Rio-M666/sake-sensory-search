"""Fetch official sake bottle images via Rakuten Ichiba or Yahoo! Shopping API with caching."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import re
from threading import Lock
from typing import Any

import requests

RAKUTEN_ENDPOINT = "https://app.rakuten.co.jp/services/api/IchibaItem/Search/20220601"
RAKUTEN_SAKE_GENRE_ID = "100337"  # 楽天市場「日本酒」

YAHOO_ENDPOINT = "https://shopping.yahooapis.jp/ShoppingWebService/V3/itemSearch"
YAHOO_SAKE_GENRE_ID = "1395"  # Yahoo!ショッピング「日本酒」

_CACHE_LOCK = Lock()


def _upgrade_rakuten_image_url(url: str) -> str:
    if not url:
        return ""
    if "_ex=" in url:
        return re.sub(r"_ex=\d+x\d+", "_ex=600x600", url)
    return url


def _load_cache(cache_path: Path) -> dict[str, dict[str, Any] | None]:
    if not cache_path.is_file():
        return {}
    try:
        data = json.loads(cache_path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def _save_cache(cache_path: Path, cache: dict[str, dict[str, Any] | None]) -> None:
    try:
        cache_path.parent.mkdir(parents=True, exist_ok=True)
        cache_path.write_text(json.dumps(cache, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    except OSError:
        pass


def _query_rakuten(
    keyword: str,
    app_id: str,
    affiliate_id: str = "",
    timeout: float = 5.0,
) -> dict[str, Any] | None:
    params: dict[str, Any] = {
        "applicationId": app_id,
        "keyword": keyword,
        "genreId": RAKUTEN_SAKE_GENRE_ID,
        "hits": 5,
        "imageFlag": 1,
        "formatVersion": 2,
    }
    if affiliate_id:
        params["affiliateId"] = affiliate_id

    try:
        resp = requests.get(RAKUTEN_ENDPOINT, params=params, timeout=timeout)
        if resp.status_code != 200:
            return None
        items = resp.json().get("Items") or []
        for item in items:
            urls = item.get("mediumImageUrls") or item.get("smallImageUrls") or []
            raw_url = urls[0] if urls and isinstance(urls[0], str) else ""
            if not raw_url:
                continue
            return {
                "image_url": _upgrade_rakuten_image_url(raw_url),
                "item_url": item.get("affiliateUrl") or item.get("itemUrl") or "",
                "item_name": item.get("itemName") or "",
                "price": item.get("itemPrice"),
                "shop_name": item.get("shopName") or "",
                "source": "rakuten",
            }
    except Exception:
        return None
    return None


def _score_sake_item(title: str, sake_name: str, brewery: str) -> int:
    """Prefer clean single-bottle sake listings over packs/cases/gift sets."""
    score = 0
    if sake_name and sake_name in title:
        score += 10
    if brewery and brewery in title:
        score += 6
    for good in ("720ml", "720", "1800ml", "純米", "吟醸", "大吟醸", "本醸造"):
        if good in title:
            score += 2
    for noisy in ("パック", "ケース", "セット", "飲み比べ", "ふるさと納税", "酒粕", "甘酒", "化粧水", "ケーキ", "チョコ"):
        if noisy in title:
            score -= 8
    return score


def _query_yahoo(
    keyword: str,
    client_id: str,
    sake_name: str = "",
    brewery: str = "",
    timeout: float = 8.0,
) -> dict[str, Any] | None:
    params: dict[str, Any] = {
        "appid": client_id,
        "query": keyword,
        "results": 10,
        "image_size": 600,
    }
    headers = {"User-Agent": "ShizukuSakeSearch/0.1"}
    try:
        resp = requests.get(YAHOO_ENDPOINT, params=params, headers=headers, timeout=timeout)
        if resp.status_code != 200:
            return None
        hits = resp.json().get("hits") or []
        candidates: list[tuple[int, dict[str, Any]]] = []
        for hit in hits:
            ex_img = hit.get("exImage") or {}
            img = hit.get("image") or {}
            image_url = ex_img.get("url") or img.get("medium") or img.get("small") or ""
            if not image_url:
                continue
            title = hit.get("name") or ""
            seller = hit.get("seller") or {}
            candidates.append(
                (
                    _score_sake_item(title, sake_name, brewery),
                    {
                        "image_url": image_url,
                        "item_url": hit.get("url") or "",
                        "item_name": title,
                        "price": hit.get("price"),
                        "shop_name": seller.get("name") or "",
                        "source": "yahoo",
                    },
                )
            )
        if candidates:
            candidates.sort(key=lambda pair: pair[0], reverse=True)
            return candidates[0][1]
    except Exception:
        return None
    return None


def fetch_sake_image(
    sake: dict[str, Any],
    cache_path: Path,
    rakuten_app_id: str = "",
    rakuten_affiliate_id: str = "",
    yahoo_client_id: str = "",
) -> dict[str, Any] | None:
    """Return official bottle image metadata using configured provider(s) and disk cache."""
    has_rakuten = bool(rakuten_app_id.strip())
    has_yahoo = bool(yahoo_client_id.strip())
    if not has_rakuten and not has_yahoo:
        return None

    brand_key = str(sake.get("brand_id") or sake.get("name") or "")
    if not brand_key:
        return None

    with _CACHE_LOCK:
        cache = _load_cache(cache_path)
        cached = cache.get(brand_key)
        if cached is not None:
            return cached

    name = str(sake.get("name") or "").strip()
    brewery = str(sake.get("brewery") or "").strip()
    area = str(sake.get("area") or "").strip()
    queries = [
        q
        for q in (
            f"{name} {brewery} 日本酒".strip() if name and brewery and brewery != name else "",
            f"{name} {area} 日本酒".strip() if name and area and brewery == name else "",
            f"{name} 日本酒" if name else "",
        )
        if q
    ]

    result = None
    if has_rakuten:
        for q in queries:
            result = _query_rakuten(q, rakuten_app_id, rakuten_affiliate_id)
            if result:
                break

    if result is None and has_yahoo:
        for q in queries:
            result = _query_yahoo(q, yahoo_client_id, sake_name=name, brewery=brewery)
            if result:
                break

    if result is not None:
        with _CACHE_LOCK:
            cache = _load_cache(cache_path)
            cache[brand_key] = result
            _save_cache(cache_path, cache)

    return result


def attach_sake_images(
    sakes: list[dict[str, Any]],
    cache_path: Path,
    rakuten_app_id: str = "",
    rakuten_affiliate_id: str = "",
    yahoo_client_id: str = "",
) -> list[dict[str, Any] | None]:
    """Fetch bottle images for multiple sake brands concurrently."""
    if (not rakuten_app_id.strip() and not yahoo_client_id.strip()) or not sakes:
        return [None] * len(sakes)

    with ThreadPoolExecutor(max_workers=min(4, len(sakes))) as executor:
        futures = [
            executor.submit(
                fetch_sake_image,
                sake,
                cache_path,
                rakuten_app_id,
                rakuten_affiliate_id,
                yahoo_client_id,
            )
            for sake in sakes
        ]
        return [f.result() for f in futures]
