#!/usr/bin/env python3
"""Build the static Lodolite crate index.

Reads data/families.json + data/crates.json and writes a single index.html.
No third-party dependencies, no runtime API calls.

Usage:
    python3 scripts/build.py
"""

from __future__ import annotations

import html
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
OUT = ROOT / "index.html"

COPY_ICON = """<svg class="icon icon-copy" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>"""
CHECK_ICON = """<svg class="icon icon-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4.5 4.5L19 7"/></svg>"""
MARK = """<svg class="mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M12 2.6 20 7v10l-8 4.4L4 17V7z"/><path d="M4 7l8 4.4L20 7M12 11.4v10M8 4.8l4 6.6 4-6.6" opacity=".55" stroke-width="1.05"/></svg>"""
SEARCH_ICON = """<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.4"/><path d="m16 16 4.6 4.6"/></svg>"""


def esc(value: object) -> str:
    return html.escape("" if value is None else str(value), quote=True)


def pretty_date(value: str) -> str:
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return value
    return f"{dt.day} {dt:%b %Y}"


def iso_date(value: str) -> str:
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00")).date().isoformat()
    except ValueError:
        return value


def crate_row(crate: dict, family_label: str) -> str:
    name = crate["name"]
    desc = crate.get("description") or ""
    version = crate.get("version") or ""
    repo = crate.get("repository")
    homepage = crate.get("homepage")
    note = crate.get("note")
    search = " ".join(
        [name, desc, str(crate.get("family") or ""), family_label, note or ""]
    ).lower()

    links = [
        f'<a href="https://docs.rs/{esc(name)}">docs.rs <span class="ext" aria-hidden="true">↗</span></a>',
    ]
    if repo:
        links.append(
            f'<a href="{esc(repo)}">repository <span class="ext" aria-hidden="true">↗</span></a>'
        )
    links.append(
        f'<a href="https://crates.io/crates/{esc(name)}">crates.io <span class="ext" aria-hidden="true">↗</span></a>'
    )
    if homepage:
        links.append(
            f'<a href="{esc(homepage)}">demo <span class="ext" aria-hidden="true">↗</span></a>'
        )

    tag = f'<span class="crate-tag">{esc(note)}</span>' if note else ""

    return f"""
        <li class="crate" data-search="{esc(search)}">
          <div class="crate-top">
            <div class="crate-id">
              <a class="crate-name" href="https://crates.io/crates/{esc(name)}">{esc(name)}</a>
              <span class="crate-version">v{esc(version)}</span>
              {tag}
            </div>
            <button class="copy" type="button" data-crate="{esc(name)}" aria-label="Copy cargo add {esc(name)}" title="Copy cargo add {esc(name)}">
              {COPY_ICON}
              {CHECK_ICON}
              <span class="copy-tip" aria-hidden="true">Copied</span>
            </button>
          </div>
          <p class="crate-desc">{esc(desc)}</p>
          <div class="crate-links">
            {' '.join(links)}
          </div>
        </li>"""


def family_section(family: dict, crates: list[dict], index: int) -> str:
    count = len(crates)
    number = f"{index:02d}" if family["id"] != "unfiled" else "—"
    rows = "".join(crate_row(c, family["label"]) for c in crates)
    return f"""
      <section class="family" id="{esc(family['id'])}" data-family="{esc(family['id'])}">
        <header class="family-head">
          <div class="family-title">
            <span class="family-index" aria-hidden="true">{number}</span>
            <h2>{esc(family['label'])}</h2>
          </div>
          <p class="family-blurb">{esc(family['blurb'])}</p>
          <span class="family-count">{count} crate{'s' if count != 1 else ''}</span>
        </header>
        <ol class="crate-list">
        {rows}
        </ol>
      </section>"""


