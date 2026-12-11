"""Embed enriched profiles in exactly the order used by the search dataset."""

import json
from pathlib import Path
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from src.config import Settings, atomic_output
from src.embedder import Embedder


def main() -> None:
    settings = Settings()
    sakes = json.loads(settings.ENRICHED_PATH.read_text(encoding="utf-8"))
    if not sakes:
        raise ValueError("銘柄がありません。先に scripts/1_enrich.py を実行してください。")
    texts = [sake.get("embedding_text") for sake in sakes]
    if not all(isinstance(text, str) and text.strip() for text in texts):
        raise ValueError("embedding_text が空の銘柄があります。")
    matrix = Embedder(settings).embed_documents(texts)
    if matrix.ndim != 2 or matrix.shape[0] != len(sakes) or not matrix.shape[1] or matrix.dtype != np.float32:
        raise ValueError("Embedding は銘柄数と同じ行数を持つ float32 の2次元配列である必要があります。")
    if not np.allclose(np.linalg.norm(matrix, axis=1), 1.0, atol=1e-6):
        raise ValueError("L2 正規化されていないベクトルが含まれています。")
    with atomic_output(settings.EMBEDDINGS_PATH) as tmp:
        np.save(tmp, matrix, allow_pickle=False)
    print(f"{matrix.shape} の Embedding を {settings.EMBEDDINGS_PATH} に保存しました。")


if __name__ == "__main__":
    main()
