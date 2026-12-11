import os
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass, field
from pathlib import Path
from tempfile import NamedTemporaryFile

from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = PROJECT_ROOT / "data"
load_dotenv(PROJECT_ROOT / ".env")


def _env(name: str, default: str = "", *, secret: bool = False):
    return field(default_factory=lambda: os.getenv(name, default).strip(), repr=not secret)


@dataclass(frozen=True)
class Settings:
    LLM_BASE_URL: str = _env("LLM_BASE_URL")
    LLM_API_KEY: str = _env("LLM_API_KEY", secret=True)
    LLM_MODEL: str = _env("LLM_MODEL")
    EMBEDDING_PROVIDER: str = _env("EMBEDDING_PROVIDER", "local")
    LOCAL_EMBEDDING_MODEL: str = _env("LOCAL_EMBEDDING_MODEL", "intfloat/multilingual-e5-small")
    EMBEDDING_BASE_URL: str = _env("EMBEDDING_BASE_URL")
    EMBEDDING_API_KEY: str = _env("EMBEDDING_API_KEY", secret=True)
    EMBEDDING_MODEL: str = _env("EMBEDDING_MODEL")
    HF_TOKEN: str = _env("HF_TOKEN", secret=True)
    RAKUTEN_APPLICATION_ID: str = _env("RAKUTEN_APPLICATION_ID", secret=True)
    RAKUTEN_AFFILIATE_ID: str = _env("RAKUTEN_AFFILIATE_ID")
    YAHOO_CLIENT_ID: str = _env("YAHOO_CLIENT_ID", secret=True)
    RAW_PATH: Path = DATA_DIR / "raw_sake.json"
    ENRICHED_PATH: Path = DATA_DIR / "sake_enriched.json"
    EMBEDDINGS_PATH: Path = DATA_DIR / "embeddings.npy"
    IMAGE_CACHE_PATH: Path = (
        Path("/tmp/sake_image_cache.json") if os.getenv("VERCEL") else DATA_DIR / "image_cache.json"
    )

    def _require(self, *names: str) -> None:
        missing = [name for name in names if not getattr(self, name).strip()]
        if missing:
            raise ValueError(f".env または環境変数に {'、'.join(missing)} を設定してください。")

    def validate_llm(self) -> None:
        self._require("LLM_BASE_URL", "LLM_API_KEY", "LLM_MODEL")

    def validate_embedding(self) -> None:
        if self.EMBEDDING_PROVIDER == "local":
            self._require("LOCAL_EMBEDDING_MODEL")
        elif self.EMBEDDING_PROVIDER == "tfidf":
            return
        elif self.EMBEDDING_PROVIDER == "huggingface":
            self._require("LOCAL_EMBEDDING_MODEL", "HF_TOKEN")
        elif self.EMBEDDING_PROVIDER == "openai":
            self._require("EMBEDDING_BASE_URL", "EMBEDDING_API_KEY", "EMBEDDING_MODEL")
        else:
            raise ValueError("EMBEDDING_PROVIDER には local、tfidf、huggingface、または openai を指定してください。")


@contextmanager
def atomic_output(path: Path) -> Iterator[Path]:
    """Publish a complete artifact, preserving the previous one if writing fails."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=path.parent, suffix=path.suffix, delete=False) as tmp:
        temp_path = Path(tmp.name)
    try:
        yield temp_path
        temp_path.replace(path)
    finally:
        temp_path.unlink(missing_ok=True)
