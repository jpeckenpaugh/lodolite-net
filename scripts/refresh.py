#!/usr/bin/env python3
"""Refresh data/crates.json from crates.io, preserving manual family assignments.

New crates are added with family "unfiled" so they still appear on the site.
Assign them a family in data/crates.json (or they stay under "Unfiled"), then
run scripts/build.py to regenerate index.html.

Usage:
    python3 scripts/refresh.py
    python3 scripts/refresh.py --build
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
USER_ID = 452444
API = "https://crates.io/api/v1/crates"
HEADERS = {
    "User-Agent": "lodolite.net crate index (https://lodolite.net)",
    "Accept": "application/json",
}


def fetch_all() -> list[dict]:
    crates: list[dict] = []
    page = 1
    while True:
        url = f"{API}?user_id={USER_ID}&per_page=100&page={page}"
        request = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(request, timeout=30) as response:
            payload = json.load(response)
        crates.extend(payload.get("crates", []))
        if not payload.get("meta", {}).get("next_page"):
            break
        page += 1
    return crates


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--build", action="store_true", help="run scripts/build.py after refreshing")
    args = parser.parse_args()

    crates_path = DATA / "crates.json"
    families_path = DATA / "families.json"

    current = json.loads(crates_path.read_text())
    families = json.loads(families_path.read_text())["families"]
    family_ids = {family["id"] for family in families}

    current_by_name = {crate["name"]: crate for crate in current["crates"]}
    current_order = [crate["name"] for crate in current["crates"]]

    api_by_name = {}
    for crate in fetch_all():
        api_by_name[crate["name"]] = crate

    added = sorted(name for name in api_by_name if name not in current_by_name)
    removed = sorted(name for name in current_order if name not in api_by_name)

    updated: list[dict] = []
    for name in current_order:
        entry = dict(current_by_name[name])
        crate = api_by_name.get(name)
        if crate:
            entry.update(
                {
                    "version": crate.get("max_version"),
                    "description": crate.get("description"),
                    "repository": crate.get("repository"),
                    "homepage": crate.get("homepage"),
                    "published": (crate.get("created_at") or "")[:10],
                }
            )
        else:
            entry["missing"] = True
        updated.append(entry)

    for name in added:
        crate = api_by_name[name]
        updated.append(
            {
                "name": name,
                "version": crate.get("max_version"),
                "description": crate.get("description"),
                "family": "unfiled",
                "repository": crate.get("repository"),
                "homepage": crate.get("homepage"),
                "published": (crate.get("created_at") or "")[:10],
                "note": "new",
            }
        )

    unknown_families = sorted(
        {crate.get("family") for crate in updated} - family_ids - {None, "unfiled"}
    )

    current["generated_at"] = (
        datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    )
    current["crates"] = updated
    crates_path.write_text(json.dumps(current, indent=2, ensure_ascii=False) + "\n")

    print(f"refreshed {len(updated)} crates from crates.io")
    if added:
        print(f"new crates ({len(added)}): {', '.join(added)}")
        print("  → they render under “Unfiled”; assign a family in data/crates.json")
    if removed:
        print(f"not returned by crates.io ({len(removed)}): {', '.join(removed)}", file=sys.stderr)
        print("  → kept in the data with missing=true", file=sys.stderr)
    if unknown_families:
        print(f"unknown family ids: {', '.join(unknown_families)}", file=sys.stderr)

    if args.build:
        subprocess.run([sys.executable, str(ROOT / "scripts" / "build.py")], check=True)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
