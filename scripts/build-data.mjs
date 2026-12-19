#!/usr/bin/env node
// Validates the hand-editable files in data-src/ and writes the compact, camelCase
// datasets the app fetches at runtime (public/data/*.json). Exits 1 on any error.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// DATA_SRC / DATA_OUT let the build run against a fixture set without touching the real files.
const SRC = process.env.DATA_SRC ? resolve(process.env.DATA_SRC) : join(root, 'data-src');
const OUT = process.env.DATA_OUT ? resolve(process.env.DATA_OUT) : join(root, 'public', 'data');

const LAYERS = ['identity_access', 'software_cloud', 'exposure_defense', 'data_trust', 'services'];
const DEAL_TYPES = ['strategic', 'pe', 'merger', 'investment', 'ipo'];
const DEAL_STATUSES = ['announced', 'closed', 'talks'];
// How the stated price is known: stated by the companies, reported by the press, a maximum that includes
// contingent amounts, or a figure that leaves a contingent part out.
const VALUE_BASES = ['disclosed', 'reported', 'up-to', 'excl-earnout'];
// The short list of investor themes a report can be filed under.
const REPORT_THEMES = ['ma-consolidation', 'venture-funding', 'ai-security', 'market-sizing', 'ciso-budgets', 'threat-landscape', 'regulation', 'israel-ecosystem', 'public-sector', 'operating-playbook'];
// The public address comes from the same .env variable Vite uses for the social preview tags.
const ENV_FILE = join(root, '.env');
const ENV_TEXT = existsSync(ENV_FILE) ? readFileSync(ENV_FILE, 'utf8') : '';
const SITE_URL = (process.env.SITE_URL || /^VITE_SITE_URL\s*=\s*(.+)$/m.exec(ENV_TEXT)?.[1] || 'https://swapnildeshmukh-sec.github.io/cyber-market-pulse')
  .trim()
  .replace(/\/?$/, '/');
const VENDOR_STATUSES = ['public', 'private', 'pe-owned', 'acquired', 'pending'];
const PUB_TYPES = ['investor', 'analyst', 'government', 'media', 'vendor'];
const REPORT_KINDS = ['report', 'article', 'grant', 'podcast', 'newsletter'];
const VOICE_KINDS = ['vc', 'angel', 'analyst', 'operator', 'media'];
const CONFIDENCE = ['high', 'medium'];
const EVENT_KINDS = ['conference', 'investor', 'vendor', 'government', 'community'];
const EVENT_FORMATS = ['in-person', 'virtual', 'hybrid'];
const EVENT_COSTS = ['free', 'paid', 'invite', 'unknown'];
const EVENT_PLATFORMS = ['luma', 'partiful', 'eventbrite', 'meetup'];
// The place filter works by region; each event only names its country.
const REGION_OF = Object.fromEntries(
  [
    ['north-america', ['United States', 'Canada', 'Mexico']],
    ['europe', ['United Kingdom', 'Germany', 'France', 'Netherlands', 'Belgium', 'Spain', 'Portugal', 'Ireland', 'Switzerland', 'Italy', 'Austria', 'Poland', 'Sweden', 'Denmark', 'Norway', 'Finland', 'Czechia', 'Estonia', 'Luxembourg', 'Monaco', 'Greece', 'Romania', 'Hungary']],
    ['middle-east', ['Israel', 'United Arab Emirates', 'Saudi Arabia', 'Qatar', 'Turkey']],
    ['asia-pacific', ['Singapore', 'India', 'Japan', 'Australia', 'South Korea', 'Hong Kong', 'Taiwan', 'Indonesia', 'Thailand', 'Vietnam', 'Malaysia', 'New Zealand', 'Philippines']],
    ['latin-america', ['Brazil', 'Argentina', 'Chile', 'Colombia']],
    ['africa', ['South Africa', 'Kenya', 'Nigeria', 'Morocco', 'Egypt']],
  ].flatMap(([region, countries]) => countries.map((country) => [country, region])),
);

const errors = [];
const warnings = [];
const err = (msg) => errors.push(msg);
const warn = (msg) => warnings.push(msg);

function readJson(name, { optional = false } = {}) {
  const file = join(SRC, name);
  if (!existsSync(file)) {
    if (!optional) err(`${name} is missing`);
    return null;
  }
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    err(`${name} is not valid JSON: ${e.message}`);
    return null;
  }
}

