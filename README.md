# Cyber Market Pulse

An investor's reading desk for the cybersecurity market. It tracks who is buying whom, how the
vendor landscape is consolidating, what investors, analysts and governments are publishing, and
which people are worth following — with a source link behind every figure.

The site is a static React app fed by plain JSON files, so it is cheap to host anywhere and easy
to audit: every number on screen can be traced back to a row in `data-src/`.

## What's inside

| View | What it answers |
| --- | --- |
| **Pulse** | How busy is the market? Deal counts and disclosed value by quarter, the busiest segments, the most active buyers, and signals calculated from the data. |
| **Market Map** | Who plays where? Notable vendors grouped into segments and layers, coloured by ownership (public, private, PE-owned, acquired, sale pending), with M&A heat per segment. |
| **Deals** | What exactly was done? A sortable, filterable table of acquisitions, buyouts, mergers, rounds and IPOs, with CSV export. |
| **Reports** | What is being published? Investor reports, analyst research, grant and funding calls, articles, podcasts and newsletters, each with key statistics. |
| **Voices** | Who should I follow? Venture investors, angels, analysts, operators and journalists who write on the business of security, with their outlets and latest pieces. |
| **About** | How the numbers are computed, and how far to trust them. |

`Ctrl/⌘ K` opens a search palette across everything.

## Quick start

Requires Node 22 or later.

```bash
npm install
npm run dev          # development server with hot reload
```

Production build and a local preview of the built site:

```bash
npm run build        # validates data-src/, type-checks, writes dist/
npm start            # serves dist/ at http://127.0.0.1:4173
```

| Script | What it does |
| --- | --- |
| `npm run data` | Validates `data-src/*.json` and writes the compact datasets to `public/data/`. Exits non-zero on any error. |
| `npm run typecheck` | Runs the TypeScript compiler in check mode. |
| `npm run build` | `data` + `typecheck` + Vite production build. |
| `npm run serve` | Same as `start`. `PORT` and `HOST` environment variables are honoured (`HOST=0.0.0.0` to reach it from other devices on your network). |

## Project layout

```
data-src/            Hand-editable source data (the only place you edit data)
  meta.json            As-of date and start of the tracking window
  map.json             Segments and notable vendors
  deals.json           Transactions
  reports.json         Reports, articles, grants, podcasts, newsletters
  library.json         Generated: catalog of the local Gartner library (titles only)
  voices.json          People who publish on the market
scripts/
  build-data.mjs       Validator + converter: data-src/ -> public/data/
  library-catalog.py   Regenerates library.json from PDF first pages
src/
  views/               One file per page
  components/          Shared UI (top bar, search palette, charts, primitives)
  lib/                 Analytics, routing, formatting, palette, data loading
public/data/          Generated at build time — do not edit
server.mjs            Zero-dependency static server for dist/
Dockerfile            Multi-stage build; serves dist/ as an unprivileged user
```

## Data model

All files are plain JSON. The build converts `snake_case` fields to `camelCase`, derives IDs and
quarters, sorts the rows and writes `public/data/*.json`.

### `meta.json`

| Field | Meaning |
| --- | --- |
| `dataAsOf` | `YYYY-MM-DD`. No deal may be dated after this day. Shown on the site. |
| `windowStart` | `YYYY-MM-DD`. No deal may be dated before this day. |

### `map.json`

`segments` — the market taxonomy. Each has a `snake_case` `id`, a `name`, a `short_name` of at most
22 characters for charts, a one-sentence `summary`, and a `layer`: one of `identity_access`,
`software_cloud`, `exposure_defense`, `data_trust`, `services`.

`vendors` — one entry per company:

| Field | Meaning |
| --- | --- |
| `name` | Unique. A company appears once, in its primary segment. |
| `segment` | Must be an id from `segments`. |
| `hq` | Optional country. |
| `status` | `public`, `private`, `pe-owned`, `acquired` or `pending` (sale agreed and announced, not yet reported as closed). |
| `owner` | Required for `pe-owned`, `acquired` and `pending`: the current or announced owner. Must be empty otherwise. |
| `owner_year` | Year the current ownership began. Must be empty for `pending`. |
| `source_url` | Page that supports the status. |

### `deals.json`

| Field | Meaning |
| --- | --- |
| `date` | `YYYY-MM-DD`, the announcement date. A deal counts in the quarter it was announced. |
| `acquirer`, `target` | Company names as normally written. |
| `value_usd_m` | Value in **USD millions**, or `null` when undisclosed. Never estimate — undisclosed values are left out of every total. |
| `type` | `strategic`, `pe`, `merger`, `investment` (venture or growth round) or `ipo`. |
| `segment` | The target's segment. |
| `status` | `closed` only where a completion was reported or the acquired company's own domain now redirects to the buyer; otherwise `announced`. Both are counted in totals. `talks` marks a sale only reported to be under discussion: listed, counted nowhere. |
| `headline` | One line, up to about 140 characters. |
| `source_name`, `source_url` | The article that supports the row. |
| `confidence` | `high`, or `medium` when the source was secondary or terms were reported inconsistently (shown as "verify"). |

