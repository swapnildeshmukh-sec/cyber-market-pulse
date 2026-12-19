# Cyber Market Pulse

An investor's reading desk for the cybersecurity market. It tracks who is buying whom, how the
vendor landscape is consolidating, what investors, analysts and governments are publishing, and
which people are worth following — with a source link behind every figure.

The site is a static React app fed by plain JSON files, so it is cheap to host anywhere and easy
to audit: every number on screen can be traced back to a row in `data-src/`.

## What's inside

| View | What it answers |
| --- | --- |
| **Pulse** | How busy is the market? Deal counts and disclosed value by quarter, the same figures for all time, the last 12 months and the current quarter, the total with and without its largest deal, the busiest segments, the most active buyers, signals calculated from the data, and what the latest edition changed. |
| **Market Map** | Who plays where? Notable vendors grouped into segments and layers, colored by ownership (public, private, PE-owned, acquired, sale pending), with M&A heat per segment, a filter for vendors that moved in the last 90 days, a link from each vendor to its deals, and CSV export. |
| **Deals** | What exactly was done? A sortable, filterable table of acquisitions, buyouts, mergers, rounds and IPOs, with buyer and quarter filters, how each price is known, a price-to-ARR or price-to-revenue multiple where a page states both, a second source where one was found, and CSV export. |
| **Reports** | What is being published? Investor reports, analyst research, grant and funding calls, articles, podcasts and newsletters, each with key statistics, a one-line reason to read it, and ten investor themes. The Gartner catalog is listed only when asked for. |
| **Voices** | Who should I follow? Venture investors, angels, analysts, operators and journalists who write on the business of security, with their outlets, when they last published, and their latest pieces. |
| **Events** | Where should I be? Conferences, investor and start-up events, vendor events and community meetups (Luma listings included) in and around one area, currently San Francisco and the Bay Area, worth attending, month by month, with the place, what it costs, any deadline, and filters for type, timing, region, format and cost. |
| **About** | How the numbers are computed, how far to trust them, and what each edition added. |

`Ctrl/⌘ K` opens a search palette across everything. `digest.xml` is an RSS feed with one item
per edition: what was added, the most active buyers of the preceding 90 days, and who published
most recently.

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
  events.json          Conferences, summits and meetups worth attending in the calendar's area
  changelog.json       One entry per edition
scripts/
  build-data.mjs       Validator + converter: data-src/ -> public/data/, plus digest.xml
  library-catalog.py   Regenerates library.json from PDF first pages
src/
  views/               One file per page
  components/          Shared UI (top bar, search palette, charts, primitives)
  lib/                 Analytics, routing, formatting, palette, data loading
public/
  og.png               Preview image for link unfurls
  data/                Generated at build time — do not edit
.env                 Public address of the deployed site (VITE_SITE_URL); committed, no secrets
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
| `value_usd_m` | Value in **USD millions**, or `null` when undisclosed. Never estimate, subtract or convert a figure that no source states — undisclosed values are left out of every total. |
| `value_basis` | How the price is known. `disclosed` (default), `reported` (from press or sources, not confirmed by the companies), `up-to` (a maximum that includes earnouts or other contingent amounts), `excl-earnout` (a part of the price was left out, where a page states that split). |
| `value_note` | Optional text shown on hover: what a price includes or leaves out. |
| `security_target` | `false` when the target's main business is not cybersecurity. The deal stays listed, is flagged, and is kept out of every figure. Default `true`. |
| `type` | `strategic`, `pe`, `merger`, `investment` (venture or growth round) or `ipo`. |
| `segment` | The target's segment. |
| `status` | `closed` only where a completion was reported or the acquired company's own domain now redirects to the buyer; otherwise `announced`. Both are counted in totals. `talks` marks a sale only reported to be under discussion: listed, counted nowhere. |
| `headline` | One line, up to about 140 characters. |
| `source_name`, `source_url` | The article that supports the row. |
| `corroboration` | Optional `{ name, url }`: a second, independent page that states the deal, usually the buyer's or the target's own announcement. Must differ from `source_url`. Shown as "also …". |
| `multiple` | Optional `{ value, basis, note, url }`: price over the target's own `ARR` or `revenue`. Use it only where the page at `url` states both the price and that ARR or revenue, and say in `note` what period the figure covers. |
| `confidence` | `high`, or `medium` when the source was secondary or terms were reported inconsistently. |

### `reports.json`