const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const opt = (v) => clean(v) || null;
const list = (v) => (Array.isArray(v) ? v : []);
const isHttpUrl = (u) => /^https?:\/\/[^\s]+\.[^\s]{2,}/.test(u);
const host = (u) => {
  try {
    return new URL(u).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

function validDate(s, { dayRequired = true } = {}) {
  const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(s);
  if (!m) return false;
  if (dayRequired && !m[3]) return false;
  const y = Number(m[1]);
  const month = Number(m[2] ?? 1);
  const day = Number(m[3] ?? 1);
  return month >= 1 && month <= 12 && day >= 1 && day <= new Date(Date.UTC(y, month, 0)).getUTCDate();
}

const slug = (s) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);

const uniq = (base, used) => {
  let id = base || 'x';
  let n = 2;
  while (used.has(id)) id = `${base}-${n++}`;
  used.add(id);
  return id;
};

// ---------------------------------------------------------------- meta
const metaSrc = readJson('meta.json') ?? {};
const dataAsOf = clean(metaSrc.dataAsOf);
const windowStart = clean(metaSrc.windowStart) || '2024-01-01';
// The calendar covers one area; every page that counts events says which.
const eventsArea = opt(metaSrc.events_area);
// Events are often re-checked on another day than the deals; the pages then say which day.
const eventsAsOf = opt(metaSrc.events_asof) || dataAsOf;
if (!validDate(dataAsOf)) err('meta.json: "dataAsOf" must be a real YYYY-MM-DD date');
if (!validDate(eventsAsOf)) err('meta.json: "events_asof" must be a real YYYY-MM-DD date');
if (!validDate(windowStart)) err('meta.json: "windowStart" must be a real YYYY-MM-DD date');

// ---------------------------------------------------------------- market map
const map = readJson('map.json');
let segments = [];
let vendors = [];
const segmentIds = new Set();

if (map) {
  if (!Array.isArray(map.segments)) {
    err('map.json: "segments" must be a list');
  } else {
    segments = map.segments
      .map((s, i) => {
        const at = `map.json segments[${i}]`;
        const id = clean(s.id);
        const name = clean(s.name);
        const layer = clean(s.layer);
        if (!/^[a-z0-9_]+$/.test(id)) err(`${at}: id "${s.id}" must be snake_case`);
        if (segmentIds.has(id)) err(`${at}: duplicate segment id "${id}"`);
        if (!name) err(`${at}: "name" is required`);
        if (!LAYERS.includes(layer)) err(`${at}: layer "${layer}" must be one of ${LAYERS.join(', ')}`);
        if (!clean(s.summary)) warn(`${at}: segment "${name || id}" has no summary`);
        const shortName = clean(s.short_name) || name;
        if (shortName.length > 22) warn(`${at}: segment "${name}" has no short_name short enough for charts (${shortName.length} characters)`);
        if (id && name && LAYERS.includes(layer)) segmentIds.add(id);
        return { id, name, layer, shortName, summary: clean(s.summary) };
      })
      .filter((s) => segmentIds.has(s.id));
    for (const layer of LAYERS) {
      if (!segments.some((s) => s.layer === layer)) warn(`map.json: no segment is assigned to layer "${layer}"`);
    }
  }

  if (!Array.isArray(map.vendors)) {
    err('map.json: "vendors" must be a list');
  } else {
    const names = new Map();
    vendors = map.vendors
      .map((v, i) => {
        const at = `map.json vendors[${i}]`;
        const name = clean(v.name);
        const segment = clean(v.segment);
        const status = clean(v.status);
        const owner = opt(v.owner);
        let ownerYear = v.owner_year;
        if (typeof ownerYear === 'string' && ownerYear.trim()) ownerYear = Number(ownerYear);
        ownerYear = Number.isFinite(ownerYear) && ownerYear > 1900 && ownerYear < 2100 ? ownerYear : null;
        const sourceUrl = opt(v.source_url);

        if (!name) {
          err(`${at}: "name" is required`);
        } else if (names.has(name.toLowerCase())) {
          err(`${at}: vendor "${name}" is already listed`);
        } else {
          names.set(name.toLowerCase(), i);
        }
        if (!segmentIds.has(segment)) err(`${at}: vendor "${name}" has unknown segment "${segment}"`);
        if (!VENDOR_STATUSES.includes(status)) err(`${at}: vendor "${name}" has status "${status}" (expected ${VENDOR_STATUSES.join(', ')})`);
        if (status === 'acquired' && !owner) err(`${at}: "${name}" is acquired but has no "owner"`);
        if (status === 'pe-owned' && !owner) err(`${at}: "${name}" is pe-owned but has no "owner"`);
        if (status === 'pending' && !owner) err(`${at}: "${name}" has a pending sale but no "owner" (the announced buyer)`);
        if ((status === 'public' || status === 'private') && owner) err(`${at}: "${name}" is ${status} but has an "owner"`);
        if (status === 'pending' && ownerYear) err(`${at}: "${name}" has a pending sale, so owner_year must be empty (the deal has not closed)`);
        if (sourceUrl && !isHttpUrl(sourceUrl)) err(`${at}: vendor "${name}" has an invalid source_url`);
        if (!sourceUrl) warn(`${at}: vendor "${name}" has no source_url`);

        return { name, segment, hq: opt(v.hq), status, owner, ownerYear, sourceUrl };
      })
      .filter((v) => v.name && segmentIds.has(v.segment) && VENDOR_STATUSES.includes(v.status))
      .sort((a, b) => a.name.localeCompare(b.name));
    for (const s of segments) {
      if (!vendors.some((v) => v.segment === s.id)) warn(`map.json: segment "${s.id}" has no vendors`);
    }
  }
}

// ---------------------------------------------------------------- deals
const dealsSrc = readJson('deals.json');
const deals = [];
if (Array.isArray(dealsSrc)) {
  const ids = new Set();
  for (const [i, raw] of dealsSrc.entries()) {
    const at = `deals.json[${i}]`;
    const date = clean(raw.date);
    const acquirer = clean(raw.acquirer);
    const target = clean(raw.target);
    const type = clean(raw.type);
    const segment = clean(raw.segment);

    if (!validDate(date)) {
      err(`${at}: date "${raw.date}" is not a real YYYY-MM-DD date`);
      continue;
    }
    if (dataAsOf && date > dataAsOf) err(`${at}: ${date} is after dataAsOf ${dataAsOf}`);
    if (date < windowStart) err(`${at}: ${date} is before windowStart ${windowStart}`);
    if (!acquirer || !target) {
      err(`${at}: "acquirer" and "target" are both required`);
      continue;
    }
    if (!DEAL_TYPES.includes(type)) {
      err(`${at}: type "${raw.type}" must be one of ${DEAL_TYPES.join(', ')}`);
      continue;
    }
    if (!segmentIds.has(segment)) {
      err(`${at}: segment "${raw.segment}" is not a segment in map.json`);
      continue;
    }
    const status = clean(raw.status) || 'announced';
    if (!DEAL_STATUSES.includes(status)) err(`${at}: status "${raw.status}" must be announced, closed or talks`);

    let valueUsdM = null;
    if (raw.value_usd_m !== null && raw.value_usd_m !== undefined && raw.value_usd_m !== '') {
      const n = typeof raw.value_usd_m === 'number' ? raw.value_usd_m : Number(raw.value_usd_m);
      if (!Number.isFinite(n) || n <= 0) err(`${at}: value_usd_m "${raw.value_usd_m}" is not a positive number`);
      else valueUsdM = n;
    }

    const sourceUrl = clean(raw.source_url);
    if (!isHttpUrl(sourceUrl)) err(`${at}: source_url must be an http(s) URL (got "${raw.source_url}")`);
    const sourceName = clean(raw.source_name) || host(sourceUrl);
    const headline = clean(raw.headline) || `${acquirer} agrees to acquire ${target}`;
    if (!clean(raw.headline)) warn(`${at}: headline was missing and has been generated`);
    if (headline.length > 140) warn(`${at}: headline is ${headline.length} characters`);
    const confidence = clean(raw.confidence) || 'medium';
    if (!CONFIDENCE.includes(confidence)) err(`${at}: confidence "${raw.confidence}" must be high or medium`);

    const valueBasis = clean(raw.value_basis) || 'disclosed';
    if (!VALUE_BASES.includes(valueBasis)) err(`${at}: value_basis "${raw.value_basis}" must be one of ${VALUE_BASES.join(', ')}`);
    if (valueBasis !== 'disclosed' && valueUsdM === null) err(`${at}: value_basis "${valueBasis}" needs a value_usd_m`);
    if (raw.security_target !== undefined && typeof raw.security_target !== 'boolean') err(`${at}: security_target must be true or false`);
    if (raw.value_note !== undefined && typeof raw.value_note !== 'string') err(`${at}: value_note must be text`);
    let multiple = null;
    if (raw.multiple != null) {
      const m = raw.multiple;
      if (typeof m !== 'object' || typeof m.value !== 'number' || !(m.value > 0) || !isHttpUrl(clean(m.url)) || !['ARR', 'revenue'].includes(clean(m.basis)) || !clean(m.note)) {
        err(`${at}: multiple needs a positive "value", a "basis" of ARR or revenue, a "note" and a source "url"`);
      } else {
        multiple = { value: Math.round(m.value * 10) / 10, basis: clean(m.basis), note: clean(m.note), url: clean(m.url) };
      }
    }
    let corroboration = null;
    if (raw.corroboration != null) {
      const c = raw.corroboration;
      if (typeof c !== 'object' || !isHttpUrl(clean(c.url)) || !clean(c.name) || clean(c.url) === sourceUrl) err(`${at}: corroboration needs a "name" and a source "url" different from source_url`);
      else corroboration = { name: clean(c.name), url: clean(c.url) };
    }
    const year = Number(date.slice(0, 4));
    deals.push({
      id: uniq(`d-${date}-${slug(target)}`, ids),
      date,
      year,
      quarter: `${year}-Q${Math.floor((Number(date.slice(5, 7)) - 1) / 3) + 1}`,
      acquirer,
      target,
      valueUsdM,
      type,
      segment,
      status,
      headline,
      sourceName,
      sourceUrl,
      confidence,
      valueBasis,
      valueNote: clean(raw.value_note) || null,
      securityTarget: raw.security_target !== false,
      multiple,
      corroboration,
      srcIndex: i,
    });
  }
}
deals.sort((a, b) => b.date.localeCompare(a.date) || (b.valueUsdM ?? 0) - (a.valueUsdM ?? 0) || a.target.localeCompare(b.target));

// A company changes hands once. The one allowed exception is a PE buyer selling it on,
// so a second ownership deal is a duplicate unless the previous one was a PE buyout.
{
  const latest = new Map();
  for (const d of deals.filter((d) => d.type !== 'investment').sort((a, b) => a.date.localeCompare(b.date))) {
    const key = d.target.toLowerCase();
    const prev = latest.get(key);
    if (prev && prev.type !== 'pe') {
      err(`deals.json[${d.srcIndex}]: target "${d.target}" already changed hands on ${prev.date} (${prev.acquirer}); a further ownership deal is allowed only after a PE buyout`);
    }
    latest.set(key, d);
  }
  for (const d of deals) delete d.srcIndex;
}

// ---------------------------------------------------------------- reports
const REPORT_DATE_FORMAT = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

function normalizeReport(raw, i, at, { library = false } = {}) {
  const title = clean(raw.title);
  const publisher = clean(raw.publisher);
  const publisherType = clean(raw.publisher_type);
  const kind = clean(raw.kind);
  const date = clean(raw.date);
  const url = clean(raw.url);

  if (!title) err(`${at}: "title" is required`);
  if (!library && !publisher) err(`${at}: "publisher" is required`);
  if (!library && !PUB_TYPES.includes(publisherType)) err(`${at}: publisher_type "${raw.publisher_type}" must be one of ${PUB_TYPES.join(', ')}`);
  if (!library && !REPORT_KINDS.includes(kind)) err(`${at}: kind "${raw.kind}" must be one of ${REPORT_KINDS.join(', ')}`);
  if (!validDate(date, { dayRequired: !library })) err(`${at}: date "${raw.date}" is not a real date`);
  if (!library && !isHttpUrl(url)) err(`${at}: url must be an http(s) URL (got "${raw.url}")`);

  const tags = [];
  for (const t of list(raw.tags)) {
    const tag = clean(t).toLowerCase();
    if (tag && !tags.includes(tag)) tags.push(tag);
  }
  const keyStats = list(raw.key_stats)
    .map((k) => ({ label: clean(k?.label), value: typeof k?.value === 'number' ? String(k.value) : clean(k?.value) }))
    .filter((k) => k.label && k.value);

  const why = clean(raw.why);
  if (!library && why.length > 190) warn(`${at}: "why" is ${why.length} characters (keep it to one line)`);
  const themes = [];
  for (const t of list(raw.themes)) {
    const theme = clean(t);
    if (!REPORT_THEMES.includes(theme)) err(`${at}: theme "${t}" must be one of ${REPORT_THEMES.join(', ')}`);
    else if (!themes.includes(theme)) themes.push(theme);
  }
  if (!library && themes.length === 0) warn(`${at}: "${title}" has no theme`);

  const summary = clean(raw.summary);
  if (!library && !summary) warn(`${at}: "${title}" has no summary`);
  if (summary.length > 360) warn(`${at}: "${title}" summary is ${summary.length} characters`);

  const base = {
    title,
    publisher: library ? 'Gartner' : publisher,
    publisherType: library ? 'analyst' : publisherType,
    kind: library ? 'report' : kind,
    date,
    url,
    summary,
    tags,
    keyStats,
    why,
    themes,
    library,
    docKind: opt(raw.doc_kind),
    analysts: list(raw.analysts).map((a) => clean(a)).filter(Boolean),
  };
  return { index: i, raw, ...base };
}

const reportsSrc = readJson('reports.json');
// INCLUDE_LIBRARY=0 leaves the Gartner catalog out of the build, e.g. for a public deployment.
const librarySrc = process.env.INCLUDE_LIBRARY === '0' ? null : readJson('library.json', { optional: true });
const reports = [];
if (Array.isArray(reportsSrc) || Array.isArray(librarySrc)) {
  const ids = new Set();
  const urls = new Map();
  const titles = new Map();
  const add = (r) => {
    if (!r.title || !r.date) return;
    if (!r.library && (!r.publisher || !PUB_TYPES.includes(r.publisherType) || !REPORT_KINDS.includes(r.kind) || !isHttpUrl(r.url))) return;
    if (r.url) {
      const key = r.url.replace(/[#?].*$/, '').replace(/\/$/, '');
      if (urls.has(key)) warn(`reports.json[${r.index}]: "${r.title}" repeats the URL of entry ${urls.get(key)}`);
      else urls.set(key, r.index);
    }
    const titleKey = r.title.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (titles.has(titleKey)) warn(`${r.library ? 'library' : 'reports'}.json[${r.index}]: title "${r.title}" repeats entry ${titles.get(titleKey)}`);
    else titles.set(titleKey, r.index);
    reports.push({
      id: uniq(`r-${r.library ? 'lib-' : ''}${slug(r.title)}`, ids),
      title: r.title,
      publisher: r.publisher,
      publisherType: r.publisherType,
      kind: r.kind,
      date: r.date,
      url: r.url,
      summary: r.summary,
      why: r.why,
      themes: r.themes,
      tags: r.tags,
      keyStats: r.keyStats,
      library: r.library,
      docKind: r.docKind,
      analysts: r.analysts,
    });
  };

  for (const [i, raw] of (Array.isArray(reportsSrc) ? reportsSrc : []).entries()) {
    if (!raw || typeof raw !== 'object') {
      err(`reports.json[${i}]: entry is not an object`);
      continue;
    }
    add(normalizeReport(raw, i, `reports.json[${i}]`));
  }
  if (reportsSrc !== null && !Array.isArray(reportsSrc)) err('reports.json must be a list');

  for (const [i, raw] of (Array.isArray(librarySrc) ? librarySrc : []).entries()) {
    if (!raw || typeof raw !== 'object') {
      err(`library.json[${i}]: entry is not an object`);
      continue;
    }
    const docKind = clean(raw.doc_kind) || /^(Magic Quadrant|Market Guide|Hype Cycle|Strategic Roadmap|Predicts|Innovation Insight|Buyer's Guide|Vendor Rating|Competitive Landscape|Cool Vendors|Emerging Technologies|Tool:|Benchmark|Case Study|Research Note)/.exec(clean(raw.title))?.[1]?.replace(/:$/, '') || null;
    const published = clean(raw.published);
    const date = validDate(published, { dayRequired: false }) ? (published.length === 4 ? `${published}-01-01` : published.length === 7 ? `${published}-01` : published) : '';
    const authors = list(raw.analysts).map((a) => clean(a)).filter(Boolean);
    const doc = normalizeReport(
      {
        title: raw.title,
        date,
        summary: `Gartner ${docKind ?? 'research'}${date ? ` published ${REPORT_DATE_FORMAT.format(new Date(`${date}T00:00:00Z`))}` : ''}${authors.length ? `. Analysts: ${authors.join(', ')}.` : ''} Cataloged from a private report library; the document itself is not published here.`,
        tags: ['gartner', ...(docKind && docKind !== 'Research' ? [docKind.toLowerCase()] : []), ...list(raw.topics).map((t) => clean(t).toLowerCase()).filter(Boolean)],
        doc_kind: docKind,
        analysts: raw.analysts,
      },
      i,
      `library.json[${i}]`,
      { library: true },
    );
    if (!docKind) warn(`library.json[${i}]: could not tell the document kind of "${doc.title}"`);
    add(doc);
  }
  if (librarySrc !== null && !Array.isArray(librarySrc)) err('library.json must be a list');
}
reports.sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));

// ---------------------------------------------------------------- voices
const voicesSrc = readJson('voices.json');
const voices = [];
if (Array.isArray(voicesSrc)) {
  const ids = new Set();
  const names = new Map();
  const kindRank = (k) => (VOICE_KINDS.includes(k) ? VOICE_KINDS.indexOf(k) : VOICE_KINDS.length);
  for (const [i, raw] of voicesSrc.entries()) {
    const at = `voices.json[${i}]`;
    const name = clean(raw.name);
    const role = clean(raw.role);
    const firm = clean(raw.firm);
    const kind = clean(raw.kind);
    const focus = clean(raw.focus);
    const sourceUrl = opt(raw.source_url);
    if (!name) {
      err(`${at}: "name" is required`);
      continue;
    }
    if (names.has(name.toLowerCase())) {
      err(`${at}: "${name}" is already listed at index ${names.get(name.toLowerCase())}`);
      continue;
    }
    names.set(name.toLowerCase(), i);
    if (!role || !firm) err(`${at}: "${name}" needs a role and a firm`);
    if (!VOICE_KINDS.includes(kind)) err(`${at}: kind "${raw.kind}" must be one of ${VOICE_KINDS.join(', ')}`);
    if (!focus) warn(`${at}: "${name}" has no focus`);
    if (sourceUrl && !isHttpUrl(sourceUrl)) err(`${at}: "${name}" has an invalid source_url`);

    const outlets = list(raw.outlets)
      .map((o) => ({ name: clean(o?.name), url: clean(o?.url) }))
      .filter((o) => o.name && isHttpUrl(o.url));
    if (!outlets.length) warn(`${at}: "${name}" has no outlet with a valid URL`);
    for (const o of list(raw.outlets)) {
      if (clean(o?.name) && !isHttpUrl(clean(o?.url))) warn(`${at}: outlet "${clean(o?.name)}" has an invalid URL and was dropped`);
    }

    const recent = list(raw.recent)
      .map((r) => {
        const date = clean(r?.date);
        return {
          title: clean(r?.title),
          date: validDate(date, { dayRequired: false }) ? date : null,
          url: clean(r?.url),
        };
      })
      .filter((r) => r.title && isHttpUrl(r.url))
      .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));

    if (!VOICE_KINDS.includes(kind)) continue;
    voices.push({
      id: uniq(`v-${slug(name)}`, ids),
      name,
      role,
      firm,
      kind,
      focus,
      outlets,
      recent,
      sourceUrl,
      rank: kindRank(kind),
    });
  }
} else if (voicesSrc !== null) {
  err('voices.json must be a list');
}
voices.sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));