### `reports.json`

| Field | Meaning |
| --- | --- |
| `title`, `publisher`, `date`, `url` | Bibliographic details. `date` is the publication date. |
| `publisher_type` | `investor`, `analyst`, `government`, `media` or `vendor`. |
| `kind` | `report`, `article`, `grant`, `podcast` or `newsletter`. `grant` is used for funding calls and programmes. |
| `summary` | Two or three sentences in your own words. |
| `tags` | Lower-case topic labels; used by the topic filter. |
| `key_stats` | Up to four `{ label, value }` pairs quoted from the source. |

### `voices.json`

| Field | Meaning |
| --- | --- |
| `name`, `role`, `firm` | Who they are. |
| `kind` | `vc`, `angel`, `analyst`, `operator` or `media`. |
| `focus` | One sentence on what they write about. |
| `outlets` | `[{ name, url }]` — where they publish. |
| `recent` | `[{ title, date, url }]` — recent pieces, newest first. |
| `source_url` | A page that confirms the person's current role. |

### `library.json` (generated)

A catalog of the Gartner documents in a local report library: title, publication date, document
type, analysts, research topics and a link. **Only this metadata is read** — `scripts/library-catalog.py`
looks at the first page of each PDF and copies no body text. The PDFs are licensed and are never
placed in the app or the repository.

```bash
python3 scripts/library-catalog.py /path/to/report-library data-src/library.json   # needs poppler: brew install poppler
```

To keep the catalog out of a build — for a public site, for instance — set `INCLUDE_LIBRARY=0`:

```bash
INCLUDE_LIBRARY=0 npm run build
```

## Keeping it current

1. Add or edit rows in `data-src/`. Add a source URL for every new row.
2. Update `dataAsOf` in `data-src/meta.json`.
3. Run `npm run data` and fix anything it reports. It refuses to build if, for example:
   - a date is not a real date, or falls outside the window;
   - a deal or vendor refers to a segment that does not exist;
   - an acquired, PE-owned or pending vendor has no owner;
   - the same company appears to have changed hands twice (allowed only when a PE buyer sold it on);
   - a URL is missing or malformed.
4. `npm run build`, then deploy `dist/`.

## Deployment

The app uses hash routing (`/#/deals?…`), so it needs no rewrite rules: any static host works.

### GitHub Pages (workflow included)

1. Push this folder to a repository with `main` as its default branch.
2. In the repository settings, under **Pages**, set the source to **GitHub Actions**.
3. Every push to `main` builds and publishes the site. The workflow is in `.github/workflows/pages.yml`.

Asset paths are relative, so a project site (`https://user.github.io/repo/`) works without
configuration. To pin an absolute prefix instead, set `BASE_PATH` at build time (`BASE_PATH=/repo/ npm run build`).

### Netlify, Vercel, Cloudflare Pages

Build command `npm run build`, output directory `dist`, Node 22. No other settings are required.

### Docker

```bash
docker build -t cyber-market-pulse .
docker run --rm -p 8080:4173 cyber-market-pulse     # then open http://localhost:8080
```

The image builds the site in one stage and serves it from a small unprivileged container.

### Any server with Node

```bash
npm ci && npm run build
PORT=8080 HOST=0.0.0.0 node server.mjs
```

`server.mjs` has no dependencies. It sends a strict Content Security Policy, long-lived caching for
hashed assets, refuses path traversal, and serves only `dist/`. Put a TLS terminator such as Caddy
or nginx in front of it for public hosting.

## How the data was checked

- Every deal was re-checked against its cited article (parties, value, date), and completion was
  confirmed from a separate report — or from the acquired company's own domain redirecting to the
  buyer — before a deal was marked closed.
- Every vendor's ownership was re-checked against its cited page, and the market map was reconciled
  with the deals table: a closed deal makes the vendor acquired, an announced one leaves it sale pending.
- Report links were re-fetched; key statistics were confirmed to appear on the cited page. Where a
  figure could only be found second-hand or not at all, it was dropped.
- Each voice's current role was confirmed on a page that names them.

The result is a curated set, not a census. Treat it as a reliable read on direction, not on market
size, and open the source before citing a figure.

## Licence and disclaimer

The code is yours to use. The data is compiled from public sources and each row links to its
origin; respect the terms of those sources. Gartner is a registered trademark of Gartner, Inc. and
its affiliates; Gartner documents are listed by title only and are not redistributed here. Nothing
on the site is investment advice.
