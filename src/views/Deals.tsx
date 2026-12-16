import { useMemo, useState } from 'react';
import type { DataBundle, Deal } from '../types';
import { DEAL_STATUS_LABEL, dealsByQuarter, isMna, isPartialQuarter, isTracked, valueStats } from '../lib/analytics';
import { fmtDate, fmtMoney, fmtPct } from '../lib/format';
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

function compare(a: Deal, b: Deal, sort: Sort): number {
  const dir = sort.dir === 'asc' ? 1 : -1;
  const recentFirst = b.date.localeCompare(a.date);
  switch (sort.key) {
    case 'date':
      return a.date.localeCompare(b.date) * dir || a.target.localeCompare(b.target);
    case 'valueUsdM':
      return ((a.valueUsdM ?? -1) - (b.valueUsdM ?? -1)) * dir || recentFirst;
    case 'type':
    case 'segment':
    case 'status':
      return a[sort.key].localeCompare(b[sort.key]) * dir || recentFirst;
    default:
      return a[sort.key].localeCompare(b[sort.key]) * dir || recentFirst;
  }
}

function downloadCsv(rows: Deal[], asOf: string): void {
  // Spreadsheet programs evaluate cells that start with = + - @; the quote keeps such text as text.
  const cell = (value: string | number | null): string => {
    const text = value === null || value === undefined ? '' : String(value);
    const guarded = /^[=+\-@]/.test(text) ? `'${text}` : text;
    return /[",\n]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
  };
  const head = ['date', 'acquirer', 'target', 'type', 'segment', 'value_usd_m', 'status', 'headline', 'source', 'source_url', 'confidence'];
  const lines = [
    head.join(','),
    ...rows.map((d) =>
      [d.date, d.acquirer, d.target, d.type, d.segment, d.valueUsdM, d.status, d.headline, d.sourceName, d.sourceUrl, d.confidence]
        .map(cell)
        .join(','),
    ),
  ];
  const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `cyber-market-pulse-deals-${asOf}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function Deals({ data }: { data: DataBundle }) {
  const { deals, segments, meta } = data;
  const tracked = useMemo(() => deals.filter(isTracked), [deals]);
  const talks = deals.length - tracked.length;
  const [query, set, clear] = useQuery();
  const [sort, setSort] = useState<Sort>({ key: 'date', dir: 'desc' });

  const year = query.get('year');
  const types = listParam(query, 'type');
  const segment = query.get('segment');
  const status = query.get('status');
  const qRaw = query.get('q') ?? '';
  const q = qRaw.trim().toLowerCase();

  const years = useMemo(() => [...new Set(deals.map((d) => d.year))].sort((a, b) => b - a), [deals]);
  const segmentName = (id: string): string => segments.find((s) => s.id === id)?.name ?? id;
  const segmentShort = (id: string): string => segments.find((s) => s.id === id)?.shortName ?? segmentName(id);

  const matches = (d: Deal, ignoreType: boolean): boolean =>
    (!year || String(d.year) === year) &&
    (ignoreType || types.length === 0 || types.includes(d.type)) &&
    (!segment || d.segment === segment) &&
    (!status || d.status === status) &&
    (!q || [d.acquirer, d.target, d.headline].some((field) => field.toLowerCase().includes(q)));

  const baseRows = useMemo(() => deals.filter((d) => matches(d, true)), [deals, year, segment, status, q]); // prettier-ignore
  const rows = useMemo(() => deals.filter((d) => matches(d, false)), [deals, year, segment, status, q, types]); // prettier-ignore
  const sorted = useMemo(() => [...rows].sort((a, b) => compare(a, b, sort)), [rows, sort]);
  const mna = useMemo(() => rows.filter((d) => isMna(d) && isTracked(d)), [rows]);
  const stats = useMemo(() => valueStats(rows.filter(isTracked)), [rows]);
  const mnaStats = useMemo(() => valueStats(mna), [mna]);
  const peCount = mna.filter((d) => d.type === 'pe').length;
  // Type counts ignore the type filter itself, so the other chips still show what is available to add.
  const typeCounts = useMemo(
    () => Object.fromEntries(DEAL_TYPES.map((type) => [type, baseRows.filter((d) => isTracked(d) && d.type === type).length])) as Record<
      (typeof DEAL_TYPES)[number],
      number
    >,
    [baseRows],
  );

  const bySegment = useMemo(() => {
    const counts = new Map<string, number>();
    for (const d of rows) counts.set(d.segment, (counts.get(d.segment) ?? 0) + 1);
    return [...counts.entries()]
      .map(([id, value]) => ({ key: id, name: segmentShort(id), value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);
  }, [rows, segments]);

  const quarters = useMemo(() => dealsByQuarter(rows, meta.windowStart, meta.dataAsOf), [rows, meta]);
  const partial = quarters.find((entry) => isPartialQuarter(entry.quarter, meta.dataAsOf))?.quarter ?? null;

  const filtering = !!year || types.length > 0 || !!segment || !!status || !!q;
  const onSort = (key: SortKey): void =>
    setSort((current) => (current.key === key ? { key, dir: current.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'date' ? 'desc' : 'asc' }));

  return (
    <div className="page">
      <PageHeader eyebrow="Deals" title="Acquisitions, buyouts, mergers and the rounds behind them.">
        <p>
          A curated set of {tracked.length} announced transactions since {fmtDate(meta.windowStart)}, classified by buyer type and
          market segment. Undisclosed values stay undisclosed — they are never estimated.
          {talks > 0 &&
            ` ${talks} ${talks === 1 ? 'deal is' : 'deals are'} only reported to be in talks; ${talks === 1 ? 'it is' : 'they are'} listed as such and counted in no figure.`}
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
          <span className="stat-label">deals in view</span>
        </div>
        <div className="stat">
          <span className="stat-value">{mna.length}</span>
          <span className="stat-label">ownership deals</span>
        </div>
        <div className="stat">
          <span className="stat-value">{fmtMoney(stats.disclosed ? stats.totalUsdM : null)}</span>
          <span className="stat-label">
            {stats.disclosed ? `disclosed across ${stats.disclosed} of ${rows.filter(isTracked).length}` : 'no values disclosed'}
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
        <button type="button" className="btn stat-action" onClick={() => downloadCsv(sorted, meta.dataAsOf)} disabled={!rows.length}>
          Export CSV ({rows.length})
        </button>
      </section>

      {rows.length > 0 && (
        <div className="grid grid--main">
          <Panel
            className="span-2"
            title="By quarter"
            sub="Deals in view"
            actions={
              <Legend items={DEAL_TYPES.map((type) => ({ label: TYPE_META[type].short, color: TYPE_META[type].color }))} />
            }
          >
            <QuarterChart rows={quarters} partial={partial} />
          </Panel>
          <Panel title="By segment" sub="Top segments in view">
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
                      <button type="button" className="th-sort" onClick={() => onSort(column.key)}>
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
                        {deal.acquirer}
                      </span>
                      <span className="deal-headline">
                        {deal.headline}
                        {deal.confidence === 'medium' && (
                          <span className="verify" title="Medium confidence — verify against the source before citing">
                            verify
                          </span>
                        )}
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
                    </td>
                    <td className={`num ${deal.valueUsdM ? '' : 'is-muted'}`}>{fmtMoney(deal.valueUsdM)}</td>
                    <td>
                      <span className={`status status--${deal.status}`}>{DEAL_STATUS_LABEL[deal.status]}</span>
                    </td>
                    <td>
                      <SourceLink url={deal.sourceUrl} name={deal.sourceName} />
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