// ---------------------------------------------------------------- events
// Optional: a build without events.json simply ships an empty calendar.
const eventsSrc = readJson('events.json', { optional: true });
const events = [];
if (eventsSrc !== null && !Array.isArray(eventsSrc)) err('events.json must be a list');
{
  const ids = new Set();
  const urls = new Map();
  for (const [i, raw] of (Array.isArray(eventsSrc) ? eventsSrc : []).entries()) {
    const at = `events.json[${i}]`;
    if (!raw || typeof raw !== 'object') {
      err(`${at}: entry is not an object`);
      continue;
    }
    const name = clean(raw.name);
    const organizer = clean(raw.organizer);
    const kind = clean(raw.kind);
    const format = clean(raw.format) || 'in-person';
    const startDate = clean(raw.start_date);
    const endDate = opt(raw.end_date);
    const url = clean(raw.url);
    const cost = clean(raw.cost) || 'unknown';
    const platform = opt(raw.platform);
    const deadline = opt(raw.deadline);
    const why = clean(raw.why);
    if (!name) err(`${at}: "name" is required`);
    if (!organizer) err(`${at}: "${name || 'event'}" needs an "organizer"`);
    if (!EVENT_KINDS.includes(kind)) err(`${at}: kind "${raw.kind}" must be one of ${EVENT_KINDS.join(', ')}`);
    if (!EVENT_FORMATS.includes(format)) err(`${at}: format "${raw.format}" must be one of ${EVENT_FORMATS.join(', ')}`);
    if (!EVENT_COSTS.includes(cost)) err(`${at}: cost "${raw.cost}" must be one of ${EVENT_COSTS.join(', ')}`);
    if (platform && !EVENT_PLATFORMS.includes(platform)) err(`${at}: platform "${raw.platform}" must be one of ${EVENT_PLATFORMS.join(', ')}`);
    if (!validDate(startDate)) err(`${at}: "start_date" "${raw.start_date}" is not a real date`);
    if (endDate !== null && !validDate(endDate)) err(`${at}: "end_date" "${raw.end_date}" is not a real date`);
    if (validDate(startDate) && endDate !== null && validDate(endDate) && endDate < startDate) err(`${at}: "end_date" is before "start_date"`);
    if (deadline !== null && !validDate(deadline)) err(`${at}: "deadline" "${raw.deadline}" is not a real date`);
    if (!isHttpUrl(url)) err(`${at}: url must be an http(s) URL (got "${raw.url}")`);
    if (!why) warn(`${at}: "${name}" has no "why"`);
    if (why.length > 190) warn(`${at}: "why" is ${why.length} characters (keep it to one line)`);
    if (deadline !== null && validDate(deadline) && deadline < dataAsOf) warn(`${at}: "${name}" has a "deadline" before dataAsOf ${dataAsOf}; drop it or update it`);
    // An event that ended before the as-of date is stale: the page hides it as past, so it only misleads the counts.
    if (validDate(startDate) && (validDate(endDate ?? '') ? endDate : startDate) < dataAsOf) {
      warn(`${at}: "${name}" ended before dataAsOf ${dataAsOf}; remove it`);
    }
    // One page can announce several events, such as an organiser's upcoming-events list; the same page and the same start day is a double entry.
    if (url) {
      const days = urls.get(url) ?? new Set();
      if (days.has(startDate)) warn(`${at}: "${name}" repeats the URL and start date of an earlier event`);
      days.add(startDate);
      urls.set(url, days);
    }
    if (!name || !validDate(startDate) || !EVENT_KINDS.includes(kind) || !isHttpUrl(url)) continue;

    const country = opt(raw.country);
    const region = format === 'virtual' || !country ? 'online' : (REGION_OF[country] ?? 'other');
    if (country && region === 'other') warn(`${at}: "${name}" is in "${country}", which is not in the region list; it is filed under Elsewhere`);
    events.push({
      id: uniq(`e-${startDate}-${slug(name)}`, ids),
      name,
      organizer,
      kind,
      format,
      startDate,
      endDate,
      city: opt(raw.city),
      country,
      region,
      audience: clean(raw.audience),
      why,
      cost,
      deadline,
      deadlineNote: opt(raw.deadline_note),
      platform,
      url,
      sourceName: clean(raw.source_name) || host(url),
    });
  }
}
events.sort((a, b) => a.startDate.localeCompare(b.startDate) || a.name.localeCompare(b.name));

