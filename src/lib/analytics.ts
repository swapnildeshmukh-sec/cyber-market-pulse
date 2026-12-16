import type { ChangelogEntry, Deal, DealStatus, DealType, LayerId, Segment, Vendor, Voice } from '../types';
import { fmtDate, fmtMoney, fmtMonth, fmtPct, fmtQuarter } from './format';
import { DEAL_TYPES, LAYER_ORDER, TYPE_META } from './palette';

export const MNA_TYPES: DealType[] = ['strategic', 'pe', 'merger'];
export const MNA_PARAM = MNA_TYPES.join(',');

/** An ownership change: a strategic acquisition, a PE buyout, or a merger. Excludes venture rounds and IPOs. */
export function isMna(deal: Deal): boolean {
  return deal.type === 'strategic' || deal.type === 'pe' || deal.type === 'merger';
}

/** A deal that was announced or has closed. Reported talks are listed, never counted. */
export function isTracked(deal: Deal): boolean {
  return deal.status !== 'talks';
}

/** A deal that belongs in the figures: announced or closed, and the target is a security company. */
export function inHeadline(deal: Deal): boolean {
  return isTracked(deal) && deal.securityTarget;
}

/** An ownership deal that belongs in the figures. */
export const isHeadlineMna = (deal: Deal): boolean => isMna(deal) && inHeadline(deal);

export const REPORT_THEMES: { id: string; label: string }[] = [
  { id: 'ma-consolidation', label: 'M&A and consolidation' },
  { id: 'venture-funding', label: 'Venture funding' },
  { id: 'ai-security', label: 'AI security' },
  { id: 'market-sizing', label: 'Market sizing' },
  { id: 'ciso-budgets', label: 'CISO budgets' },
  { id: 'threat-landscape', label: 'Threat landscape' },
  { id: 'israel-ecosystem', label: 'Israeli cyber ecosystem' },
  { id: 'public-sector', label: 'Government, grants and defense' },
  { id: 'operating-playbook', label: 'Operating playbook' },
  { id: 'regulation', label: 'Regulation' },
];

export const DEAL_STATUS_LABEL: Record<DealStatus, string> = { announced: 'announced', closed: 'closed', talks: 'reported talks' };

export function quarterOf(date: string): string {
  const month = Number(date.slice(5, 7));
  return `${date.slice(0, 4)}-Q${Math.floor((month - 1) / 3) + 1}`;
}

/** Every quarter from the one containing `start` through the one containing `end`, ascending. */
export function quartersBetween(start: string, end: string): string[] {
  const out: string[] = [];
  let year = Number(start.slice(0, 4));
  let quarter = Math.floor((Number(start.slice(5, 7)) - 1) / 3);
  const endYear = Number(end.slice(0, 4));
  const endQuarter = Math.floor((Number(end.slice(5, 7)) - 1) / 3);
  if (!Number.isFinite(year) || !Number.isFinite(quarter) || !Number.isFinite(endYear) || !Number.isFinite(endQuarter)) return out;
  while (year < endYear || (year === endYear && quarter <= endQuarter)) {
    out.push(`${year}-Q${quarter + 1}`);
    quarter += 1;
    if (quarter === 4) {
      quarter = 0;
      year += 1;
    }
  }
  return out;
}

