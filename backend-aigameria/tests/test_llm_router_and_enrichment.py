import io
import json
import sqlite3
import urllib.error
from pathlib import Path

import pytest

from app import db, enrichment_worker, llm_router


class _FakeResponse:
    def __init__(self, payload: dict):
        self._raw = json.dumps(payload).encode("utf-8")

    def read(self) -> bytes:
        return self._raw

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False


@pytest.fixture(autouse=True)
def _no_petros_env(monkeypatch):
    monkeypatch.setattr(llm_router, "load_env_into_os", lambda: None)
    for name in ("PETROS_BASE_URL", "PETROS_API_KEY", "PETROS_MODEL"):
        monkeypatch.delenv(name, raising=False)


def test_llm_router_prefers_petros_pool(monkeypatch):
    monkeypatch.setenv("PETROS_BASE_URL", "http://127.0.0.1:8099")
    monkeypatch.setenv("PETROS_API_KEY", "pk_live_test")
    monkeypatch.setenv("FREE_LLM_BASE_URL", "http://127.0.0.1:18900/v1")
    monkeypatch.setenv("FREE_LLM_API_KEY", "test-token")
    monkeypatch.setenv("GEMINI_API_KEY", "fake-gemini-key")

    calls: list[tuple[str, dict]] = []

    def fake_open(req, timeout=10):
        url = req.full_url
        body = json.loads(req.data.decode("utf-8")) if req.data else {}
        calls.append((url, body))
        return _FakeResponse(
            {"choices": [{"message": {"content": '{"records":[{"layer":"tactics","title":"Petros","body":"ok"}]}'}}]}
        )

    res = llm_router.generate_json("Test prompt", required_keys=["records"], http_open=fake_open)
    assert res["records"][0]["title"] == "Petros"
    assert res["_llm_meta"]["provider"] == "petros"
    assert res["_llm_meta"]["model"] == "petros-auto"
    assert calls[0][0] == "http://127.0.0.1:8099/v1/chat/completions"
    assert calls[0][1]["model"] == "petros-auto"
    assert len(calls) == 1


def test_llm_router_primary_free_gateway_and_fallback(monkeypatch):
    monkeypatch.setenv("FREE_LLM_BASE_URL", "http://127.0.0.1:18900/v1")
    monkeypatch.setenv("FREE_LLM_API_KEY", "test-token")
    monkeypatch.setenv("GEMINI_API_KEY", "fake-gemini-key")
    llm_router._MODEL_CACHE["models"] = []
    llm_router._MODEL_CACHE["expires_at"] = 0.0

    calls: list[str] = []

    def fake_open(req, timeout=10):
        url = req.full_url
        calls.append(url)
        if url.endswith("/models"):
            return _FakeResponse({"data": [{"id": "deepseek-v4.1-flash-free"}, {"id": "particle-ai/particle-1:free"}]})
        body = json.loads(req.data.decode("utf-8"))
        if body.get("model") == "deepseek-v4.1-flash-free":
            raise urllib.error.HTTPError(url, 502, "Bad Gateway", {}, io.BytesIO(b""))
        return _FakeResponse({"choices": [{"message": {"content": '{"records":[{"layer":"tactics","title":"Mid Smoke","body":"Throw from T spawn."}]}'}}]})

    res = llm_router.generate_json("Test prompt", required_keys=["records"], http_open=fake_open)
    assert res["records"][0]["title"] == "Mid Smoke"
    assert res["_llm_meta"]["provider"] == "free-gateway"
    assert res["_llm_meta"]["model"] == "particle-ai/particle-1:free"
    assert not any("generativelanguage.googleapis.com" in u for u in calls)


def test_llm_router_secondary_gemini_fallback(monkeypatch):
    monkeypatch.setenv("FREE_LLM_BASE_URL", "http://127.0.0.1:18900/v1")
    monkeypatch.setenv("FREE_LLM_API_KEY", "test-token")
    monkeypatch.setenv("GEMINI_API_KEY", "fake-gemini-key")
    llm_router._MODEL_CACHE["models"] = ["particle-ai/particle-1:free"]
    llm_router._MODEL_CACHE["expires_at"] = 9e12

    def fake_open(req, timeout=10):
        url = req.full_url
        if "127.0.0.1" in url:
            raise urllib.error.HTTPError(url, 502, "Bad Gateway", {}, io.BytesIO(b""))
        return _FakeResponse({"candidates": [{"content": {"parts": [{"text": '{"ok": true}'}]}}]})

    res = llm_router.generate_json("Fallback test", required_keys=["ok"], http_open=fake_open)
    assert res["ok"] is True
    assert res["_llm_meta"]["provider"] == "gemini"


def test_enrichment_worker_dedup_isolation_and_sqlite_upsert(tmp_path, monkeypatch):
    test_db = tmp_path / "test_enrich.sqlite"
    conn = sqlite3.connect(str(test_db), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.executescript(db.SCHEMA)
    monkeypatch.setattr(db, "get_db", lambda: conn)

    def fake_gen(*_args, **_kwargs):
        return {
            "records": [
                {"layer": "tactics", "title": "Real Madrid 4-3-3 Press", "body": "Football spam"},
                {"layer": "tactics", "title": "Mirage Window Smoke", "body": "Aim at antenna and jumpthrow."},
            ]
        }

    worker = enrichment_worker.EnrichmentWorker(rate_limit_seconds=0.0, generate_fn=fake_gen)
    assert worker.enqueue_missing_topic("mirage window smoke", game_id="cs2", start_worker=False) is True
    # Deduplicated repeat must return False
    assert worker.enqueue_missing_topic("mirage window smoke", game_id="cs2", start_worker=False) is False

    inserted = worker.process_item({"query": "mirage window smoke", "game_id": "cs2", "realm": "shooter", "lang": "en"})
    assert inserted == 1  # Football item blocked by isolation.assert_isolated!
    rows = conn.execute("SELECT title, source FROM training_records WHERE game_id = 'cs2'").fetchall()
    assert len(rows) == 1
    assert rows[0]["title"] == "Mirage Window Smoke"
    assert rows[0]["source"] == "free_gateway_enrichment"
    conn.close()