// ---------------------------------------------------------------- changelog
const changelogSrc = readJson('changelog.json', { optional: true });
const changelog = [];
for (const [i, raw] of (Array.isArray(changelogSrc) ? changelogSrc : []).entries()) {
  const at = `changelog.json[${i}]`;
  const entryDate = clean(raw.date);
  if (!validDate(entryDate)) { err(`${at}: "${raw.date}" is not a real date`); continue; }
  const added = raw.added ?? {};
  for (const key of ['deals', 'reports', 'voices', 'vendors', 'events']) {
    if (added[key] !== undefined && !(Number.isInteger(added[key]) && added[key] >= 0)) err(`${at}: added.${key} must be a whole number, zero or more`);
  }
  changelog.push({
    date: entryDate,
    title: clean(raw.title) || `Edition of ${entryDate}`,
    summary: clean(raw.summary),
    added: { deals: added.deals ?? 0, reports: added.reports ?? 0, voices: added.voices ?? 0, vendors: added.vendors ?? 0, events: added.events ?? 0 },
    highlights: list(raw.highlights).map((h) => clean(h)).filter(Boolean).slice(0, 8),
  });
}
changelog.sort((a, b) => b.date.localeCompare(a.date));
if (changelog.length > 1) {
  for (let i = 1; i < changelog.length; i++) {
    if (changelog[i].date === changelog[i - 1].date) err(`changelog.json: two editions dated ${changelog[i].date}`);
  }
}