def build() -> None:
    families_doc = json.loads((DATA / "families.json").read_text())
    crates_doc = json.loads((DATA / "crates.json").read_text())

    families = sorted(families_doc["families"], key=lambda f: f.get("order", 999))
    crates = crates_doc["crates"]
    generated_at = crates_doc.get("generated_at") or datetime.now(timezone.utc).isoformat()

    family_ids = {family["id"] for family in families}
    seen: set[str] = set()
    for crate in crates:
        name = crate.get("name", "<unnamed>")
        if name in seen:
            raise SystemExit(f"duplicate crate in data/crates.json: {name}")
        seen.add(name)
        if crate.get("family") not in family_ids | {"unfiled", None}:
            print(
                f"warning: {name} has unknown family {crate.get('family')!r}; rendering under Unfiled",
                file=sys.stderr,
            )
        for field in ("version", "description", "repository"):
            if not crate.get(field):
                print(f"warning: {name} is missing {field}", file=sys.stderr)

    by_family: dict[str, list[dict]] = {f["id"]: [] for f in families}
    for crate in crates:
        by_family.setdefault(crate.get("family") or "unfiled", []).append(crate)

    display = []
    for family in families:
        members = by_family.get(family["id"], [])
        if members:
            display.append((family, members))

    if by_family.get("unfiled"):
        display.append(
            (
                {
                    "id": "unfiled",
                    "label": "Unfiled",
                    "blurb": "Newly published crates that still need a family assignment.",
                    "order": 99,
                },
                by_family["unfiled"],
            )
        )

    sections = "".join(
        family_section(family, members, i)
        for i, (family, members) in enumerate(display, start=1)
    )

    jump = "".join(
        f'<a href="#{esc(family["id"])}">{esc(family["label"].split(" & ")[0])}<span>{len(members)}</span></a>'
        for family, members in display
    )

    total = len(crates)
    family_count = len([f for f, m in display if f["id"] != "unfiled"])
    updated = pretty_date(generated_at)
    updated_iso = iso_date(generated_at)

    item_list = {
        "@context": "https://schema.org",
        "@type": "ItemList",
        "name": "Lodolite crates",
        "numberOfItems": total,
        "itemListElement": [
            {
                "@type": "SoftwareSourceCode",
                "name": c["name"],
                "version": c.get("version"),
                "description": c.get("description"),
                "codeRepository": c.get("repository"),
                "programmingLanguage": "Rust",
                "url": f"https://crates.io/crates/{c['name']}",
            }
            for c in crates
        ],
    }
    item_list_json = json.dumps(item_list, ensure_ascii=False, separators=(",", ":")).replace(
        "</", "<\\/"
    )

    page = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Lodolite crates — deterministic Rust for computation, simulation, and agents</title>
  <meta name="description" content="The Lodolite crate index: {total} deterministic, mostly no_std Rust crates for ARM emulation, software GPU, Brix appliances, games, NPU simulation, SQL, numerics, data curation, knowledge graphs, and terminal rendering.">
  <meta name="color-scheme" content="light dark">
  <meta name="theme-color" content="#f7f6f2" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#141413" media="(prefers-color-scheme: dark)">
  <meta property="og:type" content="website">
  <meta property="og:title" content="Lodolite crates">
  <meta property="og:description" content="{total} deterministic, mostly no_std Rust crates for emulation, graphics, games, appliances, numerics, data curation, and knowledge graphs.">
  <link rel="icon" href="favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="assets/styles.css">
  <script type="application/ld+json">{item_list_json}</script>
  <script src="assets/app.js" defer></script>
  <script src="https://idx.getops.net/idx.js?v=09b036b" defer></script>
  <script src="assets/index-cube.js?v=2" defer></script>
