"""The game catalog's own platform list, one record per game.

The server's rows carried almost the same platform list for every game
(["pc", "ps5", "xbox"]), so a console's store showed games that never shipped
on it and the platform a game is really on was lost. This module is the one
source of that metadata for the API:

- PLATFORMS: a game's native platforms, by its canonical game_id. A console
  token means the game shipped on that console, never that it runs there by
  backward compatibility. The original Xbox, Xbox 360, Xbox One and Xbox
  Series are four separate tokens, mobile (ios, android) belongs to no console,
  and Switch 2 holds only the games released for it.
- CANONICAL_IDS: a game the server stored under two ids is one game, under
  the id whose record carries its own data (Dota 2 keeps its MOBA record).
- reconcile(): an idempotent pass run at startup that merges the duplicate
  rows into their canonical id and writes the platforms above onto the rows.

Nothing here invents a game: a game the table does not know keeps its own
platform list, and a console with no games stays honestly empty.
"""
from __future__ import annotations

import json
from typing import Any

PC = ["pc"]
MOBILE = ["ios", "android"]

# The id one game is known by when the server stored it under several.
CANONICAL_IDS: dict[str, str] = {
    "dota-2": "dota2",
    "crusader-kings-iii": "crusader-kings-3",
    "hearts-of-iron-iv": "hearts-of-iron-4",
    "kingdom-come-2": "kingdom-come-deliverance-2",
    "kingdom-come-deliverance-ii": "kingdom-come-deliverance-2",
    "total-war-warhammer-iii": "total-war-warhammer-3",
}

# The genres and realms a row carried wrongly, and what they are.
GENRE_FIX: dict[str, tuple[str, str]] = {
    "rocket-league": ("sports", "sports_court"),
}

