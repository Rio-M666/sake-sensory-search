"""Generate and checkpoint Japanese sensory profiles, one brand at a time."""

import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import json
from pathlib import Path
import re
import sys
import time

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from src.config import Settings, atomic_output
from src.llm import LLMClient
from src.search import FLAVOR_AXIS_LABELS

SYSTEM_PROMPT = (
    "日本酒の案内人として、銘柄データから香り・味・余韻を日常の言葉で表現してください。"
    "提示されていない原料や製法は推測しないでください。日本語の JSON オブジェクトで、"
    "summary は2文以内の要約、scenes は合う場面3件、metaphors は色・季節・音・質感の比喩3件、"
    "mood_keywords は気分・印象を表す5語としてください。要約以外は文字列の配列で返してください。"
)


def enrich_sake(sake: dict, client: LLMClient, max_retries: int = 3) -> dict:
    chart = sake["flavor_chart"]
    axes = sorted(chart, key=chart.get, reverse=True)
    flavor = "、".join(f"{FLAVOR_AXIS_LABELS[axis]} {chart[axis]:.2f}" for axis in axes) or "情報なし"
    description = (
        f"銘柄：{sake['name']}\n地域：{sake['area']}\n蔵元：{sake['brewery']}\n"
        f"味わい（強い順）：{flavor}\nタグ：{'、'.join(sake['tags']) or '情報なし'}"
    )
    last_error: Exception | None = None
    for attempt in range(max_retries):
        try:
            prompt = SYSTEM_PROMPT
            if attempt > 0:
                prompt += " 必ず summary は句点「。」2つ以内、scenes は3件、metaphors は3件、mood_keywords は5件の厳密なJSONで返してください。"
            profile = client.chat_json(prompt, description)
            summary = profile.get("summary")
            if not isinstance(summary, str) or not summary.strip():
                raise ValueError(f"{sake['name']} の summary が空です。")
            sentences = re.split(r"[。！？!?]+|\.(?=\s|$)", summary)
            if sum(bool(part.strip()) for part in sentences) > 2:
                raise ValueError(f"{sake['name']} の summary が2文を超えています。")
            result = {**sake, "summary": summary.strip()}
            parts = [description, result["summary"]]
            for key, size, label in (
                ("scenes", 3, "シーン"), ("metaphors", 3, "比喩"), ("mood_keywords", 5, "気分"),
            ):
                values = profile.get(key)
                if not isinstance(values, list) or len(values) != size or not all(
                    isinstance(v, str) and v.strip() for v in values
                ):
                    raise ValueError(f"{sake['name']} の {key} は空でない文字列{size}件が必要です。")
                result[key] = [v.strip() for v in values]
                parts.append(f"{label}：{'、'.join(result[key])}")
            result["embedding_text"] = "\n".join(parts)
            return result
        except Exception as exc:
            last_error = exc
            if attempt + 1 < max_retries:
                time.sleep(1.0)
    raise RuntimeError(f"{sake['name']} の感覚プロフィール生成に失敗しました: {last_error}") from last_error


def main() -> None:
    parser = argparse.ArgumentParser(description="銘柄の感覚プロフィールを生成し、1件ごとに保存します。")
    parser.add_argument("--limit", type=int, help="今回新たに処理する最大件数")
    parser.add_argument("--sleep", type=float, default=0, help="リクエスト間の待機秒数")
    parser.add_argument("--workers", type=int, default=1, help="並列実行ワーカー数（デフォルト: 1）")
    args = parser.parse_args()
    if (args.limit is not None and args.limit < 0) or args.sleep < 0 or args.workers < 1:
        parser.error("--limit と --sleep は0以上、--workers は1以上を指定してください。")
    settings = Settings()
    raw = json.loads(settings.RAW_PATH.read_text(encoding="utf-8"))
    path = settings.ENRICHED_PATH
    enriched = json.loads(path.read_text(encoding="utf-8")) if path.exists() else []
    processed = {sake["brand_id"] for sake in enriched}
    pending = [sake for sake in raw if sake["brand_id"] not in processed][:args.limit]
    if not pending:
        print("新しく処理する銘柄はありません。")
        return

    raw_order = {sake["brand_id"]: i for i, sake in enumerate(raw)}

    def save_checkpoint() -> None:
        ordered = sorted(enriched, key=lambda item: raw_order.get(item["brand_id"], 10**9))
        with atomic_output(path) as tmp:
            tmp.write_text(json.dumps(ordered, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    client = LLMClient(settings)
    if args.workers == 1:
        for index, sake in enumerate(pending):
            if index and args.sleep:
                time.sleep(args.sleep)
            enriched.append(enrich_sake(sake, client))
            save_checkpoint()
            print(f"[{index + 1}/{len(pending)}] {sake['name']} を保存しました。", flush=True)
    else:
        completed = 0
        with ThreadPoolExecutor(max_workers=args.workers) as executor:
            futures = {executor.submit(enrich_sake, sake, LLMClient(settings)): sake for sake in pending}
            for future in as_completed(futures):
                result = future.result()
                enriched.append(result)
                save_checkpoint()
                completed += 1
                print(f"[{completed}/{len(pending)}] {result['name']} を保存しました。", flush=True)


if __name__ == "__main__":
    main()
