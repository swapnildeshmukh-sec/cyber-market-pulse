import { useMemo } from 'react';
import type { DataBundle, Voice, VoiceKind } from '../types';
import { lastPublished } from '../lib/analytics';
import { fmtDate, fmtMonth, initials } from '../lib/format';
import { tint, VOICE_KINDS, VOICE_META } from '../lib/palette';
import { href, listParam, toggleInList, useQuery } from '../lib/router';
import { Badge, Chip, Empty, PageHeader, SearchBox, SourceLink } from '../components/ui';

function VoiceCard({ voice }: { voice: Voice }) {
  const meta = VOICE_META[voice.kind];
  const last = lastPublished(voice);
  return (
    <article className="voice-card" id={voice.id}>
      <div className="voice-head">
        <span className="avatar" style={{ background: tint(meta.color, 16), color: meta.color }} aria-hidden="true">
          {initials(voice.name)}
        </span>
        <div className="voice-id">
          <h3 className="voice-name">{voice.name}</h3>
          <p className="voice-role">
            {voice.role} · <strong>{voice.firm}</strong>
          </p>
        </div>
        <Badge color={meta.color}>{meta.singular}</Badge>
      </div>
      <p className="voice-focus">{voice.focus}</p>
      {voice.outlets.length > 0 && (
        <div className="voice-outlets">
          {voice.outlets.map((outlet) => (
            <a key={outlet.url} className="outlet" href={outlet.url} target="_blank" rel="noopener noreferrer">
              {outlet.name}
              <span aria-hidden="true">↗</span>
            </a>
          ))}
        </div>
      )}
      {last && (
        <p className="voice-last">
          Last published <time dateTime={last}>{fmtMonth(last)}</time>
        </p>
      )}
      {voice.recent.length > 0 && (
        <ul className="voice-recent">
          {voice.recent.slice(0, 3).map((item) => (
            <li key={item.url}>
              <a href={item.url} target="_blank" rel="noopener noreferrer">
                {item.title}
              </a>
              {item.date && <span className="voice-recent-date">{fmtMonth(item.date)}</span>}
            </li>
          ))}
        </ul>
      )}
      {voice.sourceUrl && (
        <p className="voice-source">
          <SourceLink url={voice.sourceUrl} name="Current role — source" />
        </p>
      )}
    </article>
  );
}

export function Voices({ data }: { data: DataBundle }) {
  const { voices, meta } = data;
  const [query, set, clear] = useQuery();
  const kinds = listParam(query, 'kind');
  const qRaw = query.get('q') ?? '';
  const q = qRaw.trim().toLowerCase();
  const byRecent = query.get('sort') === 'recent';

  const matches = (v: Voice, ignoreKind: boolean): boolean =>
    (ignoreKind || kinds.length === 0 || kinds.includes(v.kind)) &&
    (!q || [v.name, v.role, v.firm, v.focus].some((field) => field.toLowerCase().includes(q)));

  const rows = useMemo(() => voices.filter((v) => matches(v, false)), [voices, kinds, q]); // prettier-ignore
  const base = useMemo(() => voices.filter((v) => matches(v, true)), [voices, q]); // prettier-ignore
  const countOf = (kind: VoiceKind): number => base.filter((v) => v.kind === kind).length;
  const filtering = kinds.length > 0 || !!q || byRecent;
  const grouped = !byRecent && kinds.length !== 1;
  const ordered = byRecent
    ? [...rows].sort((a, b) => (lastPublished(a) ?? '').localeCompare(lastPublished(b) ?? '') * -1 || a.name.localeCompare(b.name))
    : rows;

  return (
    <div className="page">
      <PageHeader eyebrow="Voices" title="The people who explain this market.">
        <p>
          {voices.length} investors, angels, analysts, operators and journalists who publish regularly on the business of
          security — with where to follow them and what they wrote most recently. Last-published dates are as of {fmtDate(meta.dataAsOf)}.
        </p>
      </PageHeader>

      <div className="filters" role="group" aria-label="Voice filters">
        <div className="filter-row">
          <span className="filter-label">Who</span>
          <Chip
            active={kinds.length === 0}
            onClick={() => set({ kind: null })}
            count={base.length}
          >
            All
          </Chip>
          {VOICE_KINDS.map((kind) => (
            <Chip
              key={kind}
              color={VOICE_META[kind].color}
              active={kinds.includes(kind)}
              onClick={() => set({ kind: toggleInList(query, 'kind', kind).join(',') || null })}
              count={countOf(kind)}
            >
              {VOICE_META[kind].label}
            </Chip>
          ))}
          <span className="filter-spacer" />
          <SearchBox value={qRaw} onChange={(value) => set({ q: value })} placeholder="Search name, firm or focus" />
          {filtering && (
            <button type="button" className="text-btn" onClick={clear}>
              Clear filters
            </button>
          )}
        </div>
        <div className="filter-row">
          <span className="filter-label">Order</span>
          <Chip active={!byRecent} onClick={() => set({ sort: null })}>
            By kind
          </Chip>
          <Chip active={byRecent} onClick={() => set({ sort: 'recent' })}>
            Most recently published
          </Chip>
        </div>
      </div>

      {rows.length === 0 ? (
        <Empty
          title="Nobody matches"
          hint="Try a different name, firm or focus area."
          action={
            <button type="button" className="btn" onClick={clear}>
              Clear filters
            </button>
          }
        />
      ) : grouped ? (
        VOICE_KINDS.map((kind) => {
          const group = rows.filter((v) => v.kind === kind);
          if (!group.length) return null;
          return (
            <section key={kind} className="layer">
              <header className="layer-head">
                <h2 className="layer-name">
                  <i style={{ background: VOICE_META[kind].color }} />
                  {VOICE_META[kind].label}
                </h2>
                <span className="layer-meta">
                  {group.length} {group.length === 1 ? 'person' : 'people'}
                </span>
              </header>
              <div className="card-grid card-grid--voices">
                {group.map((voice) => (
                  <VoiceCard key={voice.id} voice={voice} />
                ))}
              </div>
            </section>
          );
        })
      ) : (
        <div className="card-grid card-grid--voices">
          {ordered.map((voice) => (
            <VoiceCard key={voice.id} voice={voice} />
          ))}
        </div>
      )}

      <p className="footnote">
        Roles change often. Each card links to the page that confirmed the person's current role; check before you cite it.{' '}
        <a className="text-link" href={href('/about')}>
          How this list is built
        </a>
      </p>
    </div>
  );
}