# A game's native platforms, by its canonical game_id.
PLATFORMS: dict[str, list[str]] = {
    "7-days-to-die": ["pc", "ps4", "xboxone"],
    "age-of-empires-4": PC,
    "alan-wake-2": ["pc", "ps5", "xboxseries"],
    "among-us": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch", "ios", "android"],
    "apex": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch"],
    "arena-breakout-infinite": PC,
    "ark": ["pc", "ps5", "xboxseries"],
    "ark-survival-evolved": ["pc", "ps4", "xboxone", "switch"],
    "armored-core-6": ["pc", "ps5", "xboxseries"],
    "assassins-creed": ["pc", "ps3", "xbox360"],
    "assetto-corsa": ["pc", "ps4", "ps5", "xboxone", "xboxseries"],
    "avowed": ["pc", "xboxseries"],
    "balatro": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch", "ios", "android"],
    "baldur-s-gate-3": ["pc", "ps5", "xboxseries"],
    "battlefield-2042": ["pc", "ps4", "ps5", "xboxone", "xboxseries"],
    "battlefield-6": ["pc", "ps5", "xboxseries"],
    "beamng-drive": PC,
    "black-desert-online": ["pc", "ps5", "xboxseries"],
    "black-myth-wukong": ["pc", "ps5", "xboxseries"],
    "bloodborne": ["ps4"],
    "bongo-cat": PC,
    "borderlands-3": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch"],
    "brawl-stars": MOBILE,
    "brotato": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch", "ios", "android"],
    "chess": ["pc", "ios", "android"],
    "cities-skylines-2": ["pc", "ps5", "xboxseries"],
    "civilization-7": ["pc", "ps5", "xboxseries", "switch"],
    "clash-of-clans": MOBILE,
    "clash-royale": MOBILE,
    "cod": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "ios", "android"],
    "cod-mobile": MOBILE,
    "crimson-desert": ["pc", "ps5", "xboxseries"],
    "crusader-kings-3": ["pc", "ps5", "xboxseries"],
    "cs2": PC,
    "cyberpunk": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch2"],
    "dark-souls-3": ["pc", "ps4", "xboxone"],
    "dayz": ["pc", "ps4", "xboxone", "xboxseries"],
    "dead-by-daylight": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch", "ios", "android"],
    "dead-space": ["pc", "ps5", "xboxseries"],
    "deadlock": PC,
    "death-stranding": ["pc", "ps4", "ps5"],
    "delta-force": ["pc", "ps5", "xboxseries"],
    "demons-souls": ["ps5"],
    "destiny-2": ["pc", "ps4", "ps5", "xboxone", "xboxseries"],
    "diablo-4": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch"],
    "don-t-starve-together": ["pc", "ps4", "xboxone", "switch"],
    "dota2": PC,
    "dragon-age-the-veilguard": ["pc", "ps5", "xboxseries"],
    "dragon-ball-sparking-zero": ["pc", "ps5", "xboxseries"],
    "dune-awakening": PC,
    "ea-fc-25": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch"],
    "ea-fc-26": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch", "switch2"],
    "efootball": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "ios", "android"],
    "elden-ring": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch2"],
    "enshrouded": ["pc", "ps5", "xboxseries"],
    "escape-from-tarkov": PC,
    "eternal-return": PC,
    "f1-24": ["pc", "ps4", "ps5", "xboxone", "xboxseries"],
    "f1-25": ["pc", "ps5", "xboxseries"],
    "factorio": ["pc", "switch"],
    "fall-guys": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch"],
    "fallout-4": ["pc", "ps4", "xboxone"],
    "farming-simulator-25": ["pc", "ps5", "xboxseries", "switch", "switch2"],
    "fc27": ["pc", "ps5", "xboxseries", "switch", "switch2"],
    "fifa": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch"],
    "final-fantasy-vii-rebirth": ["pc", "ps5"],
    "final-fantasy-xiv-online": ["pc", "ps4", "ps5", "xboxseries"],
    "fortnite": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch", "switch2", "ios", "android"],
    "forza-horizon-5": ["pc", "ps5", "xboxone", "xboxseries"],
    "forza-horizon-6": ["pc", "ps5", "xboxseries"],
    "fragpunk": ["pc", "ps5", "xboxseries"],
    "free-fire": MOBILE,
    "garry-s-mod": PC,
    "genshin": ["pc", "ps4", "ps5", "xboxseries", "ios", "android"],
    "geometry-dash": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch", "ios", "android"],
    "ghost-of-tsushima": ["pc", "ps4", "ps5"],
    "god-of-war": ["pc", "ps4", "ps5"],
    "gran-turismo-7": ["ps4", "ps5"],
    "gta-v": ["pc", "ps3", "ps4", "ps5", "xbox360", "xboxone", "xboxseries"],
    "gta-vi": ["ps5", "xboxseries"],
    "guilty-gear-strive": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch"],
    "hades-2": ["pc", "ps5", "xboxseries", "switch", "switch2"],
    "halo-infinite": ["pc", "xboxone", "xboxseries"],
    "hearthstone": ["pc", "ios", "android"],
    "hearts-of-iron-4": ["pc", "ps5", "xboxseries"],
    "helldivers-2": ["pc", "ps5", "xboxseries"],
    "hogwarts-legacy": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch", "switch2"],
    "hollow-knight": ["pc", "ps4", "xboxone", "switch"],
    "honkai-star-rail": ["pc", "ps5", "ios", "android"],
    "honor-of-kings": MOBILE,
    "horizon-forbidden-west": ["pc", "ps4", "ps5"],
    "hunt-showdown": ["pc", "ps5", "xboxseries"],
    "it-takes-two": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch", "switch2"],
    "kingdom-come-deliverance-2": ["pc", "ps5", "xboxseries"],
    "left-4-dead-2": ["pc", "xbox360"],
    "lethal-company": PC,
    "lies-of-p": ["pc", "ps4", "ps5", "xboxone", "xboxseries"],
    "like-a-dragon-infinite-wealth": ["pc", "ps4", "ps5", "xboxone", "xboxseries"],
    "limbus-company": ["pc", "ios", "android"],
    "lol": PC,
    "madden-nfl-25": ["pc", "ps4", "ps5", "xboxone", "xboxseries"],
    "magic-arena": ["pc", "ios", "android"],
    "maplestory": PC,
    "mario-kart-8": ["switch", "switch2"],
    "marvel-rivals": ["pc", "ps5", "xboxseries"],
    "metaphor-refantazio": ["pc", "ps4", "ps5", "xboxseries"],
    "minecraft": ["pc", "ps3", "ps4", "ps5", "xbox360", "xboxone", "xboxseries", "switch", "switch2", "psvita", "wiiu", "3ds", "ios", "android"],
    "mlb": ["ps4", "ps5", "xboxone", "xboxseries", "switch"],
    "mlbb": MOBILE,
    "monster-hunter-wilds": ["pc", "ps5", "xboxseries"],
    "monster-hunter-world": ["pc", "ps4", "xboxone"],
    "mortal-kombat-1": ["pc", "ps5", "xboxseries", "switch"],
    "naraka-bladepoint": ["pc", "ps5", "xboxseries"],
    "nba2k": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch", "switch2", "ios", "android"],
    "need-for-speed-unbound": ["pc", "ps5", "xboxseries"],
    "nhl-25": ["ps4", "ps5", "xboxone", "xboxseries"],
    "no-mans-sky": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch", "switch2"],
    "old-school-runescape": ["pc", "ios", "android"],
    "once-human": ["pc", "ps5", "xboxseries"],
    "overwatch-2": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch", "switch2"],
    "oxygen-not-included": PC,
    "palworld": ["pc", "ps5", "xboxone", "xboxseries"],
    "path-of-exile": ["pc", "xboxone"],
    "path-of-exile-2": ["pc", "ps5", "xboxseries"],
    "payday-2": ["pc", "ps3", "ps4", "xbox360", "xboxone", "switch"],
    "payday-3": ["pc", "ps5", "xboxseries"],
    "peak": PC,
    "persona-3-reload": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch2"],
    "pga-tour-2k23": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch"],
    "phantom-blade-zero": ["pc", "ps5"],
    "phasmophobia": ["pc", "ps5", "xboxseries"],
    "pokemon-unite": ["switch", "ios", "android"],
    "project-zomboid": PC,
    "pubg": ["pc", "ps4", "ps5", "xboxone", "xboxseries"],
    "pubg-mobile": MOBILE,
    "r-e-p-o": PC,
    "rainbow-six-siege": ["pc", "ps4", "ps5", "xboxone", "xboxseries"],
    "red-dead": ["pc", "ps4", "xboxone"],
    "resident-evil-4": ["pc", "ps4", "ps5", "xboxseries", "ios", "switch2"],
    "rimworld": ["pc", "ps4", "xboxone"],
    "roblox": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch", "ios", "android"],
    "rocket-league": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch"],
    "rust": ["pc", "ps4", "ps5", "xboxone", "xboxseries"],
    "satisfactory": ["pc", "ps5", "xboxseries"],
    "sea-of-thieves": ["pc", "ps5", "xboxone", "xboxseries"],
    "sekiro": ["pc", "ps4", "xboxone"],
    "sid-meier-s-civilization-vi": ["pc", "ps4", "xboxone", "switch", "ios", "android"],
    "sifu": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch"],
    "silent-hill-2": ["pc", "ps5", "xboxseries"],
    "sims-4": ["pc", "ps4", "xboxone", "ios", "android"],
    "skyrim": ["pc", "ps3", "ps4", "ps5", "xbox360", "xboxone", "xboxseries", "switch", "switch2"],
    "slay-the-spire": ["pc", "ps4", "xboxone", "switch", "ios", "android"],
    "slay-the-spire-2": ["pc", "ps5", "xboxseries", "switch"],
    "smash-bros-ultimate": ["switch"],
    "spider-man-2": ["pc", "ps5"],
    "stalker-2": ["pc", "ps5", "xboxseries"],
    "standoff-2": MOBILE,
    "starcraft": PC,
    "stardew-valley": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch", "switch2", "ios", "android"],
    "starfield": ["pc", "xboxseries"],
    "stellaris": ["pc", "ps5", "xboxseries"],
    "street-fighter-6": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch2"],
    "subnautica": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch"],
    "team-fortress-2": PC,
    "teamfight-tactics": ["pc", "ios", "android"],
    "tekken-8": ["pc", "ps5", "xboxseries"],
    "terraria": ["pc", "ps3", "ps4", "ps5", "psvita", "xbox360", "xboxone", "xboxseries", "switch", "3ds", "wiiu", "ios", "android"],
    "the-binding-of-isaac-rebirth": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch", "ios"],
    "the-crew-motorfest": ["pc", "ps4", "ps5", "xboxone", "xboxseries"],
    "the-finals": ["pc", "ps5", "xboxseries"],
    "the-isle": PC,
    "the-last-of-us-2": ["pc", "ps4", "ps5"],
    "the-witcher-3": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch", "switch2"],
    "titanfall-2": ["pc", "ps4", "xboxone"],
    "total-war-warhammer-3": ["pc", "ps5", "xboxseries"],
    "uncharted-4": ["pc", "ps4", "ps5"],
    "valheim": ["pc", "ps5", "xboxone", "xboxseries"],
    "valorant": ["pc", "ps5", "xboxseries"],
    "valorant-mobile": MOBILE,
    "vrchat": ["pc", "ios", "android"],
    "war-thunder": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "ios", "android"],
    "wardogs": PC,
    "warframe": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch", "ios", "android"],
    "warzone": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "ios", "android"],
    "where-winds-meet": ["pc", "ps5", "xboxseries", "ios", "android"],
    "wild-rift": MOBILE,
    "world-of-tanks": ["pc", "ps4", "ps5", "xboxone", "xboxseries"],
    "world-of-warcraft": PC,
    "world-of-warships": ["pc", "ps4", "ps5", "xboxone", "xboxseries"],
    "wuthering-waves": ["pc", "ps5", "xboxseries", "ios", "android"],
    "wwe-2k24": ["pc", "ps4", "ps5", "xboxone", "xboxseries"],
    "wz-mobile": MOBILE,
    "yu-gi-oh-master-duel": ["pc", "ps4", "ps5", "xboxone", "xboxseries", "switch", "ios", "android"],
    "zenless-zone-zero": ["pc", "ps5", "xboxseries", "ios", "android"],
}


