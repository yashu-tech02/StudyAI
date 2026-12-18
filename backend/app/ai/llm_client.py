import json
import logging
import re
import time
from typing import Any, Dict, Optional, Tuple

from fastapi import HTTPException, status
from langchain_core.messages import HumanMessage, SystemMessage

from app.config import get_settings

logger = logging.getLogger("studyai.ai")


def get_active_provider() -> Tuple[str, str]:
    """Return (provider_name, model_name). provider_name is 'openai', 'gemini', or 'demo'."""
    settings = get_settings()
    pref = (settings.AI_PROVIDER or "auto").strip().lower()
    has_openai = bool(settings.OPENAI_API_KEY and settings.OPENAI_API_KEY.strip())
    has_gemini = bool(settings.GEMINI_API_KEY and settings.GEMINI_API_KEY.strip())

    if pref == "demo":
        return "demo", "demo-mode"
    if pref == "openai" and has_openai:
        return "openai", settings.OPENAI_MODEL
    if pref == "gemini" and has_gemini:
        return "gemini", settings.GEMINI_MODEL
    if pref == "auto":
        if has_openai:
            return "openai", settings.OPENAI_MODEL
        if has_gemini:
            return "gemini", settings.GEMINI_MODEL
    return "demo", "demo-mode"


def get_ai_status() -> Dict[str, Any]:
    provider, model = get_active_provider()
    return {
        "provider": provider,
        "model": model,
        "is_demo_mode": provider == "demo",
        "message": (
            "Demo Mode active (no LLM API key configured in .env). Sample structured study content is extracted from your uploaded document."
            if provider == "demo"
            else f"Live AI connected via {provider.upper()} ({model})."
        ),
    }


def _build_chat_model(provider: str, model_name: str, temperature: float = 0.2):
    settings = get_settings()
    if provider == "openai":
        from langchain_openai import ChatOpenAI

        return ChatOpenAI(
            model=model_name,
            api_key=settings.OPENAI_API_KEY.strip(),
            temperature=temperature,
            timeout=settings.AI_REQUEST_TIMEOUT_SECONDS,
            max_retries=settings.AI_MAX_RETRIES,
        )
    if provider == "gemini":
        from langchain_google_genai import ChatGoogleGenerativeAI

        return ChatGoogleGenerativeAI(
            model=model_name,
            google_api_key=settings.GEMINI_API_KEY.strip(),
            temperature=temperature,
            timeout=settings.AI_REQUEST_TIMEOUT_SECONDS,
            max_retries=settings.AI_MAX_RETRIES,
            transport="rest",
        )
    return None


def extract_json_from_response(raw_text: str) -> Any:
    """Safely parse JSON even if wrapped in markdown code fences."""
    cleaned = raw_text.strip()
    fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", cleaned, re.IGNORECASE)
    if fence_match:
        cleaned = fence_match.group(1).strip()

    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        # Try locating outermost JSON object or array
        start_obj = cleaned.find("{")
        start_arr = cleaned.find("[")
        candidates = [i for i in (start_obj, start_arr) if i != -1]
        if candidates:
            start = min(candidates)
            end = max(cleaned.rfind("}"), cleaned.rfind("]"))
            if end > start:
                return json.loads(cleaned[start : end + 1])
        raise


def invoke_llm_text(
    system_prompt: str,
    user_prompt: str,
    temperature: float = 0.25,
) -> Tuple[Optional[str], bool, str]:
    """
    Invoke configured LLM provider with timeout & retry handling.
    Returns (response_text, is_demo, model_used).
    If in demo mode, returns (None, True, 'demo-mode').
    """
    provider, model_name = get_active_provider()
    if provider == "demo":
        return None, True, "demo-mode"

    settings = get_settings()
    llm = _build_chat_model(provider, model_name, temperature=temperature)
    messages = [
        SystemMessage(content=system_prompt),
        HumanMessage(content=user_prompt),
    ]

    last_error: Optional[Exception] = None
    attempts = max(1, settings.AI_MAX_RETRIES + 1)

    for attempt in range(attempts):
        try:
            result = llm.invoke(messages)
            content = result.content if hasattr(result, "content") else str(result)
            if isinstance(content, list):
                content = "\n".join(
                    part.get("text", str(part)) if isinstance(part, dict) else str(part)
                    for part in content
                )
            return str(content).strip(), False, f"{provider}:{model_name}"
        except Exception as exc:
            last_error = exc
            err_msg = str(exc).lower()
            logger.warning("LLM invocation attempt %d failed: %s", attempt + 1, exc)
            if "rate limit" in err_msg or "429" in err_msg or "timeout" in err_msg:
                if attempt < attempts - 1:
                    time.sleep(1.5 * (attempt + 1))
                    continue
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="The AI provider is temporarily busy or timed out. Please wait a moment and try again.",
                )
            break

    raise HTTPException(
        status_code=status.HTTP_502_BAD_GATEWAY,
        detail=f"AI service request failed: {last_error}",
    )


def invoke_llm_json(
    system_prompt: str,
    user_prompt: str,
    temperature: float = 0.2,
) -> Tuple[Optional[Any], bool, str]:
    """Invoke LLM and parse structured JSON response."""
    raw_text, is_demo, model_used = invoke_llm_text(
        system_prompt=system_prompt + "\n\nRespond ONLY with valid JSON. Do not include commentary outside the JSON.",
        user_prompt=user_prompt,
        temperature=temperature,
    )
    if is_demo or raw_text is None:
        return None, True, model_used

    try:
        parsed = extract_json_from_response(raw_text)
        return parsed, False, model_used
    except json.JSONDecodeError as exc:
        logger.error("Failed to parse LLM JSON output: %s | Raw: %s", exc, raw_text[:400])
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The AI returned an unexpected response format. Please click Regenerate to try again.",
        )