| Field | Meaning |
| --- | --- |
| `title`, `publisher`, `date`, `url` | Bibliographic details. `date` is the publication date. |
| `publisher_type` | `investor`, `analyst`, `government`, `media` or `vendor`. |
| `kind` | `report`, `article`, `grant`, `podcast` or `newsletter`. `grant` is used for funding calls and programs. |
| `summary` | Two or three sentences in your own words. |
| `why` | One line, up to about 190 characters, on why an investor should read it. Shown on the card. |
| `themes` | One or more investor themes from this list: `ma-consolidation`, `venture-funding`, `ai-security`, `market-sizing`, `ciso-budgets`, `threat-landscape`, `regulation`, `israel-ecosystem`, `public-sector`, `operating-playbook`. |
| `tags` | Lower-case topic labels. |
| `key_stats` | Up to four `{ label, value }` pairs quoted from the source. |

### `voices.json`

| Field | Meaning |
| --- | --- |
| `name`, `role`, `firm` | Who they are. |
| `kind` | `vc`, `angel`, `analyst`, `operator` or `media`. |
| `focus` | One sentence on what they write about. |
| `outlets` | `[{ name, url }]` — where they publish. |
| `recent` | `[{ title, date, url }]` — recent pieces, newest first. The newest `date` is shown as "Last published", so date as many pieces as you can. |
| `source_url` | A page that confirms the person's current role. |

### `changelog.json`

One entry per edition, newest first. The first entry is shown on the Pulse page, all of them on
the About page, and each becomes one item of the RSS feed `digest.xml`.

| Field | Meaning |
| --- | --- |
| `date` | The edition's date, which should be the `dataAsOf` of that edition. |
| `title` | A short name for the edition. |
| `summary` | One or two sentences on what it changed. |
| `added` | `{ deals, reports, voices, vendors, events }` — how many of each this edition added. |
| `highlights` | Up to eight one-line notes. The first three are shown on the Pulse page. State figures that changed and say what they were before. |

### `events.json`

Security conferences, investor and start-up events, vendor events, policy meetings and meetups worth attending; general
technology and fintech conferences are left out. The calendar covers one area, named by `events_area` in
`meta.json`: every page that counts events says which area it is, so change the data and that setting together.
Set `events_asof` in the same file when the events are re-checked on a later day than `dataAsOf`; the pages then
show that date for events. The page hides anything that has already ended and
judges "upcoming" against the day the site is opened, so remove past events when you refresh the data.
The build warns about an event that ended before `dataAsOf`, a deadline that has passed, the same page
used for two events starting the same day, or a country that is not in its region list.

| Field | Meaning |
| --- | --- |
| `name`, `organizer` | The event and who runs it. |
| `kind` | `conference`, `investor` (start-up and investor events), `vendor` (run by a vendor: its summit or a meetup it hosts), `government` (policy and standards meetings) or `community` (meetups, including Luma listings). |
| `format` | `in-person`, `virtual` or `hybrid`. Defaults to `in-person`. |
| `start_date`, `end_date` | `YYYY-MM-DD`. Leave `end_date` null for a one-day event. |
| `city`, `country` | Where it is. The region filter is derived from `country`; for an online event use the city `Online` and no country. |
| `audience` | Who it is for, in a few words. |
| `why` | One line, up to about 190 characters, on why it is worth going to. Say "calls itself" where a claim about size is the organiser's own. |
| `cost` | `free`, `paid`, `invite` (invitation or application only) or `unknown`. Only what the organiser's page states. Where an edition has not published prices, the registration or FAQ page of the previous one is accepted and nothing else. |
| `deadline`, `deadline_note` | Optional: the next date a reader has to act on — a price rise, a ballot or a registration close — as stated on the page, and what it is (for example "Early-bird pricing ends"). Call-for-papers dates are not listed. |
| `platform` | Optional: `luma`, `partiful`, `eventbrite` or `meetup` when the event is listed there. |
| `url`, `source_name` | The organiser's own page for the event, which must state the dates: the event page, its registration page, or the organiser's announcements page when no event page exists yet. |

### `library.json` (generated)

A catalog of the Gartner documents in a local report library: title, publication date, document
type, analysts, research topics and a link. **Only this metadata is read** — `scripts/library-catalog.py`
looks at the first page of each PDF and copies no body text. The PDFs are licensed and are never
placed in the app or the repository.

```bash
python3 scripts/library-catalog.py /path/to/report-library data-src/library.json   # needs poppler: brew install poppler
```

To leave the catalog out of a build, set `INCLUDE_LIBRARY=0`:

```bash
INCLUDE_LIBRARY=0 npm run build
```

## Keeping it current

1. Add or edit rows in `data-src/`. Add a source URL for every new row. For a new deal, look for
   the buyer's own announcement as well: it goes in `corroboration`. For `events.json`, take the
   dates from the organiser's own page, keep the calendar to the area named in `meta.json`, and delete events that have ended.
2. Update `dataAsOf` in `data-src/meta.json`.
3. Add an entry to `data-src/changelog.json` for the edition. Put any figure that changed in
   `highlights`, with what it was before.