def _move_children(db: Any, alias: str, canonical: str) -> None:
    """Move a duplicate row's topics, combos and streams to its canonical id."""
    for table, id_column in (("topics", "topic_id"), ("combo_moves", "skill_id")):
        rows = db.execute(
            f"SELECT dedupe_key, {id_column} AS child_id FROM {table} WHERE game_id = ?", (alias,)
        ).fetchall()
        for row in rows:
            new_key = f"{canonical}::{row['child_id']}"
            taken = db.execute(f"SELECT 1 FROM {table} WHERE dedupe_key = ?", (new_key,)).fetchone()
            if taken:
                db.execute(f"DELETE FROM {table} WHERE dedupe_key = ?", (row["dedupe_key"],))
            else:
                db.execute(
                    f"UPDATE {table} SET dedupe_key = ?, game_id = ? WHERE dedupe_key = ?",
                    (new_key, canonical, row["dedupe_key"]),
                )
    db.execute("UPDATE stream_cache SET game_id = ? WHERE game_id = ?", (canonical, alias))


def reconcile(db: Any) -> dict[str, int]:
    """One game is one game, and every game is on its own platforms.

    Idempotent: a second run changes nothing. Returns the counters of what
    changed, so a test or a log can prove the pass ran.
    """
    changed = {"renamed": 0, "merged": 0, "platforms": 0, "genres": 0}
    for alias, canonical in CANONICAL_IDS.items():
        alias_row = db.execute("SELECT 1 FROM games WHERE game_id = ?", (alias,)).fetchone()
        if not alias_row:
            continue
        canonical_row = db.execute("SELECT 1 FROM games WHERE game_id = ?", (canonical,)).fetchone()
        if canonical_row:
            _move_children(db, alias, canonical)
            db.execute("DELETE FROM games WHERE game_id = ?", (alias,))
            changed["merged"] += 1
        else:
            db.execute("UPDATE games SET game_id = ? WHERE game_id = ?", (canonical, alias))
            _move_children(db, alias, canonical)
            changed["renamed"] += 1
    for game_id, platforms in PLATFORMS.items():
        row = db.execute("SELECT platforms FROM games WHERE game_id = ?", (game_id,)).fetchone()
        if not row:
            continue
        payload = json.dumps(platforms)
        if row["platforms"] != payload:
            db.execute("UPDATE games SET platforms = ? WHERE game_id = ?", (payload, game_id))
            changed["platforms"] += 1
    for game_id, (genre, realm) in GENRE_FIX.items():
        row = db.execute("SELECT genre, realm FROM games WHERE game_id = ?", (game_id,)).fetchone()
        if not row:
            continue
        if row["genre"] != genre or row["realm"] != realm:
            db.execute("UPDATE games SET genre = ?, realm = ? WHERE game_id = ?", (genre, realm, game_id))
            changed["genres"] += 1
    db.commit()
    return changed