</head>
<body>
  <div id="idx-avatar-stage" aria-hidden="true" style="position:fixed;right:max(1rem,env(safe-area-inset-right));bottom:max(1rem,env(safe-area-inset-bottom));z-index:999998;width:26px;height:26px;line-height:0;pointer-events:none"><svg viewBox="0 0 52 52" aria-hidden="true" focusable="false" style="display:block;width:100%;height:100%;filter:drop-shadow(0 0 3px rgba(255,255,255,.5))"><circle cx="20" cy="26" r="2.6" fill="#0a0b0e"></circle><circle cx="32" cy="26" r="2.6" fill="#0a0b0e"></circle></svg></div>
  <a class="skip-link" href="#crates">Skip to the crates</a>

  <header class="site-header">
    <div class="wrap header-inner">
      <a class="brand" href="./" aria-label="Lodolite crates home">
        {MARK}
        <span class="brand-name">Lodolite</span>
        <span class="brand-sub">crates</span>
      </a>
      <nav class="site-nav" aria-label="Primary">
        <a href="#crates">Crates</a>
        <a href="https://github.com/jpeckenpaugh">GitHub <span class="ext" aria-hidden="true">↗</span></a>
        <a href="https://crates.io/users/jpeckenpaugh">crates.io <span class="ext" aria-hidden="true">↗</span></a>
      </nav>
    </div>
  </header>

  <main class="wrap">
    <section class="hero" aria-labelledby="page-title">
      <div class="hero-copy">
        <p class="eyebrow"><span class="eyebrow-rule" aria-hidden="true"></span>Lodolite · crate index</p>
        <h1 id="page-title">Deterministic Rust for computation, simulation, and agents.</h1>
        <p class="lede">A family of mostly <code>no_std</code>, deterministic Rust crates for ARM emulation, software GPU, Brix appliances, games, NPU simulation, SQL, numerics, data curation, knowledge graphs, and terminal rendering.</p>
      </div>
      <dl class="facts" aria-label="Index summary">
        <div>
          <dt>Crates</dt>
          <dd>{total}</dd>
        </div>
        <div>
          <dt>Families</dt>
          <dd>{family_count}</dd>
        </div>
        <div>
          <dt>Updated</dt>
          <dd><time datetime="{esc(updated_iso)}">{esc(updated)}</time></dd>
        </div>
      </dl>
    </section>

    <nav class="jump" aria-label="Jump to a family">
      {jump}
    </nav>

    <section class="catalog" id="crates" aria-label="Crate catalog">
      <div class="toolbar">
        <label class="filter">
          {SEARCH_ICON}
          <span class="sr-only">Filter crates</span>
          <input id="crate-filter" type="search" placeholder="Filter {total} crates…" autocomplete="off" spellcheck="false">
          <kbd aria-hidden="true">/</kbd>
        </label>
        <p id="filter-count" class="result-count" aria-live="polite">{total} crates</p>
      </div>

      <div id="families">
{sections}
      </div>

      <p id="empty" class="empty" hidden>No crates match that filter. <button type="button" id="clear-filter">Clear filter</button></p>
    </section>
  </main>

  <footer class="site-footer">
    <div class="wrap footer-inner">
      <div class="footer-brand">
        {MARK}
        <span>Lodolite</span>
      </div>
      <p class="footer-note">Deterministic Rust crates. Data from <a href="https://crates.io/users/jpeckenpaugh">crates.io</a>.</p>
      <nav class="footer-nav" aria-label="Elsewhere">
        <a href="https://github.com/jpeckenpaugh">GitHub</a>
        <a href="https://crates.io/users/jpeckenpaugh">crates.io</a>
        <a href="data/crates.json">crates.json</a>
        <a href="https://lodolite.studio/">Studio <span class="ext" aria-hidden="true">↗</span></a>
      </nav>
      <p class="footer-small">By Jarad Peckenpaugh · Refreshed <time datetime="{esc(updated_iso)}">{esc(updated)}</time></p>
    </div>
  </footer>

  <span id="copy-status" class="sr-only" aria-live="polite"></span>
</body>
</html>
"""

    OUT.write_text(page)
    print(f"wrote {OUT.relative_to(ROOT)} — {total} crates, {family_count} families")


if __name__ == "__main__":
    build()
