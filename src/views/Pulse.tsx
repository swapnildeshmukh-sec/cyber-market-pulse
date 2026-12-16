import { useMemo } from 'react';
import type { DataBundle } from '../types';
import {
  MNA_PARAM,
  buildInsights,
  dealsByQuarter,
  isMna,
  isPartialQuarter,
  isTracked,
  samePeriodComparison,
  segmentStats,
  topAcquirers,
  typeShare,
  valueStats,
} from '../lib/analytics';
import { fmtDate, fmtMoney, fmtPct } from '../lib/format';
import { DEAL_TYPES, LAYER_META, LAYER_ORDER, TYPE_META } from '../lib/palette';
import { href } from '../lib/router';
import { QuarterChart, RankChart } from '../components/charts';
import { Badge, KpiTile, Legend, PageHeader, Panel, SourceLink } from '../components/ui';

export function Pulse({ data }: { data: DataBundle }) {
  const { deals, segments, vendors, reports, voices, meta } = data;

  const mna = useMemo(() => deals.filter((d) => isMna(d) && isTracked(d)), [deals]);
  const trackedDeals = deals.filter(isTracked).length;
  const mnaValue = useMemo(() => valueStats(mna), [mna]);
  const share = useMemo(() => typeShare(deals), [deals]);
  const quarters = useMemo(() => dealsByQuarter(deals, meta.windowStart, meta.dataAsOf), [deals, meta]);
  const partial = useMemo(
    () => quarters.find((q) => isPartialQuarter(q.quarter, meta.dataAsOf))?.quarter ?? null,
    [quarters, meta.dataAsOf],
  );
  const segStats = useMemo(() => segmentStats(deals, segments, vendors), [deals, segments, vendors]);
  const topSegments = useMemo(
    () => segStats.filter((s) => s.deals > 0).sort((a, b) => b.deals - a.deals).slice(0, 10),
    [segStats],
  );
  const buyers = useMemo(() => topAcquirers(mna, 8), [mna]);
  const insights = useMemo(
    () => buildInsights(deals, segments, meta.windowStart, meta.dataAsOf),
    [deals, segments, meta.windowStart, meta.dataAsOf],
  );
  const pace = useMemo(() => samePeriodComparison(deals, meta.dataAsOf), [deals, meta.dataAsOf]);
  const latest = deals.slice(0, 9);
  const maxBuyer = buyers[0]?.count ?? 1;
  const startYear = meta.windowStart.slice(0, 4);

  return (
    <div className="page">
      <PageHeader
        eyebrow="Market pulse"
        title={
          <>
            Cybersecurity M&A and consolidation, <em>tracked quarterly</em>.
          </>
        }
      >
        <p>
          {trackedDeals} deals, {vendors.length} vendors across {segments.length} segments, {reports.length} reports and{' '}
          {voices.length} voices to follow — an investor's-eye view of where the market is consolidating and who is
          paying for it. Every figure links back to its source.
        </p>
      </PageHeader>

      <section className="kpi-grid" aria-label="Headline figures">
        <KpiTile
          label="M&A deals tracked"
          value={String(mna.length)}
          hint={`${trackedDeals - mna.length} financing events also tracked`}
          href={href('/deals', { type: MNA_PARAM })}
        />
        <KpiTile
          label="Disclosed M&A value"
          value={fmtMoney(mnaValue.totalUsdM)}
          hint={`${mnaValue.disclosed} of ${mna.length} deals disclosed a value`}
          href={href('/deals', { type: MNA_PARAM })}
        />
        <KpiTile
          label="Median deal size"
          value={mnaValue.medianUsdM ? fmtMoney(mnaValue.medianUsdM) : '—'}
          hint={
            mnaValue.minUsdM && mnaValue.maxUsdM
              ? `${fmtMoney(mnaValue.minUsdM)} to ${fmtMoney(mnaValue.maxUsdM)}`
              : 'No disclosed values'
          }
          href={href('/deals', { type: MNA_PARAM })}
        />
        <KpiTile
          label="PE share of M&A"
          value={fmtPct(share.pe, mna.length)}
          hint={`${share.pe} buyouts${mna.length ? ` of ${mna.length} ownership deals` : ''}`}
          href={href('/deals', { type: 'pe' })}
        />
        <KpiTile
          label="Most active buyer"
          value={buyers[0]?.name ?? '—'}
          size="md"
          hint={buyers[0] ? `${buyers[0].count} acquisitions since ${startYear}` : 'No buyers yet'}
          href={buyers[0] ? href('/deals', { q: buyers[0].name }) : undefined}
        />
        <KpiTile
          label="Busiest segment"
          value={topSegments[0]?.name ?? '—'}
          size="md"
          hint={topSegments[0] ? `${topSegments[0].deals} deals tracked` : 'No deals yet'}
          href={topSegments[0] ? href('/deals', { segment: topSegments[0].id }) : undefined}
        />
      </section>

      <div className="grid grid--main">
        <Panel
          className="span-2"
          title="Deals by quarter"
          sub={
            <>
              All tracked events, {startYear} to {fmtDate(meta.dataAsOf)}
              {partial && (
                <>
                  {' '}
                  · lighter bars mark the quarter in progress
                </>
              )}
            </>
          }
          actions={
            <Legend items={DEAL_TYPES.map((type) => ({ label: TYPE_META[type].short, color: TYPE_META[type].color, href: href('/deals', { type }) }))} />
          }
        >
          <QuarterChart rows={quarters} partial={partial} />
        </Panel>

        <Panel
          title="Deals by segment"
          sub="Where tracked activity is concentrating"
          actions={
            <a className="text-link" href={href('/map')}>
              Open map
            </a>
          }
        >
          <RankChart
            unit="Deals"
            rows={topSegments.map((s) => ({
              key: s.id,
              name: s.shortName,
              value: s.deals,
              color: LAYER_META[s.layer].color,
              sub: `${s.mna} M&A · ${s.disclosedUsdM ? `${fmtMoney(s.disclosedUsdM)} disclosed` : 'no disclosed values'}`,
            }))}
          />
          <Legend items={LAYER_ORDER.map((layer) => ({ label: LAYER_META[layer].label, color: LAYER_META[layer].color }))} />
        </Panel>
      </div>

      <div className="grid grid--main">
        <Panel title="Signals from the data" sub="Computed from the tracked deals — nothing hand-written">
          <ul className="insights">
            {insights.slice(0, 8).map((insight) => (
              <li key={insight.id} className="insight">
                <h3 className="insight-title">{insight.title}</h3>
                <p className="insight-body">{insight.body}</p>
                <a className="text-link" href={insight.href}>
                  {insight.cta} →
                </a>
              </li>
            ))}
            {!insights.length && <li className="rank-empty">Signals appear once deals are tracked.</li>}
          </ul>
        </Panel>

        <Panel
          title="Most active buyers"
          sub={`Ownership deals only, ${startYear} to date`}
          actions={
            <a className="text-link" href={href('/deals', { type: MNA_PARAM })}>
              All deals
            </a>
          }
        >
          <ol className="rank-list">
            {buyers.map((buyer, i) => (
              <li key={buyer.name} className="rank-item">
                <span className="rank-index">{String(i + 1).padStart(2, '0')}</span>
                <div className="rank-main">
                  <a className="rank-name" href={href('/deals', { q: buyer.name })}>
                    {buyer.name}
                  </a>
                  <span className="rank-bar" aria-hidden="true">
                    <span style={{ width: `${(buyer.count / maxBuyer) * 100}%` }} />
                  </span>
                  <span className="rank-sub">
                    {buyer.targets.slice(0, 3).join(', ')}
                    {buyer.targets.length > 3 ? ` +${buyer.targets.length - 3} more` : ''}
                  </span>
                </div>
                <div className="rank-figures">
                  <span className="rank-count">
                    {buyer.count}
                    <small>deal{buyer.count === 1 ? '' : 's'}</small>
                  </span>
                  <span className="rank-value">{buyer.disclosedCount ? fmtMoney(buyer.disclosedUsdM) : 'undisclosed'}</span>
                </div>
              </li>
            ))}
            {!buyers.length && <li className="rank-empty">No ownership deals in the dataset yet.</li>}
          </ol>
        </Panel>
      </div>

      <Panel
        title="Latest activity"
        sub={
          pace && pace.changePct !== null
            ? `${pace.year}: ${pace.current} ownership deals through ${fmtDate(meta.dataAsOf)}, ${pace.changePct >= 0 ? 'up' : 'down'} ${Math.abs(pace.changePct)}% on the same period of ${pace.previousYear}`
            : `The most recent tracked deals`
        }
        flush
      >
        <ul className="feed">
          {latest.map((deal) => (
            <li key={deal.id} className="feed-item">
              <span className="feed-date">{fmtDate(deal.date)}</span>
              <Badge color={TYPE_META[deal.type].color} title={TYPE_META[deal.type].label}>
                {TYPE_META[deal.type].short}
              </Badge>
              <div className="feed-text">
                <a className="feed-title" href={href('/deals', { q: deal.target })}>
                  <strong>{deal.target}</strong>
                  <span className="feed-arrow" aria-hidden="true">
                    ←
                  </span>
                  {deal.acquirer}
                </a>
                <span className="feed-headline">{deal.headline}</span>
              </div>
              <a className="feed-segment" href={href('/deals', { segment: deal.segment })} title="Filter to this segment">
                {segments.find((s) => s.id === deal.segment)?.name ?? deal.segment}
              </a>
              <span className={`feed-value ${deal.valueUsdM ? '' : 'is-muted'}`}>{fmtMoney(deal.valueUsdM)}</span>
              <SourceLink url={deal.sourceUrl} name={deal.sourceName} />
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