4. Run `npm run data` and fix anything it reports. It refuses to build if, for example:
   - a date is not a real date, or falls outside the window;
   - a deal or vendor refers to a segment that does not exist;
   - an acquired, PE-owned or pending vendor has no owner;
   - the same company appears to have changed hands twice (allowed only when a PE buyer sold it on);
   - a multiple has no source, or a second source repeats the first;
   - a report is filed under a theme that is not in the list, or two editions share a date;
   - a URL is missing or malformed.
5. `npm run build`, then deploy `dist/`.

### The daily refresh

Two scripts do the reading for a scheduled run that refreshes the site every day: it re-reads what is
listed, looks for what is new, opens each candidate's page and publishes when anything changed. When
nothing changed, it leaves the repository alone. It changes only `deals.json`, `reports.json`,
`voices.json`, `events.json`, the vendors in `map.json`, `dataAsOf` and `events_asof` in `meta.json`,
and the changelog. Code is never touched by it.

`scripts/events-check.py` re-reads every row of `data-src/events.json` on its own page and reports
`OK`, `CHANGED`, `ENDED`, `WARN` or `UNREADABLE` for each one. `--candidates <file>` does the same
for proposed rows before they are added, `--json <file>` writes the report, and `--today <date>`
judges "ended" against another day. It needs only `curl`. Luma pages are read at `luma.com`,
because some resolvers refuse the short `lu.ma` domain, and a page that blocks scripts is reported
as `UNREADABLE` so that it is read in a browser rather than assumed unchanged.

`scripts/news-check.py` lists what is new since the day after `dataAsOf`, or since `--since <date>`:
the headlines of the news feeds in `scripts/feeds.json`, the results of a paced news search for the
window, and the pieces published by the listed voices after the newest one on their card.
`--feeds`, `--search` and `--voices` run one part alone; `--json <file>` writes the findings. Every
line ends with a link and is a lead, not a fact: the run opens the page before anything is added.
It needs only `curl`, and lists at the end the feeds it could not read. The events calendar covers one
area, named by `events_area` in `meta.json`; the news search for deals and reports covers the world.

## Deployment

The app uses hash routing (`/#/deals?…`), so it needs no rewrite rules: any static host works.

### GitHub Pages (workflow included)

1. Push this folder to a repository with `main` as its default branch.
2. In the repository settings, under **Pages**, set the source to **GitHub Actions**.
3. Every push to `main` builds and publishes the site. The workflow is in `.github/workflows/pages.yml`.

Asset paths are relative, so a project site (`https://user.github.io/repo/`) works without
configuration. To pin an absolute prefix instead, set `BASE_PATH` at build time (`BASE_PATH=/repo/ npm run build`).

The public address itself lives in `.env` as `VITE_SITE_URL` (no trailing slash). It is used for
the social preview tags, the canonical link and the RSS feed's own address, so change it there if
you deploy somewhere else. The file is committed on purpose: it holds only that address, and the
Pages workflow builds from a clean checkout. `.env.local` and similar files stay ignored.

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
  buyer — before a deal was marked closed. A deal with no completion report stays `announced`,
  however old it is.
- Every price is a figure a cited page states. Where a widely quoted number turned out to be a
  valuation rather than a price, or a subtraction no page states, it was corrected or left out.
- A second source is linked only where the page was fetched and names both companies. It is
  usually the buyer's own announcement, so a reader is never left with a single outlet's word.
- A multiple is shown only where one page states both the price and the target's own ARR or
  revenue, and the note on it says which period the figure covers. Where the only figures were
  estimates, projections, or a stake price set against whole-company revenue, none is shown.
- Every vendor's ownership was re-checked against its cited page, and the market map was reconciled
  with the deals table: a closed deal makes the vendor acquired, an announced one leaves it sale pending.
- Report links were re-fetched; key statistics were confirmed to appear on the cited page. Where a
  figure could only be found second-hand or not at all, it was dropped.
- Each voice's current role was confirmed on a page that names them. "Last published" is the date
  of the newest dated piece on their card, so it is a floor: someone who publishes without dates
  on their pieces will look quieter than they are.
- Each event's dates and place were read on the organiser's own page, and that page was fetched
  again before the event was listed. Cost, deadlines and each line of description were checked the
  same way, and a claim the organiser makes about itself is marked "calls itself". Only price rises,
  ballots and registration closes are listed as deadlines, not call-for-papers dates. Where the next
  edition's dates were not yet published, the event was left out rather than guessed.

The result is a curated set, not a census. Treat it as a reliable read on direction, not on market
size, and open the source before citing a figure.

## License and disclaimer

The code is yours to use. The data is compiled from public sources and each row links to its
origin; respect the terms of those sources. Gartner is a registered trademark of Gartner, Inc. and
its affiliates; Gartner documents are listed by title only and are not redistributed here. Nothing
on the site is investment advice.
