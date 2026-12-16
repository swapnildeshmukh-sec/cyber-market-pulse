import { useMemo } from 'react';
import type { DataBundle, PublisherType, Report, ReportKind } from '../types';
import { fmtDate } from '../lib/format';
import { KIND_META, PUB_META, REPORT_KINDS, PUB_TYPES } from '../lib/palette';
import { href, listParam, toggleInList, useQuery } from '../lib/router';
import { Badge, Chip, Empty, PageHeader, SearchBox } from '../components/ui';

const MAX_TAGS = 16;

function ReportCard({ report }: { report: Report }) {
  return (
    <article className={`report-card ${report.library ? 'report-card--library' : ''}`}>
      <div className="report-badges">
        <Badge color={KIND_META[report.kind].color}>{report.library ? (report.docKind ?? 'Gartner research') : KIND_META[report.kind].label}</Badge>
        <Badge color={PUB_META[report.publisherType].color}>{report.library ? 'Library' : PUB_META[report.publisherType].label}</Badge>
        <span className="report-date">{fmtDate(report.date)}</span>
      </div>
      <h3 className="report-title">{report.title}</h3>
      <p className="report-publisher">{report.publisher}</p>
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
      {report.tags.length > 0 && (
        <p className="report-tags">
          {report.tags.slice(0, 5).map((tag) => (
            <a key={tag} className="tag" href={href('/reports', { tag })} title="Filter to this topic">
              #{tag}
            </a>
          ))}
        </p>
      )}
      <div className="report-foot">
        {report.library ? (
          <span className="muted" title="Catalogued from a private report library. The document itself is licensed and is not published here.">
            In library · document not published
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
  const { reports } = data;
  const [query, set, clear] = useQuery();
  const kinds = listParam(query, 'kind');
  const pubs = listParam(query, 'pub');
  const year = query.get('year');
  const tag = query.get('tag');
  const libraryOnly = query.get('library') === '1';
  const qRaw = query.get('q') ?? '';
  const q = qRaw.trim().toLowerCase();

  const matches = (r: Report, ignore: 'kind' | 'pub' | null): boolean =>
    (ignore === 'kind' || kinds.length === 0 || kinds.includes(r.kind)) &&
    (ignore === 'pub' || pubs.length === 0 || pubs.includes(r.publisherType)) &&
    (!year || r.date.startsWith(year)) &&
    (!tag || r.tags.includes(tag)) &&
    (!libraryOnly || r.library) &&
    (!q || [r.title, r.publisher, r.summary, r.tags.join(' ')].some((field) => field.toLowerCase().includes(q)));

  const rows = useMemo(() => reports.filter((r) => matches(r, null)), [reports, kinds, pubs, year, tag, libraryOnly, q]); // prettier-ignore
  // Counts for each chip ignore that chip's own filter, so the others still show what is available to add.
  const kindBase = useMemo(() => reports.filter((r) => matches(r, 'kind')), [reports, pubs, year, tag, libraryOnly, q]); // prettier-ignore
  const pubBase = useMemo(() => reports.filter((r) => matches(r, 'pub')), [reports, kinds, year, tag, libraryOnly, q]); // prettier-ignore

  const kindCounts = (kind: ReportKind): number => kindBase.filter((r) => r.kind === kind).length;
  const pubCounts = (pub: PublisherType): number => pubBase.filter((r) => r.publisherType === pub).length;

  const years = useMemo(() => [...new Set(reports.map((r) => r.date.slice(0, 4)))].sort((a, b) => b.localeCompare(a)), [reports]);
  const topTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of rows) for (const t of r.tags) if (t !== 'gartner') counts.set(t, (counts.get(t) ?? 0) + 1);
    return [...counts.entries()]
      .filter(([t]) => t !== tag)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, MAX_TAGS)
      .map(([t]) => t);
  }, [rows, tag]);

  const libraryCount = rows.filter((r) => r.library).length;
  const filtering = kinds.length > 0 || pubs.length > 0 || !!year || !!tag || libraryOnly || !!q;

  return (
    <div className="page">
      <PageHeader eyebrow="Reports" title="What investors, analysts and governments are publishing.">
        <p>
          Market and consolidation reports, investor essays and theses, grant and funding calls, podcasts and newsletters —
          read through an investing lens. {data.meta.counts.library > 0 && 'Titles from a private Gartner library are indexed at the end and marked as such. '}
          Every item links to its original source.
        </p>
      </PageHeader>

      <div className="filters" role="group" aria-label="Report filters">
        <div className="filter-row">
          <span className="filter-label">Type</span>
          <Chip
            active={kinds.length === 0}
            onClick={() => set({ kind: null })}
          >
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
          <Chip active={libraryOnly} onClick={() => set({ library: libraryOnly ? null : '1' })} count={libraryCount}>
            Library only
          </Chip>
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
          <SearchBox value={qRaw} onChange={(value) => set({ q: value })} placeholder="Search title, publisher or topic" />
          {filtering && (
            <button type="button" className="text-btn" onClick={clear}>
              Clear filters
            </button>
          )}
        </div>
        {topTags.length > 0 && (
          <div className="filter-row filter-row--tags">
            <span className="filter-label">Topic</span>
            {topTags.map((t) => (
              <Chip key={t} active={tag === t} onClick={() => set({ tag: tag === t ? null : t })}>
                #{t}
              </Chip>
            ))}
            {tag && !topTags.includes(tag) && (
              <Chip active onClick={() => set({ tag: null })}>
                #{tag}
              </Chip>
            )}
          </div>
        )}
      </div>

      <p className="result-line">
        <strong>{rows.length}</strong> of {reports.length} items
        {libraryCount > 0 && (
          <>
            {' '}
            · {libraryCount} from a private library
          </>
        )}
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
    </div>
  );
}
