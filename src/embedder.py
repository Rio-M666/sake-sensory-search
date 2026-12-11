from collections import Counter
import math
import re
from typing import TYPE_CHECKING

import numpy as np
from openai import APIError, OpenAI
import requests

from .config import Settings
from .search import l2_normalize

if TYPE_CHECKING:
    from sentence_transformers import SentenceTransformer

HF_INFERENCE_BASE = "https://router.huggingface.co/hf-inference/models"
_PUNCT_RE = re.compile(r"[\s、。・「」『』（）\(\)：:\n]+")


def _char_ngrams(text: str) -> list[str]:
    clean = _PUNCT_RE.sub(" ", text).strip()
    grams: list[str] = []
    for n in (2, 3):
        for i in range(max(0, len(clean) - n + 1)):
            gram = clean[i : i + n]
            if " " not in gram:
                grams.append(gram)
    return grams


class Embedder:
    def __init__(self, settings: Settings | None = None) -> None:
        self.settings = settings or Settings()
        self.settings.validate_embedding()
        self._local_model: SentenceTransformer | None = None
        self._client = None
        self._tfidf_vocab: dict[str, int] = {}
        self._tfidf_idf: np.ndarray | None = None
        if self.settings.EMBEDDING_PROVIDER == "openai":
            self._client = OpenAI(
                base_url=self.settings.EMBEDDING_BASE_URL, api_key=self.settings.EMBEDDING_API_KEY,
            )

    def fit_tfidf(self, texts: list[str]) -> np.ndarray:
        """Fit character n-gram TF-IDF vocabulary on documents and return L2-normalized matrix."""
        docs = [_char_ngrams(t) for t in texts]
        df: Counter[str] = Counter()
        for grams in docs:
            df.update(set(grams))
        self._tfidf_vocab = {gram: idx for idx, gram in enumerate(sorted(df))}
        n_docs = len(docs)
        self._tfidf_idf = np.array(
            [math.log((n_docs + 1) / (df[g] + 1)) + 1.0 for g in self._tfidf_vocab],
            dtype=np.float32,
        )
        return self._embed_tfidf(texts)

    def _embed_tfidf(self, texts: list[str]) -> np.ndarray:
        if not self._tfidf_vocab or self._tfidf_idf is None:
            raise ValueError("TF-IDF Embedder が初期化されていません。fit_tfidf() を先に呼び出してください。")
        dim = len(self._tfidf_vocab)
        matrix = np.zeros((len(texts), dim), dtype=np.float32)
        for row_idx, text in enumerate(texts):
            tf = Counter(_char_ngrams(text))
            for gram, count in tf.items():
                col = self._tfidf_vocab.get(gram)
                if col is not None:
                    matrix[row_idx, col] = (1.0 + math.log(count)) * self._tfidf_idf[col]
        return l2_normalize(matrix)

    def _embed_huggingface(self, texts: list[str], prefix: str) -> np.ndarray:
        model_id = self.settings.LOCAL_EMBEDDING_MODEL
        if "e5" in model_id.lower():
            texts = [prefix + text for text in texts]
        url = f"{HF_INFERENCE_BASE}/{model_id}/pipeline/feature-extraction"
        headers = {
            "Authorization": f"Bearer {self.settings.HF_TOKEN}",
            "Content-Type": "application/json",
        }
        try:
            resp = requests.post(
                url,
                headers=headers,
                json={"inputs": texts},
                timeout=30,
            )
            if not resp.ok:
                detail = resp.text.strip()[:240]
                raise RuntimeError(
                    f"Hugging Face Embedding API エラー (HTTP {resp.status_code}): {detail}"
                )
            data = resp.json()
        except RuntimeError:
            raise
        except Exception as exc:
            raise RuntimeError(
                f"Hugging Face Embedding API の呼び出しに失敗しました: {exc}"
            ) from exc
        arr = np.asarray(data, dtype=np.float32)
        if arr.ndim == 3:
            arr = arr.mean(axis=1)
        elif arr.ndim == 1 and len(texts) == 1:
            arr = arr[np.newaxis, :]
        return arr

    def _embed(self, texts: list[str], prefix: str) -> np.ndarray:
        if not texts:
            return np.empty((0, 0), dtype=np.float32)
        provider = self.settings.EMBEDDING_PROVIDER
        if provider == "tfidf":
            return self._embed_tfidf(texts)
        if provider == "local":
            if self._local_model is None:
                from sentence_transformers import SentenceTransformer

                self._local_model = SentenceTransformer(self.settings.LOCAL_EMBEDDING_MODEL)
            if "e5" in self.settings.LOCAL_EMBEDDING_MODEL.lower():
                texts = [prefix + text for text in texts]
            vectors = self._local_model.encode(texts, convert_to_numpy=True)
        elif provider == "huggingface":
            vectors = self._embed_huggingface(texts, prefix)
        else:
            rows = []
            for start in range(0, len(texts), 64):
                batch = texts[start:start + 64]
                try:
                    response = self._client.embeddings.create(model=self.settings.EMBEDDING_MODEL, input=batch)
                except APIError as exc:
                    raise RuntimeError("Embedding API の呼び出しに失敗しました。接続先と設定を確認してください。") from exc
                items = sorted(response.data, key=lambda item: item.index)
                if [item.index for item in items] != list(range(len(batch))):
                    raise ValueError("Embedding API が入力に対応するベクトルを返しませんでした。")
                rows.extend(item.embedding for item in items)
            vectors = np.asarray(rows, dtype=np.float32)
        normalized = l2_normalize(vectors)
        if normalized.ndim != 2 or len(normalized) != len(texts) or not np.all(normalized.any(axis=1)):
            raise ValueError("Embedding の行数が一致しないか、空のベクトルが含まれています。")
        return normalized

    def embed_documents(self, texts: list[str]) -> np.ndarray:
        return self._embed(texts, "passage: ")

    def embed_query(self, text: str) -> np.ndarray:
        return self._embed([text], "query: ")[0]
