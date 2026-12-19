"""Multi-provider LLM client (Google Gemini + Groq OpenAI-compatible).

Supports:
  - Google Gemini via google-genai (gemini-2.5-pro / gemini-2.5-flash)
  - Groq via OpenAI-compatible chat completions (openai/gpt-oss-120b, qwen/qwen3-32b)
    with explicit function/JSON-mode resilience
"""
from __future__ import annotations

import json
import logging
from functools import lru_cache
from typing import TypeVar

import httpx
from pydantic import BaseModel

from app.config import settings

logger = logging.getLogger(__name__)

T = TypeVar("T", bound=BaseModel)


class LLMConfigError(RuntimeError):
    """Raised when the selected LLM provider is not configured."""


class LLMError(RuntimeError):
    """Raised when structured generation or JSON validation fails."""


def active_provider_name() -> str:
    provider = (settings.llm_provider or "gemini").strip().lower()
    if provider == "groq" and settings.groq_api_key:
        return "groq"
    if provider == "gemini" and settings.gemini_api_key:
        return "gemini"
    if settings.groq_api_key:
        return "groq"
    if settings.gemini_api_key:
        return "gemini"
    return "unconfigured"


@lru_cache(maxsize=1)
def _gemini_client():
    if not settings.gemini_api_key:
        raise LLMConfigError("GEMINI_API_KEY is not configured.")
    from google import genai

    return genai.Client(api_key=settings.gemini_api_key)


def _generate_gemini(
    *, prompt: str, system: str, schema: type[T], model: str | None, temperature: float
) -> T:
    from google.genai import types

    client = _gemini_client()
    config = types.GenerateContentConfig(
        system_instruction=system,
        response_mime_type="application/json",
        response_schema=schema,
        temperature=temperature,
    )
    try:
        resp = client.models.generate_content(
            model=model or settings.gemini_model,
            contents=prompt,
            config=config,
        )
    except Exception as exc:
        raise LLMError(f"Gemini request failed: {exc}") from exc

    parsed = getattr(resp, "parsed", None)
    if isinstance(parsed, schema):
        return parsed

    text = getattr(resp, "text", None)
    if not text:
        raise LLMError("Gemini returned an empty response")
    try:
        return schema.model_validate(json.loads(text))
    except Exception as exc:
        raise LLMError(f"Could not parse Gemini output as {schema.__name__}: {exc}") from exc


def _generate_groq(
    *, prompt: str, system: str, schema: type[T], model: str | None, temperature: float
) -> T:
    if not settings.groq_api_key:
        raise LLMConfigError("GROQ_API_KEY is not configured.")

    schema_json = json.dumps(schema.model_json_schema(), indent=2)
    sys_msg = (
        f"{system}\n\nReturn ONLY valid JSON matching this JSON Schema:\n{schema_json}"
    )
    payload = {
        "model": model or settings.groq_model,
        "temperature": temperature,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": sys_msg},
            {"role": "user", "content": prompt},
        ],
    }
    try:
        with httpx.Client(timeout=60.0) as client:
            resp = client.post(
                f"{settings.groq_base_url.rstrip('/')}/chat/completions",
                headers={
                    "Authorization": f"Bearer {settings.groq_api_key}",
                    "Content-Type": "application/json",
                },
                json=payload,
            )
            resp.raise_for_status()
            data = resp.json()
    except Exception as exc:
        raise LLMError(f"Groq request failed: {exc}") from exc

    try:
        content = data["choices"][0]["message"]["content"]
        return schema.model_validate(json.loads(content))
    except Exception as exc:
        raise LLMError(f"Could not parse Groq output as {schema.__name__}: {exc}") from exc


def generate_structured(
    *,
    prompt: str,
    system: str,
    schema: type[T],
    model: str | None = None,
    temperature: float = 0.2,
    provider: str | None = None,
) -> T:
    chosen = (provider or active_provider_name()).lower()
    if chosen == "groq":
        return _generate_groq(
            prompt=prompt, system=system, schema=schema, model=model, temperature=temperature
        )
    if chosen == "gemini":
        return _generate_gemini(
            prompt=prompt, system=system, schema=schema, model=model, temperature=temperature
        )
    raise LLMConfigError(
        "No LLM API key configured (set GEMINI_API_KEY or GROQ_API_KEY in .env)."
    )
