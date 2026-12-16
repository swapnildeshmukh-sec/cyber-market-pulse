import { useMemo } from 'react';
import type { DataBundle, Deal, Segment, Vendor } from '../types';
import { DEAL_STATUS_LABEL, MNA_PARAM, dealsForVendor, segmentStats, type SegmentStat } from '../lib/analytics';
import { fmtDate, fmtMoney } from '../lib/format';
import { LAYER_META, LAYER_ORDER, STATUS_META, STATUS_NOUN, TYPE_META, VENDOR_STATUSES } from '../lib/palette';
import { href, listParam, toggleInList, useQuery } from '../lib/router';
import { Badge, Chip, Empty, Modal, PageHeader, SearchBox, SourceLink } from '../components/ui';

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;
/** Statuses whose vendor is, or is about to be, somebody's property: the chip shows the owner. */
const HAS_OWNER: Vendor['status'][] = ['acquired', 'pe-owned', 'pending'];

function SegmentCard({
  segment,
  vendors,
  stat,
  maxHeat,
  startYear,
  onPick,
}: {
  segment: Segment;
  vendors: Vendor[];
  stat: SegmentStat;
  maxHeat: number;
  startYear: string;
  onPick: (name: string) => void;
}) {
  const mix = VENDOR_STATUSES.map((status) => ({ status, count: vendors.filter((v) => v.status === status).length })).filter(
    (m) => m.count > 0,
  );
  return (
    <article className="seg-card" id={`segment-${segment.id}`}>
      <header className="seg-head">
        <h3 className="seg-name">{segment.name}</h3>
        <span className="seg-count">{plural(vendors.length, 'vendor')}</span>
      </header>
      <p className="seg-summary">{segment.summary}</p>

      <div
        className="mix-bar"
        role="img"
        aria-label={mix.map((m) => `${m.count} ${STATUS_NOUN[m.status]}`).join(', ')}
      >
        {mix.map((m) => (
          <span key={m.status} style={{ width: `${(m.count / Math.max(vendors.length, 1)) * 100}%`, background: STATUS_META[m.status].color }} />
        ))}
      </div>
      <p className="mix-legend">
        {mix.map((m) => (
          <span key={m.status}>
            <i style={{ background: STATUS_META[m.status].color }} />
            {m.count} {STATUS_NOUN[m.status]}
          </span>
        ))}
      </p>

      <div className="seg-mna">
        <span className="seg-mna-label">M&A since {startYear}</span>
        <span className="heat-bar" aria-hidden="true">
          <span style={{ width: `${maxHeat ? (stat.mna / maxHeat) * 100 : 0}%` }} />
        </span>
        <span className="seg-mna-count">{plural(stat.mna, 'deal')}</span>
        {stat.mna > 0 && (
          <a className="text-link" href={href('/deals', { segment: segment.id, type: MNA_PARAM })}>
            see deals
          </a>
        )}
      </div>
      {stat.topAcquirer && (
        <p className="seg-buyer">
          Most active buyer:{' '}
          <a className="text-link" href={href('/deals', { segment: segment.id, q: stat.topAcquirer })}>
            {stat.topAcquirer}
          </a>{' '}
          ({stat.topAcquirerCount})
        </p>
      )}

      <ul className="vendor-list">
        {vendors.map((vendor) => (
          <li key={vendor.name}>
            <button
              type="button"
              className={`vendor-chip vendor-chip--${vendor.status}`}
              onClick={() => onPick(vendor.name)}
              title={`${vendor.name} — ${STATUS_META[vendor.status].label}${vendor.owner ? ` (${vendor.owner})` : ''}. Click for details.`}
            >
              <i className="vendor-dot" />
              {vendor.name}
              {HAS_OWNER.includes(vendor.status) && vendor.owner && (
                <span className={`vendor-owner${vendor.status === 'pending' ? ' vendor-owner--pending' : ''}`}>
                  {vendor.status === 'pending' ? '→ ' : ''}
                  {vendor.owner}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </article>
  );
}

/** A deal as shown inside the vendor dialog: stacked, so long names and headlines stay readable. */
function MiniDeal({ deal }: { deal: Deal }) {
  return (
    <li className="deal-mini deal-mini--stack">
      <div className="deal-mini-meta">
        <span className="deal-mini-date">{fmtDate(deal.date)}</span>
        <span className={`status status--${deal.status}`}>{DEAL_STATUS_LABEL[deal.status]}</span>
        <SourceLink url={deal.sourceUrl} name={deal.sourceName} />
      </div>
      <div className="deal-mini-main">
        <span className="deal-mini-title">
          <strong>{deal.target}</strong>
          <span className="feed-arrow">←</span>
          {deal.acquirer}
        </span>
        <Badge color={TYPE_META[deal.type].color}>{TYPE_META[deal.type].short}</Badge>
        <span className={`feed-value ${deal.valueUsdM ? '' : 'is-muted'}`}>{fmtMoney(deal.valueUsdM)}</span>
      </div>
      <span className="deal-mini-headline">{deal.headline}</span>
    </li>
  );
}

export function MarketMap({ data }: { data: DataBundle }) {
  const [query, set, clear] = useQuery();
  const layer = query.get('layer');
  const statuses = listParam(query, 'status');
  const qRaw = query.get('q') ?? '';
  const q = qRaw.trim().toLowerCase();
  const focus = query.get('segment');
  const openVendor = query.get('v');
  const startYear = data.meta.windowStart.slice(0, 4);

  const stats = useMemo(() => new Map(segmentStats(data.deals, data.segments, data.vendors).map((s) => [s.id, s])), [data]);
  const maxHeat = useMemo(() => Math.max(0, ...[...stats.values()].map((s) => s.mna)), [stats]);
  const byName = useMemo(() => new Map(data.vendors.map((v) => [v.name.toLowerCase(), v])), [data.vendors]);
  const segmentName = (id: string): string => data.segments.find((s) => s.id === id)?.name ?? id;

  const selected = openVendor ? (byName.get(openVendor.toLowerCase()) ?? null) : null;
  const selectedDeals = useMemo(() => (selected ? dealsForVendor(data.deals, selected.name) : []), [data.deals, selected]);

  const visibleSegments = data.segments.filter((s) => (!layer || s.layer === layer) && (!focus || s.id === focus));
  const segmentIds = new Set(visibleSegments.map((s) => s.id));
  const matchedVendors = data.vendors.filter(
    (v) => segmentIds.has(v.segment) && (!q || v.name.toLowerCase().includes(q) || (v.owner ?? '').toLowerCase().includes(q)),
  );
  const visibleVendors = matchedVendors.filter((v) => statuses.length === 0 || statuses.includes(v.status));
  const vendorsIn = (segmentId: string): Vendor[] => visibleVendors.filter((v) => v.segment === segmentId);
  const filtering = !!layer || statuses.length > 0 || !!q || !!focus;

  const groups = LAYER_ORDER.map((id) => ({
    id,
    segments: visibleSegments.filter((s) => s.layer === id && (!filtering || vendorsIn(s.id).length > 0)),
  })).filter((g) => g.segments.length > 0);

  const layerCounts = new Map(LAYER_ORDER.map((id) => [id, data.vendors.filter((v) => data.segments.find((s) => s.id === v.segment)?.layer === id).length]));
  // Ownership counts ignore the ownership filter itself, so the other chips still show what is available to add.
  const statusCounts = VENDOR_STATUSES.map((status) => ({ status, count: matchedVendors.filter((v) => v.status === status).length }));

  return (
    <div className="page">
      <PageHeader eyebrow="Market map" title="Who plays where, and who already got bought.">
        <p>
          {plural(data.vendors.length, 'notable vendor')} across {data.segments.length} segments. Colour shows ownership —
          public, private, PE-owned, absorbed by a larger platform, or with an agreed sale not yet closed — and the heat bar
          shows how much M&A the segment has attracted since {startYear}.
        </p>
      </PageHeader>

      <div className="filters" role="group" aria-label="Market map filters">
        <div className="filter-row">
          <span className="filter-label">Layer</span>
          <Chip active={!layer} onClick={() => set({ layer: null })}>
            All
          </Chip>
          {LAYER_ORDER.map((id) => (
            <Chip key={id} active={layer === id} onClick={() => set({ layer: id })} count={layerCounts.get(id)}>
              {LAYER_META[id].label}
            </Chip>
          ))}
        </div>
        <div className="filter-row">
          <span className="filter-label">Ownership</span>
          {VENDOR_STATUSES.map((status) => (
            <Chip
              key={status}
              color={STATUS_META[status].color}
              active={statuses.includes(status)}
              onClick={() => set({ status: toggleInList(query, 'status', status).join(',') || null })}
              count={statusCounts.find((c) => c.status === status)?.count}
            >
              {STATUS_META[status].label}
            </Chip>
          ))}
          <span className="filter-spacer" />
          <SearchBox value={qRaw} onChange={(value) => set({ q: value })} placeholder="Filter vendors" />
          {filtering && (
            <button type="button" className="text-btn" onClick={clear}>
              Clear filters
            </button>
          )}
        </div>
      </div>

      <div className="map-summary">
        <span>
          {visibleVendors.length === matchedVendors.length ? (
            <>
              <strong>{visibleVendors.length}</strong> vendors in view
            </>
          ) : (
            <>
              <strong>{visibleVendors.length}</strong> of {matchedVendors.length} vendors shown
            </>
          )}
        </span>
        {statusCounts
          .filter((c) => c.count > 0)
          .map((c) => (
            <span key={c.status} className="map-summary-item">
              <i style={{ background: STATUS_META[c.status].color }} />
              {c.count} {STATUS_NOUN[c.status]}
            </span>
          ))}
      </div>

      {groups.length === 0 ? (
        <Empty
          title="No vendors match these filters"
          hint="Widen the ownership filters or clear the search."
          action={
            <button type="button" className="btn" onClick={clear}>
              Clear filters
            </button>
          }
        />
      ) : (
        groups.map((group) => {
          const groupVendors = group.segments.flatMap((s) => vendorsIn(s.id));
          const groupMna = group.segments.reduce((sum, s) => sum + (stats.get(s.id)?.mna ?? 0), 0);
          return (
            <section key={group.id} className="layer">
              <header className="layer-head">
                <h2 className="layer-name">
                  <i style={{ background: LAYER_META[group.id].color }} />
                  {LAYER_META[group.id].label}
                </h2>
                <span className="layer-meta">
                  {plural(group.segments.length, 'segment')} · {plural(groupVendors.length, 'vendor')} · {plural(groupMna, 'M&A deal')} tracked
                </span>
              </header>
              <div className="seg-grid">
                {group.segments.map((segment) => (
                  <SegmentCard
                    key={segment.id}
                    segment={segment}
                    vendors={vendorsIn(segment.id)}
                    stat={stats.get(segment.id) ?? { id: segment.id, name: segment.name, shortName: segment.shortName, layer: segment.layer, deals: 0, mna: 0, disclosedUsdM: 0, disclosedCount: 0, vendorCount: 0, topAcquirer: null, topAcquirerCount: 0 }}
                    maxHeat={maxHeat}
                    startYear={startYear}
                    onPick={(name) => set({ v: name })}
                  />
                ))}
              </div>
            </section>
          );
        })
      )}

      <Modal open={!!selected} onClose={() => set({ v: null })} title={selected?.name ?? 'Vendor'}>
        {selected && (
          <>
            <div className="facts">
              <div className="fact">
                <span className="fact-label">Ownership</span>
                <Badge color={STATUS_META[selected.status].color}>{STATUS_META[selected.status].label}</Badge>
              </div>
              <div className="fact">
                <span className="fact-label">Segment</span>
                <a className="text-link" href={href('/map', { segment: selected.segment })}>
                  {segmentName(selected.segment)}
                </a>
              </div>
              {selected.hq && (
                <div className="fact">
                  <span className="fact-label">HQ</span>
                  <span>{selected.hq}</span>
                </div>
              )}
              {selected.owner && HAS_OWNER.includes(selected.status) && (
                <div className="fact">
                  <span className="fact-label">
                    {selected.status === 'acquired' ? 'Acquired by' : selected.status === 'pe-owned' ? 'Owned by' : 'Agreed sale to'}
                  </span>
                  <span>
                    <strong>{selected.owner}</strong>
                    {selected.ownerYear ? ` since ${selected.ownerYear}` : ''}
                  </span>
                </div>
              )}
              <div className="fact">
                <span className="fact-label">Source</span>
                <SourceLink url={selected.sourceUrl} name={selected.sourceUrl?.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]} />
              </div>
            </div>
            <h3 className="modal-sub">Tracked deals involving {selected.name}</h3>
            {selectedDeals.length ? (
              <ul className="feed feed--modal">
                {selectedDeals.map((deal) => (
                  <MiniDeal key={deal.id} deal={deal} />
                ))}
              </ul>
            ) : (
              <p className="muted">No tracked deals involve {selected.name}. The deal list is a curated set, not a census.</p>
            )}
          </>
        )}
      </Modal>
    </div>
  );
}
