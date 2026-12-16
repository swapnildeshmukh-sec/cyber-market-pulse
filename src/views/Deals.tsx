import { useMemo, useState } from 'react';
import type { DataBundle, Deal, ValueBasis } from '../types';
import { DEAL_STATUS_LABEL, buyerCounts, dealsByQuarter, inHeadline, isHeadlineMna, isPartialQuarter, isTracked, valueStats } from '../lib/analytics';
import { fmtDate, fmtMoney, fmtPct, fmtQuarter } from '../lib/format';
import { downloadCsv } from '../lib/csv';
import { DEAL_TYPES, TYPE_META } from '../lib/palette';
import { href, listParam, toggleInList, useQuery } from '../lib/router';
import { QuarterChart, RankChart } from '../components/charts';
import { Badge, Chip, Empty, Legend, PageHeader, Panel, SearchBox, SourceLink } from '../components/ui';

type SortKey = 'date' | 'acquirer' | 'target' | 'type' | 'segment' | 'valueUsdM' | 'status';
interface Sort {
  key: SortKey;
  dir: 'asc' | 'desc';
}

const COLUMNS: { key: SortKey; label: string; className?: string }[] = [
  { key: 'date', label: 'Date' },
  { key: 'target', label: 'Deal' },
  { key: 'type', label: 'Type' },
  { key: 'segment', label: 'Segment' },
  { key: 'valueUsdM', label: 'Value', className: 'num' },
  { key: 'status', label: 'Status' },
];

// The first click on a column sorts it the way it is usually read: newest and largest first.
const FIRST_DIR: Record<SortKey, Sort['dir']> = { date: 'desc', valueUsdM: 'desc', acquirer: 'asc', target: 'asc', type: 'asc', segment: 'asc', status: 'asc' };

function compare(a: Deal, b: Deal, sort: Sort): number {
  const dir = sort.dir === 'asc' ? 1 : -1;
  const recentFirst = b.date.localeCompare(a.date);
  switch (sort.key) {
    case 'date':
      return a.date.localeCompare(b.date) * dir || a.target.localeCompare(b.target);
    case 'valueUsdM':
      if (a.valueUsdM === null || b.valueUsdM === null) return a.valueUsdM === b.valueUsdM ? recentFirst : a.valueUsdM === null ? 1 : -1;
      return (a.valueUsdM - b.valueUsdM) * dir || recentFirst;
    case 'type':
    case 'segment':
    case 'status':
      return a[sort.key].localeCompare(b[sort.key]) * dir || recentFirst;
    default:
      return a[sort.key].localeCompare(b[sort.key]) * dir || recentFirst;
  }
}

const CSV_HEAD = ['date', 'acquirer', 'target', 'type', 'segment', 'value_usd_m', 'value_basis', 'value_note', 'security_target', 'status', 'headline', 'multiple', 'multiple_source', 'source', 'source_url', 'second_source', 'second_source_url', 'confidence'];

/** How the price is known, shown next to the value when it is not a price the companies stated. */
const VALUE_BASIS_LABEL: Record<ValueBasis, string> = { disclosed: '', reported: 'reported', 'up-to': 'up to', 'excl-earnout': 'excl. earnout' };
const VALUE_BASIS_TITLE: Record<ValueBasis, string> = {
  disclosed: 'Price stated by the companies or in an official filing',
  reported: 'Reported by the press or by sources; not confirmed by the companies',
  'up-to': 'A maximum that includes earnouts or other contingent amounts',
  'excl-earnout': 'Leaves out a contingent part of the price',
};
const STATUS_TITLE: Record<Deal['status'], string> = {
  closed: 'A completion was reported, or the acquired company\u2019s own website now points to the buyer. A deal can be closed on the date shown when the first report already said it had completed.',
  announced: 'Announced; no report of a completion was found',
  talks: 'Reported to be under discussion; nothing is signed or announced',
};

