import json
from dataclasses import dataclass
from pathlib import Path
from typing import TYPE_CHECKING

import numpy as np

if TYPE_CHECKING:
    from .embedder import Embedder
    from .llm import LLMClient


FLAVOR_AXIS_LABELS = {
    "f1": "華やか", "f2": "芳醇", "f3": "重厚",
    "f4": "穏やか", "f5": "ドライ", "f6": "軽快",
}


@dataclass
class SearchQuery:
    scenes: list[str]
    taste_directions: list[str]
    textures: list[str]
    free_text: str = ""

    def format_for_prompt(self) -> str:
        lines = []
        for label, values in (
            ("シーン・気分", self.scenes), ("味の方向性", self.taste_directions),
            ("余韻・質感", self.textures), ("自由記述", [self.free_text]),
        ):
            value = "、".join(item.strip() for item in values if item.strip())
            if value:
                lines.append(f"{label}：{value}")
        return "\n".join(lines)

    def is_empty(self) -> bool:
        return not self.format_for_prompt()


@dataclass
class SearchHit:
    sake: dict
    score: float
    reason: str = ""


@dataclass
class SearchResult:
    ideal_profile: str
    hits: list[SearchHit]


def l2_normalize(vectors: np.ndarray) -> np.ndarray:
    array = np.asarray(vectors, dtype=np.float32)
    if array.ndim not in (1, 2) or not np.isfinite(array).all():
        raise ValueError("ベクトルには有限値の1次元または2次元配列を指定してください。")
    norms = np.linalg.norm(array.astype(np.float64), axis=-1, keepdims=True)
    return np.divide(array, norms, out=np.zeros_like(array), where=norms != 0)


def compute_cosine_scores(query_vec: np.ndarray, matrix: np.ndarray) -> np.ndarray:
    query = l2_normalize(query_vec)
    rows = l2_normalize(matrix)
    if query.ndim != 1 or rows.ndim != 2 or query.size != rows.shape[1]:
        raise ValueError("検索ベクトルとデータの次元が一致しません。Embedding モデルを確認してください。")
    return np.clip(rows @ query, -1.0, 1.0)


def top_k_indices(scores: np.ndarray, k: int = 3) -> list[int]:
    scores = np.asarray(scores, dtype=float)
    if scores.ndim != 1:
        raise ValueError("スコアには1次元配列を指定してください。")
    return np.argsort(-scores, kind="stable")[:max(k, 0)].tolist()


def _check_alignment(sakes: list[dict], embeddings: np.ndarray) -> None:
    if embeddings.ndim != 2 or embeddings.shape[1] == 0:
        raise ValueError("Embedding データは次元数が1以上の2次元配列である必要があります。")
    if len(sakes) != len(embeddings):
        raise ValueError(f"銘柄の件数（{len(sakes)}）と Embedding の行数（{len(embeddings)}）が一致しません。")


def load_dataset(enriched_path: str | Path, embeddings_path: str | Path) -> tuple[list[dict], np.ndarray]:
    for path, script in ((enriched_path, "1_enrich.py"), (embeddings_path, "2_embed.py")):
        if not Path(path).is_file():
            raise FileNotFoundError(f"{path} が見つかりません。scripts/{script} を実行してください。")
    sakes = json.loads(Path(enriched_path).read_text(encoding="utf-8"))
    if not isinstance(sakes, list) or not all(isinstance(sake, dict) for sake in sakes):
        raise ValueError("銘柄データには JSON オブジェクトの配列を指定してください。")
    embeddings = np.load(embeddings_path, allow_pickle=False)
    _check_alignment(sakes, embeddings)
    return sakes, embeddings


def build_hyde_profile(query: SearchQuery, llm_client: "LLMClient") -> str:
    if query.is_empty():
        raise ValueError("検索条件を1つ以上選ぶか、自由記述を入力してください。")
    return llm_client.chat_text(
        "あなたは日本酒の案内人です。以下の好みに合う理想の日本酒について、香り、味、余韻、"
        "飲むシーンを身近な比喩を交えて日本語で1段落に描写してください。銘柄名は不要です。",
        query.format_for_prompt(),
    )


def search_sake_by_profile(
    ideal_profile: str, sakes: list[dict], embeddings: np.ndarray, embedder: "Embedder", top_k: int = 3,
) -> list[SearchHit]:
    _check_alignment(sakes, embeddings)
    if not sakes or top_k <= 0:
        return []
    scores = compute_cosine_scores(embedder.embed_query(ideal_profile), embeddings)
    return [SearchHit(sakes[i], float(scores[i])) for i in top_k_indices(scores, top_k)]


def generate_recommendation_reasons(
    query: SearchQuery, hits: list[SearchHit], llm_client: "LLMClient",
) -> list[str]:
    if not hits:
        return []
    candidates = [{k: v for k, v in hit.sake.items() if k != "embedding_text"} for hit in hits]
    response = llm_client.chat_json(
        '好みと各銘柄の情報を照らし合わせ、なぜ今の気分に合うのかを各2〜3行の日本語で'
        '書いてください。入力順に1銘柄1件、{"reasons": ["理由", ...]} の JSON で返してください。',
        f"{query.format_for_prompt()}\n候補銘柄（順位順）：{json.dumps(candidates, ensure_ascii=False)}",
    )
    reasons = response.get("reasons")
    if not isinstance(reasons, list) or len(reasons) != len(hits) or not all(
        isinstance(reason, str) and reason.strip() for reason in reasons
    ):
        raise ValueError("各銘柄に対応する推薦理由を取得できませんでした。もう一度検索してください。")
    return [reason.strip() for reason in reasons]


def run_sensory_search(
    query: SearchQuery, sakes: list[dict], embeddings: np.ndarray,
    llm_client: "LLMClient", embedder: "Embedder", top_k: int = 3,
) -> SearchResult:
    profile = build_hyde_profile(query, llm_client)
    hits = search_sake_by_profile(profile, sakes, embeddings, embedder, top_k)
    for hit, reason in zip(hits, generate_recommendation_reasons(query, hits, llm_client), strict=True):
        hit.reason = reason
    return SearchResult(profile, hits)
