# lodolite.net

Static crate index for [lodolite.net](https://lodolite.net/), grouped by family.

## Preview

```sh
python3 -m http.server 8975 --bind 127.0.0.1
```

Open <http://127.0.0.1:8975/>.

## Structure

```
index.html          generated; do not edit by hand
assets/styles.css   layout and theme
assets/app.js       filter + copy cargo add
assets/index-cube.js  swaps INDEX's body for the Lodolite Studio cube sprite
assets/index-cube.webp  cube animation sprite sheet
data/families.json  family order, labels, blurbs
data/crates.json    crate metadata and family assignments
scripts/build.py    regenerate index.html from data
scripts/refresh.py  refresh crates.io metadata, preserve manual fields
```

## Updating crates

Refresh metadata from crates.io:

```sh
python3 scripts/refresh.py
```

New crates are added with `family: "unfiled"` and `note: "new"`, so they still
appear on the page under an **Unfiled** section. Assign a `family` in
`data/crates.json`, remove the note if desired, then rebuild:

```sh
python3 scripts/build.py
```

`refresh.py --build` does both in one step. The script leaves `data/crates.json`
untouched when nothing changed.

Manual fields preserved across refreshes: `family`, `note`, and `homepage`
when crates.io returns no homepage. API fields refreshed: `version`,
`description`, `repository`, `homepage`, `published`.

Crates listed in the top-level `ignored` array of `data/crates.json` are
skipped (used for legacy placeholders such as `ldlt-numrust` 0.0.0).

Check for metadata drift without writing anything:

```sh
python3 scripts/refresh.py --check
```

Family ids live in `data/families.json`: `arm`, `gpu`, `brix`, `games`,
`compute`, `terminal`, `numerics`, `curation`, `graph`.

## Deploy

Pushes to `main` deploy through GitHub Pages (`.github/workflows/pages.yml`).
The workflow rebuilds `index.html` and fails if the committed output is stale.
Only `index.html`, `favicon.svg`, `assets/`, `data/`, `CNAME`, and `.nojekyll`
are published.

A scheduled workflow (`.github/workflows/refresh.yml`) runs `refresh.py --build`
daily and opens a pull request when crates.io metadata changes. New crates land
under **Unfiled** until someone assigns a family.

## Notes

- No runtime crates.io calls. The committed `data/crates.json` is the source.
- The page is static HTML generated at build time; JS is only for filtering and
  copying `cargo add <crate>`.
- `index.html` is generated, so edit the build script or data, not the output.