if (errors.length) {
  console.error(`\nData build failed with ${errors.length} error${errors.length === 1 ? '' : 's'}:\n`);
  for (const message of errors) console.error(`  ✗ ${message}`);
  if (warnings.length) console.error(`\n(${warnings.length} warning${warnings.length === 1 ? '' : 's'} not shown — fix the errors first)\n`);
  process.exit(1);
}

mkdirSync(OUT, { recursive: true });
const strip = ({ rank, ...rest }) => rest;
const write = (name, value) => writeFileSync(join(OUT, name), JSON.stringify(value));

const meta = {
  generatedAt: new Date().toISOString(),
  dataAsOf,
  windowStart,
  ...(eventsArea ? { eventsArea } : {}),
  ...(eventsAsOf !== dataAsOf ? { eventsAsOf } : {}),
  counts: {
    deals: deals.length,
    vendors: vendors.length,
    segments: segments.length,
    reports: reports.length,
    voices: voices.length,
    library: reports.filter((r) => r.library).length,
    events: events.length,
  },
};
write('meta.json', meta);
write('segments.json', segments);
write('vendors.json', vendors);
write('deals.json', deals);
write('reports.json', reports);
write('voices.json', voices.map(strip));
write('changelog.json', changelog);
write('events.json', events);

// One RSS item per edition, so the digest can be followed in any feed reader.
const escapeXml = (text) => String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
const rssDate = (day) => new Date(`${day}T09:00:00Z`).toUTCString();
const shortDate = (day) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

