#!/usr/bin/env python3
"""Generate compact spots and tide stations JSON for the Cloudflare Worker."""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LOCATIONS = ROOT / "data" / "fishing_locations.json"
TIDE_STATIONS = ROOT / "data" / "linz_daily_tide_stations.json"
OUT = ROOT / "server" / "fishial-proxy" / "src" / "spots-data.json"


def main() -> None:
    locs = json.loads(LOCATIONS.read_text(encoding="utf-8"))
    tides = json.loads(TIDE_STATIONS.read_text(encoding="utf-8"))

    spots = []
    for item in locs.get("locations", []):
        spots.append({
            "id": item["id"],
            "name": item["name"],
            "area": item["area"],
            "lat": round(float(item["latitude"]), 5),
            "lon": round(float(item["longitude"]), 5),
            "boat": bool(item["boat"]),
        })

    stations = []
    for item in tides.get("stations", []):
        stations.append({
            "name": item["name"],
            "csv_name": item.get("csv_name") or item["name"],
            "lat": round(float(item["latitude"]), 5),
            "lon": round(float(item["longitude"]), 5),
            "url": item["linz_2026_csv_url"],
        })

    payload = {"spots": spots, "stations": stations}
    OUT.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Wrote {len(spots)} spots and {len(stations)} stations to {OUT.relative_to(ROOT)} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
