import { useMemo } from 'react';
import type { DataBundle, EventCost, EventItem, EventKind } from '../types';
import { deadlineLabel, daysBetween, eventPlace, eventRange, isPast, todayIso, whenLabel } from '../lib/events';
import { fmtDate, fmtMonth } from '../lib/format';
import { downloadCsv } from '../lib/csv';
import {
  EVENT_COSTS,
  EVENT_COST_LABEL,
  EVENT_FORMATS,
  EVENT_FORMAT_LABEL,
  EVENT_KINDS,
  EVENT_META,
  EVENT_PLATFORM_LABEL,
  EVENT_REGIONS,
  EVENT_REGION_LABEL,
} from '../lib/palette';
import { href, listParam, toggleInList, useQuery } from '../lib/router';
import { Badge, Chip, Empty, PageHeader, SearchBox, SourceLink } from '../components/ui';

const WHEN = [
  { id: '30', label: 'Next 30 days' },
  { id: '90', label: 'Next 90 days' },
  { id: '365', label: 'Next 12 months' },
];
const COST_COLOR: Record<EventCost, string> = { free: '#0F6E56', paid: '#57534E', invite: '#B45309', unknown: '#78716C' };

function EventRow({ event, today }: { event: EventItem; today: string }) {
  const meta = EVENT_META[event.kind];
  return (
    <li className="event-row">
      <span className="event-date">{eventRange(event)}</span>
      <div className="event-text">
        <a className="event-title" href={event.url} target="_blank" rel="noopener noreferrer">
          <strong>{event.name}</strong>
        </a>
        <span className="event-organizer">{event.organizer}</span>
        <p className="event-why">{event.why}</p>
        <div className="event-meta">
          <Badge color={meta.color}>{meta.label}</Badge>
          <Badge color="#57534E">{EVENT_FORMAT_LABEL[event.format]}</Badge>
          {event.cost !== 'unknown' && (
            <Badge color={COST_COLOR[event.cost]} title={event.cost === 'invite' ? 'Attendance needs an invitation or an application' : undefined}>
              {EVENT_COST_LABEL[event.cost]}
            </Badge>
          )}
          {event.platform && <Badge color="#78716C">On {EVENT_PLATFORM_LABEL[event.platform] ?? event.platform}</Badge>}
          {event.deadline && (
            <span className={`event-deadline ${event.deadline < today ? 'is-muted' : ''}`}>
              {deadlineLabel(event)}
            </span>
          )}
        </div>
      </div>
      <a className="event-place" href={href('/events', { region: event.region })} title="Show more in this region">
        {eventPlace(event)}
      </a>
      <span className={`event-when ${isPast(event, today) ? 'is-muted' : ''}`}>{whenLabel(event, today)}</span>
      <SourceLink url={event.url} name="Open" />
    </li>
  );
}

