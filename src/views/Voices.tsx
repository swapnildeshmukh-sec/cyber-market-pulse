import { useMemo } from 'react';
import type { DataBundle, Voice, VoiceKind } from '../types';
import { fmtMonth, initials } from '../lib/format';
import { tint, VOICE_KINDS, VOICE_META } from '../lib/palette';
import { href, listParam, toggleInList, useQuery } from '../lib/router';
import { Badge, Chip, Empty, PageHeader, SearchBox, SourceLink } from '../components/ui';

function VoiceCard({ voice }: { voice: Voice }) {
  const meta = VOICE_META[voice.kind];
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
  const { voices } = data;
  const [query, set, clear] = useQuery();
  const kinds = listParam(query, 'kind');
  const qRaw = query.get('q') ?? '';
  const q = qRaw.trim().toLowerCase();

  const matches = (v: Voice, ignoreKind: boolean): boolean =>
    (ignoreKind || kinds.length === 0 || kinds.includes(v.kind)) &&
    (!q || [v.name, v.role, v.firm, v.focus].some((field) => field.toLowerCase().includes(q)));

  const rows = useMemo(() => voices.filter((v) => matches(v, false)), [voices, kinds, q]); // prettier-ignore
  const base = useMemo(() => voices.filter((v) => matches(v, true)), [voices, q]); // prettier-ignore
  const countOf = (kind: VoiceKind): number => base.filter((v) => v.kind === kind).length;
  const filtering = kinds.length > 0 || !!q;
  const grouped = kinds.length !== 1;

  return (
    <div className="page">
      <PageHeader eyebrow="Voices" title="The people who explain this market.">
        <p>
          {voices.length} investors, angels, analysts, operators and journalists who publish regularly on the business of
          security — with where to follow them and what they wrote most recently.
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
          {rows.map((voice) => (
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
