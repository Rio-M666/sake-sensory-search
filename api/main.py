"""FastAPI backend wrapping the existing sensory search engine."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
import sys
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from src.config import Settings
from src.embedder import Embedder
from src.llm import LLMClient
from src.sake_image import attach_sake_images
from src.search import (
    SearchQuery,
    load_dataset,
    run_sensory_search,
)

app = FastAPI(title="Sake Sensory Search API", version="0.2.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class SearchRequest(BaseModel):
    scenes: list[str] = Field(default_factory=list)
    taste_directions: list[str] = Field(default_factory=list)
    textures: list[str] = Field(default_factory=list)
    free_text: str = ""
    top_k: int = Field(default=3, ge=1, le=10)


class SakeImageResponse(BaseModel):
    image_url: str
    item_url: str = ""
    item_name: str = ""
    price: int | None = None
    shop_name: str = ""
    source: str = "rakuten"


class SearchHitResponse(BaseModel):
    sake: dict[str, Any]
    score: float
    reason: str
    image: SakeImageResponse | None = None


class SearchResponse(BaseModel):
    ideal_profile: str
    hits: list[SearchHitResponse]


@lru_cache(maxsize=1)
def get_embedder_and_dataset():
    settings = Settings()
    settings.validate_embedding()
    embedder = Embedder(settings)
    if settings.EMBEDDING_PROVIDER == "tfidf":
        import json

        if not settings.ENRICHED_PATH.is_file():
            raise FileNotFoundError(
                f"{settings.ENRICHED_PATH} が見つかりません。scripts/1_enrich.py を実行してください。"
            )
        sakes = json.loads(settings.ENRICHED_PATH.read_text(encoding="utf-8"))
        embeddings = embedder.fit_tfidf([str(s.get("embedding_text", "")) for s in sakes])
        return embedder, sakes, embeddings

    sakes, embeddings = load_dataset(settings.ENRICHED_PATH, settings.EMBEDDINGS_PATH)
    return embedder, sakes, embeddings


@app.get("/api/health")
def health() -> dict[str, Any]:
    settings = Settings()
    try:
        _, sakes, embeddings = get_embedder_and_dataset()
        return {
            "status": "ok",
            "sake_count": len(sakes),
            "embedding_dim": int(embeddings.shape[1]),
            "embedding_provider": settings.EMBEDDING_PROVIDER,
            "has_yahoo_client_id": bool(settings.YAHOO_CLIENT_ID),
            "has_rakuten_app_id": bool(settings.RAKUTEN_APPLICATION_ID),
        }
    except Exception as exc:
        return {
            "status": "not_ready",
            "detail": str(exc),
            "sake_count": 0,
        }


@app.post("/api/search", response_model=SearchResponse)
def search(req: SearchRequest) -> SearchResponse:
    query = SearchQuery(
        scenes=req.scenes,
        taste_directions=req.taste_directions,
        textures=req.textures,
        free_text=req.free_text,
    )
    if query.is_empty():
        raise HTTPException(
            status_code=400,
            detail="感覚ワードを1つ以上選ぶか、自由記述を入力してください。",
        )

    try:
        settings = Settings()
        settings.validate_llm()
        embedder, sakes, embeddings = get_embedder_and_dataset()
        llm_client = LLMClient(settings)
        result = run_sensory_search(
            query=query,
            sakes=sakes,
            embeddings=embeddings,
            llm_client=llm_client,
            embedder=embedder,
            top_k=req.top_k,
        )
        images = attach_sake_images(
            [hit.sake for hit in result.hits],
            cache_path=settings.IMAGE_CACHE_PATH,
            rakuten_app_id=settings.RAKUTEN_APPLICATION_ID,
            rakuten_affiliate_id=settings.RAKUTEN_AFFILIATE_ID,
            yahoo_client_id=settings.YAHOO_CLIENT_ID,
        )
        return SearchResponse(
            ideal_profile=result.ideal_profile,
            hits=[
                SearchHitResponse(
                    sake=hit.sake,
                    score=hit.score,
                    reason=hit.reason,
                    image=SakeImageResponse(**img) if img else None,
                )
                for hit, img in zip(result.hits, images, strict=True)
            ],
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"検索中にエラーが発生しました：{exc}",
        ) from exc
