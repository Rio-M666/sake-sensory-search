"""Download and sample Sakenowa data (https://sakenowa.com)."""

import argparse
from collections import Counter
import json
from pathlib import Path
import sys

import requests

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from src.config import Settings, atomic_output
from src.search import FLAVOR_AXIS_LABELS

API_URL = "https://muro.sakenowa.com/sakenowa-data/api"


def fetch_rows(session: requests.Session, endpoint: str, key: str) -> list[dict]:
    response = session.get(f"{API_URL}/{endpoint}", timeout=30)
    response.raise_for_status()
    return response.json()[key]


def fetch_sakes() -> list[dict]:
    with requests.Session() as session:
        brands = fetch_rows(session, "brands", "brands")
        breweries = {r["id"]: r for r in fetch_rows(session, "breweries", "breweries")}
        areas = {r["id"]: r["name"] for r in fetch_rows(session, "areas", "areas")}
        charts = {r["brandId"]: r for r in fetch_rows(session, "flavor-charts", "flavorCharts")}
        brand_tags = {r["brandId"]: r["tagIds"] for r in fetch_rows(session, "brand-flavor-tags", "flavorTags")}
        tags = {r["id"]: r["tag"] for r in fetch_rows(session, "flavor-tags", "tags")}

    records = []
    for brand in brands:
        brand_id = brand["id"]
        brewery = breweries.get(brand.get("breweryId"), {})
        chart = charts.get(brand_id, {})
        records.append({
            "brand_id": brand_id,
            "name": brand["name"],
            "brewery": brewery.get("name", "不明"),
            "area": areas.get(brewery.get("areaId"), "不明"),
            "flavor_chart": {axis: chart[axis] for axis in FLAVOR_AXIS_LABELS if chart.get(axis) is not None},
            "tags": [tags[tag] for tag in brand_tags.get(brand_id, []) if tag in tags],
        })
    return records


def balanced_sample(records: list[dict], limit: int) -> list[dict]:
    """Prefer complete profiles, then underrepresented areas and dominant axes."""
    area_counts: Counter[str] = Counter()
    axis_counts: Counter[str] = Counter()
    dominant = {
        r["brand_id"]: max(r["flavor_chart"], key=r["flavor_chart"].__getitem__, default="")
        for r in records
    }

    def priority(record: dict) -> tuple[bool, int, int, int]:
        complete = len(record["flavor_chart"]) == len(FLAVOR_AXIS_LABELS) and bool(record["tags"])
        brand_id = record["brand_id"]
        return not complete, area_counts[record["area"]], axis_counts[dominant[brand_id]], brand_id

    remaining = {r["brand_id"]: r for r in records}
    sample = []
    while remaining and len(sample) < limit:
        record = min(remaining.values(), key=priority)
        brand_id = record["brand_id"]
        del remaining[brand_id]
        sample.append(record)
        area_counts[record["area"]] += 1
        axis_counts[dominant[brand_id]] += 1
    return sample


def main() -> None:
    parser = argparse.ArgumentParser(description="さけのわデータから地域・味わいの偏りを抑えて銘柄を抽出します。")
    parser.add_argument("--limit", type=int, default=72)
    args = parser.parse_args()
    if args.limit < 1:
        parser.error("--limit は1以上を指定してください。")
    sample = balanced_sample(fetch_sakes(), args.limit)
    if not sample:
        raise ValueError("さけのわから銘柄を取得できませんでした。")
    path = Settings().RAW_PATH
    with atomic_output(path) as tmp:
        tmp.write_text(json.dumps(sample, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"さけのわデータ (https://sakenowa.com) から {len(sample)} 銘柄を {path} に保存しました。")


if __name__ == "__main__":
    main()