export function Deals({ data }: { data: DataBundle }) {
  const { deals, segments, meta } = data;
  const tracked = useMemo(() => deals.filter(isTracked), [deals]);
  const talks = deals.length - tracked.length;
  const [query, set, clear] = useQuery();
  const [sort, setSort] = useState<Sort>({ key: 'date', dir: 'desc' });

  const year = query.get('year');
  const types = listParam(query, 'type');
  const segment = query.get('segment');
  const buyer = query.get('buyer');
  const quarter = query.get('quarter');
  const status = query.get('status');
  const qRaw = query.get('q') ?? '';
  const q = qRaw.trim().toLowerCase();

  const years = useMemo(() => [...new Set(deals.map((d) => d.year))].sort((a, b) => b - a), [deals]);
  const segmentName = (id: string): string => segments.find((s) => s.id === id)?.name ?? id;
  const segmentShort = (id: string): string => segments.find((s) => s.id === id)?.shortName ?? segmentName(id);
  const buyers = useMemo(() => buyerCounts(deals), [deals]);
  const nonSecurity = useMemo(() => tracked.filter((d) => !d.securityTarget).length, [tracked]);
  const withMultiple = useMemo(() => tracked.filter((d) => d.multiple).length, [tracked]);

  const matches = (d: Deal, ignoreType: boolean): boolean =>
    (!year || String(d.year) === year) &&
    (ignoreType || types.length === 0 || types.includes(d.type)) &&
    (!segment || d.segment === segment) &&
    (!buyer || d.acquirer === buyer) &&
    (!quarter || d.quarter === quarter) &&
    (!status || d.status === status) &&
    (!q || [d.acquirer, d.target, d.headline].some((field) => field.toLowerCase().includes(q)));

  const baseRows = useMemo(() => deals.filter((d) => matches(d, true)), [deals, year, segment, status, q, buyer, quarter]); // prettier-ignore
  const rows = useMemo(() => deals.filter((d) => matches(d, false)), [deals, year, segment, status, q, types, buyer, quarter]); // prettier-ignore
  const sorted = useMemo(() => [...rows].sort((a, b) => compare(a, b, sort)), [rows, sort]);
  const mna = useMemo(() => rows.filter(isHeadlineMna), [rows]);
  const stats = useMemo(() => valueStats(rows.filter(inHeadline)), [rows]);
  const mnaStats = useMemo(() => valueStats(mna), [mna]);
  const peCount = mna.filter((d) => d.type === 'pe').length;
  // Rows that are listed but never counted, named in the totals strip so "in view" and "ownership deals" reconcile.
  const flagged = rows.filter((d) => !d.securityTarget).length;
  const inTalks = rows.filter((d) => d.status === 'talks').length;
  const inViewLabel = ['deals in view', flagged > 0 && `${flagged} flagged`, inTalks > 0 && `${inTalks} in talks`].filter(Boolean).join(', ');
  // A buyer reached from a row link may have no deal that counts, so the filter list must still offer it.
  const buyerOptions = useMemo(() => (buyer && !buyers.some((b) => b.name === buyer) ? [...buyers, { name: buyer, count: 0 }] : buyers), [buyers, buyer]);
  // Type counts ignore the type filter itself, so the other chips still show what is available to add.
  const typeCounts = useMemo(
    () => Object.fromEntries(DEAL_TYPES.map((type) => [type, baseRows.filter((d) => inHeadline(d) && d.type === type).length])) as Record<
      (typeof DEAL_TYPES)[number],
      number
    >,
    [baseRows],
  );

  // The charts follow the deals that count; the table also lists the flagged and unconfirmed ones.
  const counted = useMemo(() => rows.filter(inHeadline), [rows]);
  const bySegment = useMemo(() => {
    const counts = new Map<string, number>();
    for (const d of counted) counts.set(d.segment, (counts.get(d.segment) ?? 0) + 1);
    return [...counts.entries()]
      .map(([id, value]) => ({ key: id, name: segmentShort(id), value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);
  }, [counted, segments]);

  const quarters = useMemo(() => dealsByQuarter(counted, meta.windowStart, meta.dataAsOf), [counted, meta]);
  const partial = quarters.find((entry) => isPartialQuarter(entry.quarter, meta.dataAsOf))?.quarter ?? null;

  const filtering = !!year || types.length > 0 || !!segment || !!status || !!q || !!buyer || !!quarter;
  const onSort = (key: SortKey): void =>
    setSort((current) => (current.key === key ? { key, dir: current.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: FIRST_DIR[key] }));

  const exportCsv = (): void =>
    downloadCsv(`cyber-market-pulse-deals-${meta.dataAsOf}.csv`, CSV_HEAD, sorted.map((d) => [
      d.date,
      d.acquirer,
      d.target,
      d.type,
      d.segment,
      d.valueUsdM,
      d.valueBasis,
      d.valueNote,
      d.securityTarget,
      d.status,
      d.headline,
      d.multiple ? `${d.multiple.value}x ${d.multiple.basis}` : null,
      d.multiple?.url,
      d.sourceName,
      d.sourceUrl,
      d.corroboration?.name,
      d.corroboration?.url,
      d.confidence,
    ]));

  return (
    <div className="page">
      <PageHeader eyebrow="Deals" title="Acquisitions, buyouts, mergers and the rounds behind them.">
        <p>
          A curated set of {tracked.length} announced transactions since {fmtDate(meta.windowStart)}, classified by buyer type and
          market segment. Undisclosed values stay undisclosed — they are never estimated.
          {nonSecurity > 0 &&
            ` ${nonSecurity} of them have targets whose main business is not cybersecurity; they are listed, flagged, and kept out of every figure.`}
          {talks > 0 &&
            ` ${talks} ${talks === 1 ? 'deal is' : 'deals are'} only reported to be in talks; ${talks === 1 ? 'it is' : 'they are'} listed as such and counted in no figure.`}
          {withMultiple > 0 &&
            ` ${withMultiple} show a price-to-ARR or price-to-revenue multiple, only where one page states both the price and the target's own ARR or revenue.`}
        </p>
      </PageHeader>

      <div className="filters" role="group" aria-label="Deal filters">
        <div className="filter-row">
          <span className="filter-label">Type</span>
          <Chip active={types.length === 0} onClick={() => set({ type: null })}>
            All
          </Chip>
          {DEAL_TYPES.map((type) => (
            <Chip
              key={type}
              color={TYPE_META[type].color}
              active={types.includes(type)}
              onClick={() => set({ type: toggleInList(query, 'type', type).join(',') || null })}
              count={typeCounts[type]}
            >
              {TYPE_META[type].short}
            </Chip>
          ))}
          <span className="filter-spacer" />
          <label className="select">
            <span>Segment</span>
            <select value={segment ?? ''} onChange={(e) => set({ segment: e.target.value || null })}>
              <option value="">All segments</option>
              {segments.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="select">
            <span>Status</span>
            <select value={status ?? ''} onChange={(e) => set({ status: e.target.value || null })}>
              <option value="">Any status</option>
              <option value="announced">Announced</option>
              <option value="talks">Reported talks</option>
              <option value="closed">Closed</option>
            </select>
          </label>
          <label className="select">
            <span>Buyer</span>
            <select value={buyer ?? ''} onChange={(e) => set({ buyer: e.target.value || null })}>
              <option value="">All buyers</option>
              {buyerOptions.map((b) => (
                <option key={b.name} value={b.name}>
                  {b.name}
                  {b.count > 0 && ` (${b.count})`}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="filter-row">
          <span className="filter-label">Year</span>
          <Chip active={!year} onClick={() => set({ year: null })}>
            All years
          </Chip>
          {years.map((y) => (
            <Chip key={y} active={year === String(y)} onClick={() => set({ year: y })}>
              {y}
            </Chip>
          ))}
          <span className="filter-spacer" />
          <SearchBox value={qRaw} onChange={(value) => set({ q: value })} placeholder="Search acquirer, target or headline" />
          {quarter && (
            <Chip active onClick={() => set({ quarter: null })} title="Clear the quarter filter">
              Quarter: {fmtQuarter(quarter)} <span aria-hidden="true">×</span>
            </Chip>
          )}
          {filtering && (
            <button type="button" className="text-btn" onClick={clear}>
              Clear filters
            </button>
          )}
        </div>
      </div>

      <section className="stat-strip" aria-label="Totals for the filtered deals">
        <div className="stat">
          <span className="stat-value">{rows.length}</span>
          <span className="stat-label">{inViewLabel}</span>
        </div>
        <div className="stat">
          <span className="stat-value">{mna.length}</span>
          <span className="stat-label">ownership deals</span>
        </div>
        <div className="stat">
          <span className="stat-value">{fmtMoney(stats.disclosed ? stats.totalUsdM : null)}</span>
          <span className="stat-label">
            {stats.disclosed ? `disclosed across ${stats.disclosed} of ${rows.filter(inHeadline).length}` : 'no values disclosed'}
          </span>
        </div>
        <div className="stat">
          <span className="stat-value">{mnaStats.medianUsdM ? fmtMoney(mnaStats.medianUsdM) : '—'}</span>
          <span className="stat-label">median M&A deal</span>
        </div>
        <div className="stat">
          <span className="stat-value">{fmtPct(peCount, mna.length)}</span>
          <span className="stat-label">of M&A by private equity</span>
        </div>
        <button type="button" className="btn stat-action" onClick={exportCsv} disabled={!rows.length}>
          Export CSV ({rows.length})
        </button>
      </section>

      {rows.length > 0 && (
        <div className="grid grid--main">
          <Panel
            className="span-2"
            title="By quarter"
            sub={`Deals that count in the figures, among those in view · as of ${fmtDate(meta.dataAsOf)}`}
            actions={
              <Legend items={DEAL_TYPES.map((type) => ({ label: TYPE_META[type].short, color: TYPE_META[type].color }))} />
            }
          >
            <QuarterChart rows={quarters} partial={partial} />
          </Panel>
          <Panel title="By segment" sub={`Segments of the deals that count · as of ${fmtDate(meta.dataAsOf)}`}>
            <RankChart unit="Deals" rows={bySegment} />
          </Panel>
        </div>
      )}

      {rows.length === 0 ? (
        <Empty
          title="No deals match these filters"
          hint="Clear a filter or two, or search for a different company."
          action={
            <button type="button" className="btn" onClick={clear}>
              Clear filters
            </button>
          }
        />
      ) : (
        <Panel flush className="table-panel">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  {COLUMNS.map((column) => (
                    <th key={column.key} className={column.className} aria-sort={sort.key === column.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                        <button
                          type="button"
                          className="th-sort"
                          onClick={() => onSort(column.key)}
                          title={
                            sort.key === column.key
                              ? `Sorted by ${column.label.toLowerCase()}, ${sort.dir === 'asc' ? 'low to high' : 'high to low'}. Click to reverse.`
                              : `Sort by ${column.label.toLowerCase()}`
                          }
                        >
                        {column.label}
                        <span className={`sort-mark ${sort.key === column.key ? 'is-on' : ''}`} aria-hidden="true">
                          {sort.key === column.key ? (sort.dir === 'asc' ? '▲' : '▼') : '↕'}
                        </span>
                      </button>
                    </th>
                  ))}
                  <th>Source</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((deal) => (
                  <tr key={deal.id}>
                    <td className="nowrap">{fmtDate(deal.date)}</td>
                    <td className="cell-deal">
                      <span className="deal-line">
                        <strong>{deal.target}</strong>
                        <span className="feed-arrow" aria-hidden="true">
                          ←
                        </span>
                        <a className="text-link" href={href('/deals', { buyer: deal.acquirer })} title="Filter to this buyer">
                          {deal.acquirer}
                        </a>
                      </span>
                      <span className="deal-headline">
                        {deal.headline}
                      </span>
                    </td>
                    <td>
                      <Badge color={TYPE_META[deal.type].color} title={TYPE_META[deal.type].label}>
                        {TYPE_META[deal.type].short}
                      </Badge>
                    </td>
                    <td>
                      <a className="text-link" href={href('/deals', { segment: deal.segment })} title="Filter to this segment">
                        {segmentName(deal.segment)}
                      </a>
                      {!deal.securityTarget && (
                        <span className="flag" title="The target's primary business is not cybersecurity. The deal is listed but kept out of every figure.">
                          non-security target
                        </span>
                      )}
                    </td>
                    <td className={`num ${deal.valueUsdM ? '' : 'is-muted'}`} title={deal.valueNote ?? (deal.valueUsdM ? VALUE_BASIS_TITLE[deal.valueBasis] : undefined)}>
                      {deal.valueUsdM && deal.status === 'talks' ? `reported ${fmtMoney(deal.valueUsdM)}` : fmtMoney(deal.valueUsdM)}
                      {deal.valueUsdM && deal.status !== 'talks' && deal.valueBasis !== 'disclosed' && (
                        <span className="value-basis">{VALUE_BASIS_LABEL[deal.valueBasis]}</span>
                      )}
                      {deal.multiple && (
                        <a className="multiple" href={deal.multiple.url} target="_blank" rel="noopener noreferrer" title={`${deal.multiple.note}. Open the source.`}>
                          {deal.multiple.value}× {deal.multiple.basis === 'ARR' ? 'ARR' : 'revenue'}
                        </a>
                      )}
                    </td>
                    <td>
                      <span className={`status status--${deal.status}`} title={STATUS_TITLE[deal.status]}>
                        {DEAL_STATUS_LABEL[deal.status]}
                      </span>
                    </td>
                    <td>
                      <SourceLink url={deal.sourceUrl} name={deal.sourceName} />
                      {deal.corroboration && (
                        <span className="also">
                          ·{' '}
                          <a className="source" href={deal.corroboration.url} target="_blank" rel="noopener noreferrer" title="A second, independent page that states this deal">
                            also {deal.corroboration.name}
                            <span className="source-arrow" aria-hidden="true">
                              ↗
                            </span>
                          </a>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  );
}
