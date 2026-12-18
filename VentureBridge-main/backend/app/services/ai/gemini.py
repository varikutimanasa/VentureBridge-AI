"""Gemini provider. Called only from the backend; the key never leaves the server."""

import logging
import time

from pydantic import BaseModel, ValidationError

from app.core.config import settings
from app.services.ai.errors import ai_bad_output, ai_timeout, ai_upstream
from app.services.ai.prompts import SYSTEM, user_prompt
from app.services.ai.provider import StartupContext
from app.services.ai.schemas import SCHEMAS

log = logging.getLogger("venturebridge.ai")

MIN_RETRY_BUDGET_S = 10


class _Truncated(Exception):
    pass


class GeminiProvider:
    is_mock = False

    def __init__(self) -> None:
        self.name = settings.GEMINI_MODEL

    def _call(self, prompt: str, remaining_s: float) -> str:
        from google import genai
        from google.genai import types

        client = genai.Client(
            api_key=settings.GEMINI_API_KEY,
            http_options=types.HttpOptions(timeout=int(max(1.0, remaining_s) * 1000)),
        )
        resp = client.models.generate_content(
            model=settings.GEMINI_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=SYSTEM,
                response_mime_type="application/json",
                temperature=0.4,
                max_output_tokens=8192,
            ),
        )
        cands = getattr(resp, "candidates", None) or []
        if cands and str(getattr(cands[0], "finish_reason", "")).endswith("MAX_TOKENS"):
            raise _Truncated()
        return resp.text or ""

    def generate(self, kind: str, ctx: StartupContext, deadline: float) -> BaseModel:
        model = SCHEMAS[kind]
        error: str | None = None
        for attempt in range(2):
            remaining = deadline - time.monotonic()
            if remaining <= 0 or (attempt == 1 and remaining < MIN_RETRY_BUDGET_S):
                raise ai_timeout()
            try:
                text = self._call(user_prompt(kind, ctx, error), remaining)
            except _Truncated:
                log.warning("Gemini output truncated (MAX_TOKENS) kind=%s", kind)
                raise ai_bad_output()
            except Exception as e:  # SDK errors: auth, quota, 5xx, timeouts
                if time.monotonic() >= deadline or "timeout" in type(e).__name__.lower():
                    raise ai_timeout()
                log.error("Gemini upstream error kind=%s type=%s", kind, type(e).__name__)
                raise ai_upstream()
            try:
                return model.model_validate_json(_strip_fences(text))
            except ValidationError as ve:
                error = "; ".join(
                    f"{'.'.join(str(p) for p in er['loc'])}: {er['msg']}" for er in ve.errors()[:10]
                )
                log.warning("Gemini output failed validation kind=%s attempt=%d errors=%d", kind, attempt + 1, ve.error_count())
        raise ai_bad_output()


def _strip_fences(text: str) -> str:
    t = text.strip()
    if t.startswith("```"):
        t = t.split("\n", 1)[1] if "\n" in t else ""
        if t.rstrip().endswith("```"):
            t = t.rstrip()[:-3]
    return t
