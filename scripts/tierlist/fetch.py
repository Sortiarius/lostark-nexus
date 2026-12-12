"""Fetch raid nDPS stats from lostark.bible for every raid x gate x difficulty in config.json.

Raw responses are cached to data/tierlist/raw/ so build.py can run without re-fetching.
Requests are throttled to about one per second. Re-running skips groups already cached.
"""
import base64
import json
import pathlib
import time
import urllib.error
import urllib.request

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent.parent
CONFIG = json.loads((HERE / "config.json").read_text(encoding="utf-8"))
RAW_DIR = ROOT / "data" / "tierlist" / "raw"
RAW_ALL_DIR = ROOT / "data" / "tierlist" / "raw_all"  # every log, no CP band (popularity)
NO_CP = -1
ENDPOINT = "https://lostark.bible/_app/remote/1ranzqj/raidStatsSearch?payload="
USER_AGENT = "Mozilla/5.0 (compatible; nexus-tierlist/0.1)"
DELAY_SECONDS = 1.0


def b64url(text: str) -> str:
    return base64.urlsafe_b64encode(text.encode()).decode().rstrip("=")


def build_payload(boss: str, difficulty: str, cp_min: int, cp_max: int) -> list:
    # Layout copied from the site's own request; object values index into this array.
    obj = {
        "boss": 2, "difficulty": 3, "dpsType": 4, "filterBy": 5,
        "includeBus": -1, "includeWeird": -1, "isSupport": 6,
        "maxCombatPower": 7, "maxGearScore": -1,
        "minCombatPower": 8, "minGearScore": -1, "patch": 9,
    }
    return [["__skrao", 1], obj, boss, difficulty, CONFIG["dps_type"],
            CONFIG["filter_by"], False, cp_max, cp_min, CONFIG["patch"]]


def fetch_group(boss: str, difficulty: str, cp_min: int, cp_max: int) -> str:
    url = ENDPOINT + b64url(json.dumps(build_payload(boss, difficulty, cp_min, cp_max), separators=(",", ":")))
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=60) as response:
        return json.loads(response.read())["data"]


def slug(text: str) -> str:
    return "".join(c.lower() if c.isalnum() else "-" for c in text).strip("-")


def main(all_logs: bool = False) -> None:
    target = RAW_ALL_DIR if all_logs else RAW_DIR
    target.mkdir(parents=True, exist_ok=True)
    for raid, raid_cfg in CONFIG["raids"].items():
        for gate, boss in raid_cfg["gates"].items():
            for difficulty, group in raid_cfg["groups"].items():
                out = target / f"{slug(raid)}__{slug(gate)}__{slug(difficulty)}.json"
                if out.exists():
                    print(f"cached  {out.name}")
                    continue
                cp_min, cp_max = (NO_CP, NO_CP) if all_logs else (group["cp_min"], group["cp_max"])
                data = fetch_group(boss, difficulty, cp_min, cp_max)
                out.write_text(json.dumps({
                    "raid": raid, "gate": gate, "boss": boss, "difficulty": difficulty,
                    "cp_min": cp_min, "cp_max": cp_max,
                    "patch": CONFIG["patch"], "data": data,
                }), encoding="utf-8")
                print(f"fetched {out.name}")
                time.sleep(DELAY_SECONDS)


if __name__ == "__main__":
    import sys
    main(all_logs="--all" in sys.argv)
