import { useMemo } from 'react';
import type { DataBundle, PublisherType, Report, ReportKind } from '../types';
import { REPORT_THEMES } from '../lib/analytics';
import { fmtDate } from '../lib/format';
import { downloadCsv } from '../lib/csv';
import { KIND_META, PUB_META, REPORT_KINDS, PUB_TYPES } from '../lib/palette';
import { href, listParam, toggleInList, useQuery } from '../lib/router';
import { Badge, Chip, Empty, PageHeader, SearchBox } from '../components/ui';

const themeLabel = (id: string): string => REPORT_THEMES.find((theme) => theme.id === id)?.label ?? id;

function ReportCard({ report }: { report: Report }) {
  return (
    <article className={`report-card ${report.library ? 'report-card--library' : ''}`}>
      <div className="report-badges">
        <Badge color={KIND_META[report.kind].color}>{report.library ? (report.docKind ?? 'Gartner research') : KIND_META[report.kind].label}</Badge>
        <Badge color={PUB_META[report.publisherType].color}>{report.library ? 'Gartner catalog' : PUB_META[report.publisherType].label}</Badge>
        <span className="report-date">{fmtDate(report.date)}</span>
      </div>
      <h3 className="report-title">{report.title}</h3>
      <p className="report-publisher">{report.library ? report.analysts.join(', ') : report.publisher}</p>
      {!report.library && report.why && <p className="report-why">{report.why}</p>}
      <p className="report-summary">{report.summary}</p>
      {report.keyStats.length > 0 && (
        <dl className="stats-row">
          {report.keyStats.slice(0, 4).map((stat) => (
            <div key={stat.label} className="stat-box">
              <dt>{stat.label}</dt>
              <dd>{stat.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {report.themes.length > 0 && (
        <p className="report-tags">
          {report.themes.map((id) => (
            <a key={id} className="tag" href={href('/reports', { theme: id })} title="Show more on this theme">
              {themeLabel(id)}
            </a>
          ))}
        </p>
      )}
      <div className="report-foot">
        {report.library ? (
          <span className="muted" title="Cataloged from a private report library. The document itself is licensed and is not published here.">
            Title only · document not published
          </span>
        ) : (
          <a className="btn btn--ghost" href={report.url} target="_blank" rel="noopener noreferrer">
            Open source <span aria-hidden="true">↗</span>
          </a>
        )}
      </div>
    </article>
  );
}

export function Reports({ data }: { data: DataBundle }) {
  const { reports, meta } = data;
  const [query, set, clear] = useQuery();
  const kinds = listParam(query, 'kind');
  const pubs = listParam(query, 'pub');
  const year = query.get('year');
  const theme = query.get('theme');
  // Catalog titles are hidden until the reader asks for them: most people cannot open the documents.
  const withLibrary = query.get('library') === '1';
  const qRaw = query.get('q') ?? '';
  const q = qRaw.trim().toLowerCase();

  // Catalog titles carry no theme, so the theme filter leaves them alone.
  const matches = (r: Report, ignore: 'kind' | 'pub' | null): boolean =>
    (ignore === 'kind' || kinds.length === 0 || kinds.includes(r.kind)) &&
    (ignore === 'pub' || pubs.length === 0 || pubs.includes(r.publisherType)) &&
    (!year || r.date.startsWith(year)) &&
    (!theme || r.library || r.themes.includes(theme)) &&
    (!q || [r.title, r.publisher, r.summary, r.tags.join(' ')].some((field) => field.toLowerCase().includes(q)));

  const openable = useMemo(() => reports.filter((r) => !r.library), [reports]);
  const catalog = useMemo(() => reports.filter((r) => r.library), [reports]);
  const rows = useMemo(() => openable.filter((r) => matches(r, null)), [openable, kinds, pubs, year, theme, q]); // prettier-ignore
  const catalogRows = useMemo(() => catalog.filter((r) => matches(r, null)), [catalog, kinds, pubs, year, theme, q]); // prettier-ignore
  // Chip counts describe the openable list only, so the catalog never dominates a count.
  const kindBase = useMemo(() => openable.filter((r) => matches(r, 'kind')), [openable, pubs, year, theme, q]); // prettier-ignore
  const pubBase = useMemo(() => openable.filter((r) => matches(r, 'pub')), [openable, kinds, year, theme, q]); // prettier-ignore
  const kindCounts = (kind: ReportKind): number => kindBase.filter((r) => r.kind === kind).length;
  const pubCounts = (pub: PublisherType): number => pubBase.filter((r) => r.publisherType === pub).length;

  const years = useMemo(() => [...new Set(openable.map((r) => r.date.slice(0, 4)))].sort((a, b) => b.localeCompare(a)), [openable]);
  const themeCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of openable.filter((item) => matches(item, null))) for (const t of r.themes) counts.set(t, (counts.get(t) ?? 0) + 1);
    return counts;
  }, [openable, kinds, pubs, year, q]);

  const filtering = kinds.length > 0 || pubs.length > 0 || !!year || !!theme || withLibrary || !!q;
  const exportCsv = (): void =>
    downloadCsv(`cyber-market-pulse-reports-${meta.dataAsOf}.csv`, ['title', 'kind', 'publisher', 'publisher_type', 'date', 'themes', 'tags', 'in_private_library', 'url'], [
      ...rows,
      ...(withLibrary ? catalogRows : []),
    ].map((r) => [
      r.title,
      r.kind,
      r.publisher,
      r.publisherType,
      r.date,
      r.themes.map(themeLabel).join('; '),
      r.tags.join('; '),
      r.library,
      r.url,
    ]));

  return (
    <div className="page">
      <PageHeader eyebrow="Reports" title="What investors, analysts and governments are publishing.">
        <p>
          Market and consolidation reports, investor essays and theses, grant and funding calls, podcasts and newsletters —
          read through an investing lens and indexed as of {fmtDate(meta.dataAsOf)}. Every item links to its original source.
          {catalog.length > 0 && ` A private Gartner library adds ${catalog.length} more titles that can be listed but not opened here.`}
        </p>
      </PageHeader>

      <div className="filters" role="group" aria-label="Report filters">
        <div className="filter-row">
          <span className="filter-label">Type</span>
          <Chip active={kinds.length === 0} onClick={() => set({ kind: null })}>
            All
          </Chip>
          {REPORT_KINDS.map((kind) => (
            <Chip
              key={kind}
              color={KIND_META[kind].color}
              active={kinds.includes(kind)}
              onClick={() => set({ kind: toggleInList(query, 'kind', kind).join(',') || null })}
              count={kindCounts(kind)}
            >
              {KIND_META[kind].label}
            </Chip>
          ))}
        </div>
        <div className="filter-row">
          <span className="filter-label">Publisher</span>
          {PUB_TYPES.map((pub) => (
            <Chip
              key={pub}
              color={PUB_META[pub].color}
              active={pubs.includes(pub)}
              onClick={() => set({ pub: toggleInList(query, 'pub', pub).join(',') || null })}
              count={pubCounts(pub)}
            >
              {PUB_META[pub].label}
            </Chip>
          ))}
        </div>
        <div className="filter-row filter-row--tags">
          <span className="filter-label">Theme</span>
          {REPORT_THEMES.map((item) => (
            <Chip key={item.id} active={theme === item.id} onClick={() => set({ theme: theme === item.id ? null : item.id })} count={themeCounts.get(item.id) ?? 0}>
              {item.label}
            </Chip>
          ))}
        </div>
        <div className="filter-row">
          <span className="filter-label">Year</span>
          <Chip active={!year} onClick={() => set({ year: null })}>
            All
          </Chip>
          {years.map((y) => (
            <Chip key={y} active={year === y} onClick={() => set({ year: y })}>
              {y}
            </Chip>
          ))}
          <span className="filter-spacer" />
          <Chip active={withLibrary} onClick={() => set({ library: withLibrary ? null : '1' })} count={catalog.length} title="Titles from a private Gartner library. The documents themselves are not published.">
            Gartner catalog
          </Chip>
          <SearchBox value={qRaw} onChange={(value) => set({ q: value })} placeholder="Search title, publisher or topic" />
          {filtering && (
            <button type="button" className="text-btn" onClick={clear}>
              Clear filters
            </button>
          )}
        </div>
      </div>

      <p className="result-line">
        <strong>{rows.length}</strong> {rows.length === 1 ? 'item' : 'items'} you can open
        <button type="button" className="btn stat-action result-export" onClick={exportCsv} disabled={!rows.length && !catalogRows.length}>
          Export CSV ({rows.length + (withLibrary ? catalogRows.length : 0)})
        </button>
      </p>

      {rows.length === 0 ? (
        <Empty
          title="Nothing matches these filters"
          hint="Clear a filter or search for a different term."
          action={
            <button type="button" className="btn" onClick={clear}>
              Clear filters
            </button>
          }
        />
      ) : (
        <div className="card-grid">
          {rows.map((report) => (
            <ReportCard key={report.id} report={report} />
          ))}
        </div>
      )}

      {withLibrary && (
        <>
          <h2 className="section-title">
            Gartner catalog: {catalogRows.length} {catalogRows.length === 1 ? 'title' : 'titles'}
            <span className="section-note">
              {' '}
              · titles only; the documents are licensed and are not published here{theme && '; not grouped by theme'}
            </span>
          </h2>
          {catalogRows.length > 0 && (
            <div className="card-grid">
              {catalogRows.map((report) => (
                <ReportCard key={report.id} report={report} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