/** True when the as-of date falls inside the quarter but before its last day, so the bar is incomplete. */
export function isPartialQuarter(quarter: string, asOf: string): boolean {
  if (quarterOf(asOf) !== quarter) return false;
  const year = Number(quarter.slice(0, 4));
  const lastMonth = Number(quarter.slice(-1)) * 3;
  const lastDay = new Date(Date.UTC(year, lastMonth, 0)).getUTCDate();
  return asOf < `${year}-${String(lastMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
}

export interface QuarterRow {
  quarter: string;
  label: string;
  total: number;
  strategic: number;
  pe: number;
  merger: number;
  investment: number;
  ipo: number;
}

export function dealsByQuarter(deals: Deal[], windowStart: string, asOf: string): QuarterRow[] {
  deals = deals.filter(inHeadline);
  const rows = new Map<string, QuarterRow>();
  for (const quarter of quartersBetween(windowStart, asOf)) {
    rows.set(quarter, { quarter, label: fmtQuarter(quarter), total: 0, strategic: 0, pe: 0, merger: 0, investment: 0, ipo: 0 });
  }
  for (const deal of deals) {
    const row = rows.get(quarterOf(deal.date));
    if (!row) continue;
    row[deal.type] += 1;
    row.total += 1;
  }
  return [...rows.values()];
}

export interface ValueStats {
  count: number;
  disclosed: number;
  totalUsdM: number;
  medianUsdM: number | null;
  minUsdM: number | null;
  maxUsdM: number | null;
}

export function valueStats(deals: Deal[]): ValueStats {
  const values = deals
    .map((d) => d.valueUsdM)
    .filter((v): v is number => typeof v === 'number' && v > 0)
    .sort((a, b) => a - b);
  const median = values.length
    ? values.length % 2
      ? values[(values.length - 1) / 2]
      : (values[values.length / 2 - 1] + values[values.length / 2]) / 2
    : null;
  return {
    count: deals.length,
    disclosed: values.length,
    totalUsdM: values.reduce((sum, v) => sum + v, 0),
    medianUsdM: median,
    minUsdM: values.length ? values[0] : null,
    maxUsdM: values.length ? values[values.length - 1] : null,
  };
}

export function typeShare(deals: Deal[]): Record<DealType, number> {
  deals = deals.filter(inHeadline);
  const share: Record<DealType, number> = { strategic: 0, pe: 0, merger: 0, investment: 0, ipo: 0 };
  for (const deal of deals) share[deal.type] += 1;
  return share;
}

export interface SegmentStat {
  id: string;
  name: string;
  shortName: string;
  layer: LayerId;
  deals: number;
  mna: number;
  disclosedUsdM: number;
  disclosedCount: number;
  vendorCount: number;
  topAcquirer: string | null;
  topAcquirerCount: number;
}

export function segmentStats(deals: Deal[], segments: Segment[], vendors: Vendor[]): SegmentStat[] {
  deals = deals.filter(inHeadline);
  return segments.map((segment) => {
    const inSegment = deals.filter((d) => d.segment === segment.id);
    const buyers = new Map<string, { name: string; count: number }>();
    for (const deal of inSegment) {
      if (!isMna(deal)) continue;
      const key = deal.acquirer.toLowerCase();
      const entry = buyers.get(key);
      if (entry) entry.count += 1;
      else buyers.set(key, { name: deal.acquirer, count: 1 });
    }
    const top = [...buyers.values()].sort((a, b) => b.count - a.count)[0];
    const disclosed = valueStats(inSegment.filter(isMna));
    return {
      id: segment.id,
      name: segment.name,
      shortName: segment.shortName,
      layer: segment.layer,
      deals: inSegment.length,
      mna: disclosed.count,
      disclosedUsdM: disclosed.totalUsdM,
      disclosedCount: disclosed.disclosed,
      vendorCount: vendors.filter((v) => v.segment === segment.id).length,
      topAcquirer: top?.name ?? null,
      topAcquirerCount: top?.count ?? 0,
    };
  });
}

export interface AcquirerStat {
  name: string;
  count: number;
  disclosedUsdM: number;
  disclosedCount: number;
  types: DealType[];
  latest: string;
  targets: string[];
}

export function topAcquirers(deals: Deal[], limit: number): AcquirerStat[] {
  deals = deals.filter(inHeadline);
  const map = new Map<string, AcquirerStat>();
  for (const deal of [...deals].sort((a, b) => b.date.localeCompare(a.date))) {
    const key = deal.acquirer.trim().toLowerCase();
    const entry = map.get(key);
    if (entry) {
      entry.count += 1;
      if (!entry.types.includes(deal.type)) entry.types.push(deal.type);
      entry.targets.push(deal.target);
      if (deal.valueUsdM) {
        entry.disclosedUsdM += deal.valueUsdM;
        entry.disclosedCount += 1;
      }
    } else {
      map.set(key, {
        name: deal.acquirer.trim(),
        count: 1,
        disclosedUsdM: deal.valueUsdM ?? 0,
        disclosedCount: deal.valueUsdM ? 1 : 0,
        types: [deal.type],
        latest: deal.date,
        targets: [deal.target],
      });
    }
  }
  return [...map.values()]
    .sort((a, b) => b.count - a.count || b.disclosedUsdM - a.disclosedUsdM || a.name.localeCompare(b.name))
    .slice(0, limit);
}

export interface PeriodCompare {
  year: number;
  previousYear: number;
  current: number;
  previous: number;
  changePct: number | null;
}

/** Counts in the as-of year from 1 January through the as-of day, against the identical window a year earlier. */
export function samePeriodComparison(deals: Deal[], asOf: string, filter: (d: Deal) => boolean = isMna): PeriodCompare | null {
  deals = deals.filter(inHeadline);
  const year = Number(asOf.slice(0, 4));
  if (!Number.isFinite(year)) return null;
  const monthDay = asOf.slice(4);
  const count = (y: number): number =>
    deals.filter((d) => filter(d) && d.date >= `${y}-01-01` && d.date <= `${y}${monthDay}`).length;
  const current = count(year);
  const previous = count(year - 1);
  return {
    year,
    previousYear: year - 1,
    current,
    previous,
    changePct: previous ? Math.round(((current - previous) / previous) * 100) : null,
  };
}

export interface Insight {
  id: string;
  title: string;
  body: string;
  href: string;
  cta: string;
}

const clamp = (s: string, max: number): string => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);

/** Every insight is computed from the loaded deals; nothing here is hand-written, so the numbers on screen always match the table. */
export function buildInsights(deals: Deal[], segments: Segment[], windowStart: string, asOf: string): Insight[] {
  deals = deals.filter(inHeadline);
  const out: Insight[] = [];
  const mna = deals.filter(isMna);
  const mnaStats = valueStats(mna);
  const pace = samePeriodComparison(deals, asOf);

  if (pace) {
    const verb =
      pace.changePct === null
        ? 'no comparison for the same period last year'
        : pace.changePct === 0
          ? 'level with the same period last year'
          : `${pace.changePct > 0 ? 'up' : 'down'} ${Math.abs(pace.changePct)}% on the same period last year (${pace.previous})`;
    out.push({
      id: 'pace',
      title: `${pace.year} pace: ${pace.current} M&A deals tracked through ${fmtDate(asOf)}`,
      body: `${verb}. Announced dates, ${windowStart} onward.`,
      href: `#/deals?year=${pace.year}&type=${MNA_PARAM}`,
      cta: 'See this year’s deals',
    });
  }

  if (mnaStats.maxUsdM && mna.length) {
    const largest = mna.reduce((a, b) => ((b.valueUsdM ?? 0) > (a.valueUsdM ?? 0) ? b : a));
    out.push({
      id: 'largest',
      title: `Largest disclosed deal: ${fmtMoney(largest.valueUsdM)}`,
      body: `${largest.acquirer} agreed to acquire ${largest.target} on ${fmtDate(largest.date)}.`,
      href: `#/deals?q=${encodeURIComponent(largest.target)}`,
      cta: 'See this deal',
    });
  }

  const bySegment = segmentStats(deals, segments, [])
    .filter((s) => s.mna > 0)
    .sort((a, b) => b.mna - a.mna);
  if (bySegment.length) {
    const [top] = bySegment;
    const buyer = top.topAcquirer ? ` ${top.topAcquirer} was the most active buyer there with ${top.topAcquirerCount}.` : '';
    out.push({
      id: 'segment',
      title: `Busiest segment: ${top.name}`,
      body: `${top.mna} of ${mna.length} tracked M&A deals (${fmtPct(top.mna, mna.length)}) landed in ${top.name}.${buyer}`,
      href: `#/deals?segment=${top.id}&type=${MNA_PARAM}`,
      cta: 'See segment deals',
    });
  }

  const buyers = topAcquirers(mna, 2).filter((a) => a.count >= 2);
  if (buyers.length === 2) {
    const [a, b] = buyers;
    const detail = (x: AcquirerStat): string =>
      `${x.count}${x.disclosedCount ? `, ${fmtMoney(x.disclosedUsdM)} disclosed across ${x.disclosedCount}` : ''}`;
    out.push({
      id: 'serial',
      title: `${a.name} and ${b.name} are the most active buyers`,
      body: `${a.name}: ${detail(a)}. ${b.name}: ${detail(b)}.`,
      href: `#/deals?type=${MNA_PARAM}&q=${encodeURIComponent(a.name)}`,
      cta: `See ${a.name}`,
    });
  } else if (buyers.length === 1 && buyers[0].count >= 3) {
    const [a] = buyers;
    out.push({
      id: 'serial',
      title: `${a.name} is running the busiest roll-up`,
      body: `${a.count} acquisitions since ${windowStart.slice(0, 4)}: ${clamp(a.targets.join(', '), 140)}.`,
      href: `#/deals?type=${MNA_PARAM}&q=${encodeURIComponent(a.name)}`,
      cta: 'See the deals',
    });
  }

  const share = typeShare(deals);
  if (mna.length) {
    const pe = deals.filter((d) => d.type === 'pe');
    const peStats = valueStats(pe);
    out.push({
      id: 'pe',
      title: `Private equity took ${fmtPct(share.pe, mna.length)} of M&A`,
      body: `${share.pe} of ${mna.length} tracked M&A deals were PE buyouts${peStats.disclosed ? `, with ${fmtMoney(peStats.totalUsdM)} disclosed across ${peStats.disclosed} of them` : ''}.`,
      href: '#/deals?type=pe',
      cta: 'See PE deals',
    });
  }

  if (mnaStats.medianUsdM) {
    out.push({
      id: 'median',
      title: `Median disclosed M&A deal: ${fmtMoney(mnaStats.medianUsdM)}`,
      body: `${mnaStats.disclosed} of ${mna.length} M&A deals disclosed a value, from ${fmtMoney(mnaStats.minUsdM)} to ${fmtMoney(mnaStats.maxUsdM)}.`,
      href: `#/deals?type=${MNA_PARAM}`,
      cta: 'See M&A deals',
    });
  }

  const quarters = dealsByQuarter(deals, windowStart, asOf).filter((q) => !isPartialQuarter(q.quarter, asOf));
  const peak = [...quarters].sort((a, b) => b.total - a.total)[0];
  if (peak && peak.total > 0) {
    const lead = DEAL_TYPES.filter((t) => peak[t] > 0).sort((a, b) => peak[b] - peak[a])[0];
    out.push({
      id: 'peak',
      title: `${peak.label} was the busiest full quarter`,
      body: `${peak.total} deals were announced, led by ${TYPE_META[lead].label.toLowerCase()} deals.`,
      href: `#/deals?quarter=${peak.quarter}`,
      cta: 'See that quarter',
    });
  }

  if (share.investment) {
    const rounds = valueStats(deals.filter((d) => d.type === 'investment'));
    out.push({
      id: 'venture',
      title: `${share.investment} venture rounds tracked, ${fmtMoney(rounds.totalUsdM)} raised`,
      body: `Largest round: ${deals
        .filter((d) => d.type === 'investment')
        .reduce((a, b) => ((b.valueUsdM ?? 0) > (a.valueUsdM ?? 0) ? b : a))
        .target.replace(/^(.)/, (c) => c.toUpperCase())}.`,
      href: '#/deals?type=investment',
      cta: 'See rounds',
    });
  }

  return out;
}