// Each edition also names the busiest buyers and the voices that published most recently,
// read from the data as it stood on that edition's date.
const editionDigest = (editionDate) => {
  const since = new Date(Date.parse(`${editionDate}T00:00:00Z`) - 90 * 86400000).toISOString().slice(0, 10);
  const buyers = new Map();
  let moved = 0;
  for (const d of deals) {
    if (d.status === 'talks' || !['strategic', 'pe', 'merger'].includes(d.type) || !d.securityTarget) continue;
    if (d.date < since || d.date > editionDate) continue;
    moved += 1;
    const key = d.acquirer.toLowerCase();
    buyers.set(key, { name: d.acquirer, count: (buyers.get(key)?.count ?? 0) + 1 });
  }
  const busiest = [...buyers.values()].filter((b) => b.count > 1).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, 4);
  const activeLine = busiest.length
    ? `Most active buyers in the 90 days to ${shortDate(editionDate)}: ${busiest.map((b) => `${b.name} (${b.count})`).join(', ')}.`
    : `No buyer made more than one acquisition in the 90 days to ${shortDate(editionDate)}.`;
  const published = voices
    .map((v) => ({ name: v.name, firm: v.firm, date: v.recent.map((r) => r.date).filter((date) => date && date <= editionDate).sort().at(-1) }))
    .filter((v) => v.date)
    .sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name))
    .slice(0, 5);
  return {
    buyers: moved ? activeLine : '',
    voices: published.length ? `Recently published: ${published.map((v) => `${v.name} (${v.firm}), ${shortDate(v.date)}`).join('; ')}.` : '',
  };
};

