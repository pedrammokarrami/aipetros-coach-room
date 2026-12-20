"""The game catalog's platform list and its duplicate merge.

Run from backend-aigameria:  pytest -q tests/test_catalog_integrity.py
"""
from __future__ import annotations

import json
from pathlib import Path

import pytest

from app import catalog_integrity, config
from app import db as db_mod

FIXTURE = Path(__file__).parent / "fixtures" / "games-api.json"
CONSOLE_TOKENS = {
    "ps1", "ps2", "ps3", "ps4", "ps5", "psp", "psvita",
    "xbox", "xbox360", "xboxone", "xboxseries",
    "sg1000", "mastersystem", "genesis", "megadrive", "gamegear", "segacd", "sega32x", "saturn", "dreamcast",
    "nes", "snes", "n64", "gamecube", "wii", "wiiu", "switch", "switch2",
    "gameboy", "gbc", "gba", "ds", "3ds",
    "atari2600", "atari5200", "atari7800", "lynx", "jaguar",
    "steam", "steambigpicture", "steamdeck", "pcdesktop", "gog", "epicgames",
    "pcengine", "turbografx16", "neogeo", "neogeopocket", "c64", "amiga", "msx", "3do", "wonderswan",
}
KNOWN_TOKENS = CONSOLE_TOKENS | {"pc", "ios", "android"}


def _platforms_of(game: dict) -> list[str]:
    return catalog_integrity.PLATFORMS.get(catalog_integrity.CANONICAL_IDS.get(game["game_id"], game["game_id"]), [])


def _seed_game(db, game_id: str, platforms: list[str]) -> None:
    db.execute(
        "INSERT INTO games (game_id, name_en, name_fa, realm, genre, platforms, is_football, "
        "rating_label_en, rating_value, stat_one_label_en, stat_one_value, stat_two_label_en, "
        "stat_two_value, accent_color) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        (game_id, game_id, game_id, "story", "story", json.dumps(platforms), 0,
         "RATING", 70, "Skill", 70, "Awareness", 65, "#64748b"),
    )


def test_the_table_holds_only_real_platform_tokens():
    assert catalog_integrity.PLATFORMS, "the platform table is not empty"
    for game_id, platforms in catalog_integrity.PLATFORMS.items():
        assert platforms, f"{game_id} is on no platform"
        for token in platforms:
            assert token in KNOWN_TOKENS, f"{game_id} names an unknown platform {token}"
        assert len(set(platforms)) == len(platforms), f"{game_id} repeats a platform"


def test_every_live_game_has_its_own_platforms():
    live = json.loads(FIXTURE.read_text(encoding="utf-8"))
    rows = live["data"]["games"]
    assert len(rows) == 200
    canonical = sorted({catalog_integrity.CANONICAL_IDS.get(row["game_id"], row["game_id"]) for row in rows})
    assert len(canonical) == 194
    for game_id in canonical:
        assert game_id in catalog_integrity.PLATFORMS, f"{game_id} has no entry in the platform table"
    assert sorted(catalog_integrity.PLATFORMS) == canonical


def test_a_platform_exclusive_game_is_on_its_own_console_only():
    assert _platforms_of({"game_id": "bloodborne"}) == ["ps4"]
    gran = _platforms_of({"game_id": "gran-turismo-7"})
    assert set(gran) == {"ps4", "ps5"}
    assert "pc" not in gran and "xbox" not in gran
    kart = _platforms_of({"game_id": "mario-kart-8"})
    assert set(kart) == {"switch", "switch2"}
    for game_id in ("halo-infinite", "starfield", "avowed"):
        on = _platforms_of({"game_id": game_id})
        assert "ps5" not in on, f"{game_id} is not on PS5"
        assert "xboxseries" in on, f"{game_id} is on Xbox Series"
    vrchat = _platforms_of({"game_id": "vrchat"})
    assert "ps5" not in vrchat and "xboxseries" not in vrchat
    assert "ios" in vrchat
    assert "ps5" in _platforms_of({"game_id": "black-desert-online"})
    assert "xboxseries" in _platforms_of({"game_id": "black-desert-online"})
    assert "pc" in _platforms_of({"game_id": "ghost-of-tsushima"})
    assert "ps5" in _platforms_of({"game_id": "ghost-of-tsushima"})
    assert _platforms_of({"game_id": "dota2"}) == ["pc"]