export function Events({ data }: { data: DataBundle }) {
  const { events, meta } = data;
  const [query, set, clear] = useQuery();
  const kinds = listParam(query, 'kind');
  const format = query.get('format');
  const cost = query.get('cost');
  const region = query.get('region');
  const when = query.get('when');
  const withPast = query.get('past') === '1';
  const qRaw = query.get('q') ?? '';
  const q = qRaw.trim().toLowerCase();
  // "Upcoming" is judged against the reader's date, so the calendar stays honest after the as-of date has passed.
  const today = useMemo(() => todayIso(), []);

  const within = (event: EventItem, days: number): boolean => {
    const gap = daysBetween(today, event.startDate);
    return gap >= 0 && gap < days;
  };
  const matches = (event: EventItem, ignore: 'kind' | 'when' | 'region' | null): boolean =>
    (ignore === 'kind' || kinds.length === 0 || kinds.includes(event.kind)) &&
    (!format || event.format === format) &&
    (!cost || event.cost === cost) &&
    (ignore === 'region' || !region || event.region === region) &&
    (ignore === 'when' || !when || within(event, Number(when))) &&
    (!q ||
      [
        event.name,
        event.organizer,
        event.city,
        event.country,
        event.audience,
        event.why,
        event.platform && EVENT_PLATFORM_LABEL[event.platform],
      ].some((field) => (field ?? '').toLowerCase().includes(q)));
  const live = (event: EventItem): boolean => withPast || !isPast(event, today);

  const shown = useMemo(() => events.filter((e) => live(e) && matches(e, null)), [events, today, withPast, kinds, format, cost, region, when, q]); // prettier-ignore
  // Counts on each row of filters ignore that row's own choice, so the others still show what is available.
  const kindBase = useMemo(() => events.filter((e) => live(e) && matches(e, 'kind')), [events, today, withPast, format, cost, region, when, q]); // prettier-ignore
  const whenBase = useMemo(() => events.filter((e) => !isPast(e, today) && matches(e, 'when')), [events, today, kinds, format, cost, region, q]); // prettier-ignore
  const regionBase = useMemo(() => events.filter((e) => live(e) && matches(e, 'region')), [events, today, withPast, kinds, format, cost, when, q]); // prettier-ignore

  const upcomingCount = useMemo(() => events.filter((e) => !isPast(e, today)).length, [events, today]);
  const pastCount = events.length - upcomingCount;
  const regions = useMemo(() => EVENT_REGIONS.filter((id) => regionBase.some((e) => e.region === id)), [regionBase]);
  const months = useMemo(() => {
    const groups = new Map<string, EventItem[]>();
    for (const event of shown) {
      const key = event.startDate.slice(0, 7);
      groups.set(key, [...(groups.get(key) ?? []), event]);
    }
    return [...groups].map(([key, items]) => ({ key, label: fmtMonth(key), items }));
  }, [shown]);

  const countByKind = (kind: EventKind): number => kindBase.filter((e) => e.kind === kind).length;
  const countByWhen = (days: number): number => whenBase.filter((e) => within(e, days)).length;
  const next30 = shown.filter((e) => within(e, 30)).length;
  const next90 = shown.filter((e) => within(e, 90)).length;
  const free = shown.filter((e) => e.cost === 'free').length;
  const onLuma = shown.filter((e) => e.platform === 'luma').length;
  const area = meta.eventsArea ? ` in and around ${meta.eventsArea}` : '';
  const filtering = kinds.length > 0 || !!format || !!cost || !!region || !!when || withPast || !!q;

  const exportCsv = (): void =>
    downloadCsv(`cyber-market-pulse-events-${meta.dataAsOf}.csv`, [
      'name',
      'organizer',
      'kind',
      'format',
      'start_date',
      'end_date',
      'city',
      'country',
      'region',
      'cost',
      'deadline',
      'deadline_note',
      'platform',
      'audience',
      'why',
      'url',
    ], shown.map((e) => [
      e.name,
      e.organizer,
      e.kind,
      e.format,
      e.startDate,
      e.endDate,
      e.city,
      e.country,
      EVENT_REGION_LABEL[e.region],
      e.cost,
      e.deadline,
      e.deadlineNote,
      e.platform,
      e.audience,
      e.why,
      e.url,
    ]));

  return (
    <div className="page">
      <PageHeader eyebrow="Events" title="Where to be, and when to register.">
        <p>
          {upcomingCount} security events{area}, worth a founder's or investor's time, from conferences and investor summits
          to policy meetings and community meetups — with the date, the place and what it costs read from each organiser's
          page as of {fmtDate(meta.eventsAsOf ?? meta.dataAsOf)}. Past events are hidden.
        </p>
      </PageHeader>

      <div className="filters" role="group" aria-label="Event filters">
        <div className="filter-row">
          <span className="filter-label">Type</span>
          <Chip active={kinds.length === 0} onClick={() => set({ kind: null })}>
            All
          </Chip>
          {EVENT_KINDS.map((kind) => (
            <Chip
              key={kind}
              color={EVENT_META[kind].color}
              active={kinds.includes(kind)}
              onClick={() => set({ kind: toggleInList(query, 'kind', kind).join(',') || null })}
              count={countByKind(kind)}
            >
              {EVENT_META[kind].label}
            </Chip>
          ))}
        </div>
        <div className="filter-row">
          <span className="filter-label">When</span>
          <Chip active={!when} onClick={() => set({ when: null })}>
            Any time
          </Chip>
          {WHEN.map((option) => (
            <Chip key={option.id} active={when === option.id} onClick={() => set({ when: when === option.id ? null : option.id })} count={countByWhen(Number(option.id))}>
              {option.label}
            </Chip>
          ))}
          <Chip active={withPast} onClick={() => set({ past: withPast ? null : '1' })} count={pastCount} title="Events that have already ended">
            Past events
          </Chip>
        </div>
        <div className="filter-row">
          {regions.length > 1 && (
            <>
              <span className="filter-label">Where</span>
              <Chip active={!region} onClick={() => set({ region: null })}>
                Anywhere
              </Chip>
              {regions.map((id) => (
                <Chip key={id} active={region === id} onClick={() => set({ region: region === id ? null : id })}>
                  {EVENT_REGION_LABEL[id]}
                </Chip>
              ))}
              <span className="filter-spacer" />
            </>
          )}
          <label className="select">
            <span>Format</span>
            <select value={format ?? ''} onChange={(e) => set({ format: e.target.value || null })}>
              <option value="">All formats</option>
              {EVENT_FORMATS.map((id) => (
                <option key={id} value={id}>
                  {EVENT_FORMAT_LABEL[id]}
                </option>
              ))}
            </select>
          </label>
          <label className="select">
            <span>Cost</span>
            <select value={cost ?? ''} onChange={(e) => set({ cost: e.target.value || null })}>
              <option value="">Any cost</option>
              {EVENT_COSTS.map((id) => (
                <option key={id} value={id}>
                  {EVENT_COST_LABEL[id]}
                </option>
              ))}
            </select>
          </label>
          <SearchBox value={qRaw} onChange={(value) => set({ q: value })} placeholder="Search event, organiser or city" />
          {filtering && (
            <button type="button" className="text-btn" onClick={clear}>
              Clear filters
            </button>
          )}
        </div>
      </div>

      <section className="stat-strip" aria-label="Totals for the events in view">
        <div className="stat">
          <span className="stat-value">{shown.length}</span>
          <span className="stat-label">{shown.length === 1 ? 'event in view' : 'events in view'}</span>
        </div>
        <div className="stat">
          <span className="stat-value">{next30}</span>
          <span className="stat-label">in the next 30 days</span>
        </div>
        <div className="stat">
          <span className="stat-value">{next90}</span>
          <span className="stat-label">in the next 90 days</span>
        </div>
        <div className="stat">
          <span className="stat-value">{free}</span>
          <span className="stat-label">free to attend</span>
        </div>
        <div className="stat">
          <span className="stat-value">{onLuma}</span>
          <span className="stat-label">listed on Luma</span>
        </div>
        <button type="button" className="btn stat-action" onClick={exportCsv} disabled={!shown.length}>
          Export CSV ({shown.length})
        </button>
      </section>

      {months.length === 0 ? (
        <Empty
          title="No events match these filters"
          hint="Widen the time window, or clear a filter."
          action={
            <button type="button" className="btn" onClick={clear}>
              Clear filters
            </button>
          }
        />
      ) : (
        months.map((month) => (
          <section key={month.key} className="event-month">
            <header className="layer-head">
              <h2 className="layer-name">{month.label}</h2>
              <span className="layer-meta">
                {month.items.length} {month.items.length === 1 ? 'event' : 'events'}
              </span>
            </header>
            <ul className="event-list">
              {month.items.map((event) => (
                <EventRow key={event.id} event={event} today={today} />
              ))}
            </ul>
          </section>
        ))
      )}

      <p className="footnote">
        Dates, places and ticket terms are as each organiser's page stated them on {fmtDate(meta.dataAsOf)}. Conferences
        move, and community listings fill up or close early — check the page before you book.
      </p>
    </div>
  );
}
