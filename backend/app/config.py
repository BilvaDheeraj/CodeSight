"""Application configuration loaded from environment / .env."""
from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # ---- GitHub (read-only) ----
    github_token: str = Field(default="", alias="GITHUB_TOKEN")
    github_api_base: str = Field(default="https://api.github.com", alias="GITHUB_API_BASE")

    # ---- Hindsight Agent Memory (Vectorize) ----
    hindsight_base_url: str = Field(
        default="https://api.hindsight.vectorize.io", alias="HINDSIGHT_BASE_URL"
    )
    hindsight_api_key: str = Field(default="", alias="HINDSIGHT_API_KEY")
    hindsight_enabled: bool = Field(default=True, alias="HINDSIGHT_ENABLED")

    # ---- LLM Providers ----
    llm_provider: str = Field(default="gemini", alias="LLM_PROVIDER")
    gemini_api_key: str = Field(default="", alias="GEMINI_API_KEY")
    gemini_model: str = Field(default="gemini-2.5-pro", alias="GEMINI_MODEL")
    gemini_verify_model: str = Field(default="gemini-2.5-flash", alias="GEMINI_VERIFY_MODEL")

    groq_api_key: str = Field(default="", alias="GROQ_API_KEY")
    groq_base_url: str = Field(
        default="https://api.groq.com/openai/v1", alias="GROQ_BASE_URL"
    )
    groq_model: str = Field(default="openai/gpt-oss-120b", alias="GROQ_MODEL")
    groq_verify_model: str = Field(default="qwen/qwen3-32b", alias="GROQ_VERIFY_MODEL")

    # ---- Embeddings (local sentence-transformers) ----
    embedding_model: str = Field(
        default="sentence-transformers/all-MiniLM-L6-v2", alias="EMBEDDING_MODEL"
    )
    embedding_dim: int = Field(default=384, alias="EMBEDDING_DIM")

    # ---- Database (Supabase Postgres + pgvector, or SQLite fallback) ----
    database_url: str = Field(
        default="sqlite:///./codesight_dev.db",
        alias="DATABASE_URL",
    )
    supabase_url: str = Field(default="", alias="SUPABASE_URL")
    supabase_anon_key: str = Field(default="", alias="SUPABASE_ANON_KEY")
    supabase_service_role_key: str = Field(default="", alias="SUPABASE_SERVICE_ROLE_KEY")

    # ---- RAG / Memory / Verification ----
    retrieval_top_k: int = Field(default=8, alias="RETRIEVAL_TOP_K")
    memory_top_k: int = Field(default=6, alias="MEMORY_TOP_K")
    confidence_threshold: float = Field(default=0.55, alias="CONFIDENCE_THRESHOLD")

    # ---- App ----
    app_env: str = Field(default="development", alias="APP_ENV")
    log_level: str = Field(default="INFO", alias="LOG_LEVEL")
    cors_origins: str = Field(
        default="http://localhost:5173,http://localhost:3000", alias="CORS_ORIGINS"
    )
    demo_seed_on_startup: bool = Field(default=True, alias="DEMO_SEED_ON_STARTUP")

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def is_postgres(self) -> bool:
        return self.database_url.startswith("postgres")

    @property
    def is_supabase(self) -> bool:
        return "supabase" in self.database_url or bool(self.supabase_url)


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
