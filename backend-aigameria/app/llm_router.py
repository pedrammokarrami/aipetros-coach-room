"""Unified AI Router: Petros Token Pools (the Aigameria AI pool) primary lane,
zero-cost Local OpenAI-Compatible Gateway second, automatic Gemini API
fallback + strict JSON schema validation.
"""
from __future__ import annotations

import json
import os
import re
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Callable, Iterable

ROOT = Path(__file__).resolve().parent.parent.parent
ENV_CANDIDATES = [
    ROOT / ".env",
    Path(__file__).resolve().parent.parent / ".env",
]

PREFERRED_FREE_MODELS = [
    "deepseek-v4.1-flash-free",
    "kimi-k3",
    "particle-ai/particle-1:free",
    "nvidia/nemotron-3.5-super-vl:free",
    "openrouter/free",
    "kilo-auto/free",
    "liquid/lfm-3-1.7b:free",
    "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
    "recursive/flint-v1.0:free",
    "nvidia/nemotron-3-ultra-550b-a55b:free",
    "nvidia/nemotron-3.5-lightning:free",
    "baidu/ernie-5.5-flash-preview:free",
]

DEFAULT_GEMINI_MODELS = [
    "gemini-2.5-flash",
    "gemini-3-flash-preview",
    "gemini-flash-latest",
]

_MODEL_CACHE_LOCK = threading.Lock()
_MODEL_CACHE: dict[str, Any] = {"models": [], "expires_at": 0.0}
_CODE_FENCE_RX = re.compile(r"^```(?:json)?\s*|\s*```$", re.IGNORECASE | re.MULTILINE)


def load_env_into_os() -> None:
    """Loads .env variables if not already present in os.environ."""
    for env_path in ENV_CANDIDATES:
        if not env_path.exists():
            continue
        for raw in env_path.read_text(encoding="utf-8", errors="ignore").splitlines():
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            k = k.strip()
            v = v.strip().strip('"').strip("'")
            if k and k not in os.environ:
                os.environ[k] = v


def _parse_json_payload(raw_text: str, required_keys: Iterable[str] | None = None) -> dict[str, Any]:
    cleaned = _CODE_FENCE_RX.sub("", raw_text.strip()).strip()
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end > start:
        cleaned = cleaned[start : end + 1]
    parsed = json.loads(cleaned)
    if not isinstance(parsed, dict):
        raise ValueError("LLM response JSON must be an object.")
    if required_keys:
        missing = [k for k in required_keys if k not in parsed]
        if missing:
            raise ValueError(f"LLM response JSON missing required keys: {missing}")
    return parsed


def discover_free_models(
    base_url: str,
    api_key: str,
    *,
    force_refresh: bool = False,
    http_open: Callable[..., Any] = urllib.request.urlopen,
) -> list[str]:
    """Fetches active models from GET /v1/models and orders fastest/preferred first."""
    now = time.time()
    with _MODEL_CACHE_LOCK:
        if not force_refresh and _MODEL_CACHE["models"] and now < _MODEL_CACHE["expires_at"]:
            return list(_MODEL_CACHE["models"])

    discovered: list[str] = []
    try:
        url = f"{base_url.rstrip('/')}/models"
        headers = {"Authorization": f"Bearer {api_key}"} if api_key else {}
        req = urllib.request.Request(url, headers=headers, method="GET")
        with http_open(req, timeout=10) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        discovered = [str(m["id"]) for m in payload.get("data", []) if isinstance(m, dict) and m.get("id")]
    except Exception:
        discovered = []

    ordered: list[str] = []
    discovered_set = set(discovered)
    for m in PREFERRED_FREE_MODELS:
        if not discovered_set or m in discovered_set:
            ordered.append(m)
    for m in discovered:
        if m not in ordered:
            ordered.append(m)

    with _MODEL_CACHE_LOCK:
        _MODEL_CACHE["models"] = list(ordered)
        _MODEL_CACHE["expires_at"] = now + 300.0
    return ordered


def _call_openai_gateway(
    prompt: str,
    *,
    base_url: str,
    api_key: str,
    model: str,
    system_prompt: str,
    temperature: float,
    max_tokens: int,
    timeout: int,
    http_open: Callable[..., Any],
    required_keys: Iterable[str] | None,
) -> dict[str, Any]:
    url = f"{base_url.rstrip('/')}/chat/completions"
    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": prompt},
        ],
        "temperature": temperature,
        "max_tokens": max_tokens,
    }
    headers = {"Content-Type": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers=headers,
        method="POST",
    )
    with http_open(req, timeout=timeout) as resp:
        raw = json.loads(resp.read().decode("utf-8"))
    content = raw["choices"][0]["message"]["content"]
    return _parse_json_payload(content, required_keys=required_keys)