const items = changelog.map((e) => {
  const digest = editionDigest(e.date);
  // The description is HTML escaped as a whole, as RSS 2.0 requires.
  const parts = [];
  const added = Object.entries(e.added).filter(([, n]) => n > 0).map(([key, n]) => `+${n} ${n === 1 ? key.replace(/s$/, '') : key}`);
  if (added.length) parts.push(added.join(', '));
  if (e.summary) parts.push(e.summary);
  if (digest.buyers) parts.push(digest.buyers);
  if (digest.voices) parts.push(digest.voices);
  if (e.highlights.length) parts.push(`<ul>${e.highlights.map((h) => `<li>${h}</li>`).join('')}</ul>`);
  return `    <item>
      <title>${escapeXml(`${e.title} (${e.date})`)}</title>
      <link>${SITE_URL}</link>
      <guid isPermaLink="false">${escapeXml(`cyber-market-pulse-${e.date}`)}</guid>
      <pubDate>${rssDate(e.date)}</pubDate>
      <description>${escapeXml(parts.join('<br><br>'))}</description>
    </item>`;
});
writeFileSync(
  join(OUT, '..', 'digest.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Cyber Market Pulse</title>
    <link>${SITE_URL}</link>
    <atom:link href="${SITE_URL}digest.xml" rel="self" type="application/rss+xml"/>
    <description>One item per edition of Cyber Market Pulse: new deals, the most active buyers, new reports and voices.</description>
    <language>en-us</language>
${items.join('\n')}
  </channel>
</rss>
`,
);

for (const message of warnings) console.warn(`  ! ${message}`);
console.log(
  `Data built: ${meta.counts.deals} deals (${deals.at(-1)?.date ?? '—'} to ${deals[0]?.date ?? '—'}), ${meta.counts.vendors} vendors across ${meta.counts.segments} segments, ${meta.counts.reports} reports (${meta.counts.library} from the library), ${meta.counts.voices} voices, ${meta.counts.events} events. As of ${dataAsOf}.`,
);
console.log(`${warnings.length} warning${warnings.length === 1 ? '' : 's'}.`);