function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(inc|llc|ltd|limited|corp|corporation|co|company|technologies|labs)\b\.?/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Deals in the dataset whose target is this vendor. Handles "Wiz" vs "Wiz, Inc." style differences. */
export function dealsForVendor(deals: Deal[], vendorName: string): Deal[] {
  const needle = normalizeName(vendorName);
  if (!needle) return [];
  return deals
    .filter((d) => {
      const hay = normalizeName(d.target);
      if (hay === needle) return true;
      const [shorter, longer] = hay.length < needle.length ? [hay, needle] : [needle, hay];
      return shorter.length >= 4 && longer.startsWith(`${shorter} `);
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function layerOrderIndex(layer: LayerId): number {
  return LAYER_ORDER.indexOf(layer);
}

// ---------------------------------------------------------------- time windows and what moved

function quarterStart(iso: string): string {
  const [year, q] = quarterOf(iso).split('-Q');
  return `${year}-${String((Number(q) - 1) * 3 + 1).padStart(2, '0')}-01`;
}

export interface WindowStat {
  id: 'all' | 'year' | 'quarter';
  label: string;
  range: string;
  deals: number;
  disclosedUsdM: number | null;
  disclosedCount: number;
}

/** Ownership deals in three windows: since the window start, the last twelve months, and the quarter in progress. */
export function windowStats(deals: Deal[], windowStart: string, asOf: string): WindowStat[] {
  const mna = deals.filter(isHeadlineMna);
  const windows = [
    { id: 'all' as const, label: `Since ${fmtMonth(windowStart)}`, from: windowStart },
    { id: 'year' as const, label: 'Last 12 months', from: `${Number(asOf.slice(0, 4)) - 1}${asOf.slice(4)}` },
    { id: 'quarter' as const, label: 'This quarter to date', from: quarterStart(asOf) },
  ];
  return windows.map((window) => {
    const stats = valueStats(mna.filter((d) => d.date >= window.from && d.date <= asOf));
    return {
      id: window.id,
      label: window.label,
      range: `${fmtMonth(window.from)} to ${fmtMonth(asOf)}`,
      deals: stats.count,
      disclosedUsdM: stats.disclosed ? stats.totalUsdM : null,
      disclosedCount: stats.disclosed,
    };
  });
}

/** The largest disclosed ownership deal, so a total can also be shown without it. */
export function largestDeal(deals: Deal[]): Deal | null {
  return deals
    .filter(isHeadlineMna)
    .reduce<Deal | null>((best, d) => (d.valueUsdM !== null && (best?.valueUsdM ?? 0) < d.valueUsdM ? d : best), null);
}

/** Vendors whose ownership deal, agreed or closed, is dated within `days` before the as-of date. */
export function recentlyMoved(deals: Deal[], vendors: Vendor[], asOf: string, days: number): Set<string> {
  const since = new Date(Date.UTC(Number(asOf.slice(0, 4)), Number(asOf.slice(5, 7)) - 1, Number(asOf.slice(8, 10)) - days))
    .toISOString()
    .slice(0, 10);
  const moves = deals.filter((d) => isTracked(d) && isMna(d) && d.date >= since && d.date <= asOf);
  return new Set(vendors.filter((v) => dealsForVendor(moves, v.name).length).map((v) => v.name));
}

/** Buyers and how many deals each has in the table, most first. */
export function buyerCounts(deals: Deal[]): { name: string; count: number }[] {
  const counts = new Map<string, { name: string; count: number }>();
  for (const deal of deals) {
    if (!isHeadlineMna(deal)) continue;
    const key = deal.acquirer.trim().toLowerCase();
    const entry = counts.get(key);
    if (entry) entry.count += 1;
    else counts.set(key, { name: deal.acquirer.trim(), count: 1 });
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** The newest dated piece a voice has published, or null when none of their items carries a date. */
export function lastPublished(voice: Voice): string | null {
  const dates = voice.recent.map((item) => item.date).filter((date): date is string => Boolean(date));
  return dates.sort().at(-1) ?? null;
}

/** What an edition added, as one line: "+2 deals · +1 vendor". */
export function addedLabel(added: ChangelogEntry['added']): string {
  return (
    Object.entries(added)
      .filter(([, n]) => n > 0)
      .map(([key, n]) => `+${n} ${n === 1 ? key.replace(/s$/, '') : key}`)
      .join(' · ') || 'No new items'
  );
}