def _call_gemini_json(
    prompt: str,
    *,
    api_key: str,
    models: list[str],
    temperature: float,
    timeout: int,
    http_open: Callable[..., Any],
    required_keys: Iterable[str] | None,
) -> tuple[dict[str, Any], str]:
    last_err: Exception | None = None
    for model in models:
        for attempt in range(2):
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
            payload = {
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {
                    "responseMimeType": "application/json",
                    "temperature": temperature,
                },
            }
            req = urllib.request.Request(
                url,
                data=json.dumps(payload).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            try:
                with http_open(req, timeout=timeout) as resp:
                    raw = json.loads(resp.read().decode("utf-8"))
                text = raw["candidates"][0]["content"]["parts"][0]["text"]
                return _parse_json_payload(text, required_keys=required_keys), model
            except urllib.error.HTTPError as he:
                last_err = he
                if he.code in (429, 503):
                    time.sleep(1.5 * (attempt + 1))
                    continue
                break
            except Exception as exc:
                last_err = exc
                time.sleep(1.0 * (attempt + 1))
    raise RuntimeError(f"Gemini fallback failed: {last_err}")


def generate_json(
    prompt: str,
    *,
    system_prompt: str = "You are a structured gaming knowledge JSON generator. Return valid JSON only.",
    required_keys: Iterable[str] | None = None,
    provider: str = "free-gateway",
    temperature: float = 0.2,
    max_tokens: int = 2400,
    timeout: int = 45,
    max_free_models: int = 6,
    http_open: Callable[..., Any] = urllib.request.urlopen,
) -> dict[str, Any]:
    """Generates validated JSON via Petros Token Pools (Primary) -> Free Gateway -> Gemini."""
    load_env_into_os()
    petros_base = os.environ.get("PETROS_BASE_URL", "").strip().rstrip("/")
    petros_key = os.environ.get("PETROS_API_KEY", "").strip()
    petros_model = os.environ.get("PETROS_MODEL", "petros-auto").strip() or "petros-auto"
    if petros_base.endswith("/chat/completions"):
        petros_base = petros_base[: -len("/chat/completions")]
    elif petros_base and not petros_base.endswith("/v1"):
        petros_base = petros_base + "/v1"
    free_base = os.environ.get("FREE_LLM_BASE_URL", "").strip()
    free_key = os.environ.get("FREE_LLM_API_KEY", "").strip()
    gemini_key = os.environ.get("GEMINI_API_KEY", "").strip()

    errors: list[str] = []

    if provider in ("petros", "free-gateway", "auto") and petros_base and petros_key:
        for attempt in range(2):
            try:
                data = _call_openai_gateway(
                    prompt,
                    base_url=petros_base,
                    api_key=petros_key,
                    model=petros_model,
                    system_prompt=system_prompt,
                    temperature=temperature,
                    max_tokens=max_tokens,
                    timeout=timeout,
                    http_open=http_open,
                    required_keys=required_keys,
                )
                data.setdefault("_llm_meta", {"provider": "petros", "model": petros_model})
                return data
            except urllib.error.HTTPError as he:
                errors.append(f"petros: HTTP {he.code}")
                if he.code in (429, 503) and attempt == 0:
                    time.sleep(0.8)
                    continue
                break
            except Exception as exc:
                errors.append(f"petros: {exc}")
                break

    if provider in ("free-gateway", "auto") and free_base:
        models = discover_free_models(free_base, free_key, http_open=http_open)[:max_free_models]
        for model in models:
            for attempt in range(2):
                try:
                    data = _call_openai_gateway(
                        prompt,
                        base_url=free_base,
                        api_key=free_key,
                        model=model,
                        system_prompt=system_prompt,
                        temperature=temperature,
                        max_tokens=max_tokens,
                        timeout=timeout,
                        http_open=http_open,
                        required_keys=required_keys,
                    )
                    data.setdefault("_llm_meta", {"provider": "free-gateway", "model": model})
                    return data
                except urllib.error.HTTPError as he:
                    errors.append(f"{model}: HTTP {he.code}")
                    if he.code in (429, 503):
                        time.sleep(1.2 * (2 ** attempt))
                        continue
                    break  # 502/404 -> rotate immediately to next active model
                except Exception as exc:
                    errors.append(f"{model}: {exc}")
                    break

    if provider in ("gemini", "free-gateway", "auto") and gemini_key:
        data, used_model = _call_gemini_json(
            prompt,
            api_key=gemini_key,
            models=DEFAULT_GEMINI_MODELS,
            temperature=temperature,
            timeout=timeout,
            http_open=http_open,
            required_keys=required_keys,
        )
        data.setdefault("_llm_meta", {"provider": "gemini", "model": used_model})
        return data

    raise RuntimeError(
        "All LLM providers failed or are unconfigured. "
        + ("Errors: " + "; ".join(errors[:6]) if errors else "No PETROS_BASE_URL, FREE_LLM_BASE_URL or GEMINI_API_KEY set.")
    )