def test_xbox_consoles_and_mobile_keep_their_own_platforms():
    # The original Xbox, 360, One and Series are four separate tokens; no game
    # in the table is on the original Xbox without a release there.
    for game_id, platforms in catalog_integrity.PLATFORMS.items():
        assert "xbox360" not in platforms or "xbox" not in platforms, f"{game_id} names both Xbox and Xbox 360"
        assert not set(platforms) == {"pc", "ps5", "xbox"}, f"{game_id} still carries the old blanket list"
    mobile_only = [g for g, p in catalog_integrity.PLATFORMS.items() if set(p) <= {"ios", "android"}]
    assert len(mobile_only) == 12
    assert sorted(mobile_only) == sorted([
        "brawl-stars", "clash-of-clans", "clash-royale", "cod-mobile", "free-fire", "honor-of-kings",
        "mlbb", "pubg-mobile", "standoff-2", "valorant-mobile", "wild-rift", "wz-mobile",
    ])
    for game_id in mobile_only:
        assert not (set(catalog_integrity.PLATFORMS[game_id]) & CONSOLE_TOKENS), f"{game_id} is in no console"


@pytest.fixture()
def db(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "DB_PATH", str(tmp_path / "catalog.sqlite"))
    db_mod.reset_db()
    db_mod.init_db()
    yield db_mod.get_db()
    db_mod.reset_db()


def test_reconcile_merges_duplicates_and_writes_the_real_platforms(db):
    _seed_game(db, "dota-2", ["pc", "ps5", "xbox"])
    _seed_game(db, "dota2", ["pc"])
    _seed_game(db, "crusader-kings-iii", ["pc", "ps5", "xbox"])
    _seed_game(db, "crusader-kings-3", ["pc", "ps5", "xbox"])
    _seed_game(db, "bloodborne", ["pc", "ps5", "xbox"])
    _seed_game(db, "kingdom-come-2", ["pc", "ps5", "xbox"])
    db.execute(
        "INSERT INTO topics (dedupe_key, game_id, topic_id, label_en, label_fa, headline_en, headline_fa, "
        "tips_en, tips_fa, video_url, poster_url, stage_mode, stage_title, stage_subtitle, stage_markers, updated_at) "
        "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        ("kingdom-come-2::sword", "kingdom-come-2", "sword", "Sword", "Sword", "H", "H",
         "[]", "[]", "https://x/v.mp4", "https://x/p.jpg", "map", "T", "S", "[]", "2026-01-01T00:00:00Z"),
    )
    db.commit()

    first = catalog_integrity.reconcile(db)
    ids = {row["game_id"] for row in db.execute("SELECT game_id FROM games").fetchall()}
    assert "dota-2" not in ids and "dota2" in ids
    assert "crusader-kings-iii" not in ids and "crusader-kings-3" in ids
    # The alias row is renamed to its canonical id, keeping the game.
    assert "kingdom-come-2" not in ids and "kingdom-come-deliverance-2" in ids
    assert first["merged"] == 2 and first["renamed"] == 1

    stored = {
        row["game_id"]: json.loads(row["platforms"])
        for row in db.execute("SELECT game_id, platforms FROM games").fetchall()
    }
    assert stored["bloodborne"] == ["ps4"]
    assert stored["crusader-kings-3"] == ["pc", "ps5", "xboxseries"]
    assert stored["kingdom-come-deliverance-2"] == ["pc", "ps5", "xboxseries"]
    assert stored["dota2"] == ["pc"]

    moved = db.execute("SELECT game_id FROM topics WHERE dedupe_key = ?", ("kingdom-come-deliverance-2::sword",)).fetchone()
    assert moved is not None and moved["game_id"] == "kingdom-come-deliverance-2"

    # Idempotent: a second pass changes nothing.
    second = catalog_integrity.reconcile(db)
    assert sum(second.values()) == 0
