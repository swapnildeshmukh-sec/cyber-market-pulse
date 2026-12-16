import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import type { DataBundle } from '../types';
import { href } from '../lib/router';
import { fmtDate, fmtMoney } from '../lib/format';
import { EVENT_META, LAYER_META, PUB_META, STATUS_META, TYPE_META, VOICE_META } from '../lib/palette';
import { Empty } from './ui';

interface Result {
  key: string;
  title: string;
  sub?: string;
  href: string;
  badge?: { label: string; color: string };
}
interface Group {
  name: string;
  items: Result[];
}

const PER_GROUP = 5;

function searchAll(data: DataBundle, raw: string): Group[] {
  const needle = raw.trim().toLowerCase();
  if (needle.length < 2) return [];
  const has = (...values: (string | null | undefined)[]): boolean => values.some((v) => !!v && v.toLowerCase().includes(needle));
  const take = <T,>(items: T[], map: (item: T) => Result): Result[] => items.map(map).slice(0, PER_GROUP);

  const groups: Group[] = [];

  groups.push({
    name: 'Segments',
    items: take(
      data.segments.filter((s) => has(s.name, s.summary)),
      (s) => ({ key: `s-${s.id}`, title: s.name, sub: LAYER_META[s.layer].label, href: href('/map', { segment: s.id }) }),
    ),
  });
  groups.push({
    name: 'Vendors',
    items: take(
      data.vendors.filter((v) => has(v.name, v.owner)),
      (v) => ({
        key: `v-${v.name}`,
        title: v.name,
        sub: [v.owner, STATUS_META[v.status].label].filter(Boolean).join(' · '),
        href: href('/map', { v: v.name }),
        badge: { label: STATUS_META[v.status].label, color: STATUS_META[v.status].color },
      }),
    ),
  });
  groups.push({
    name: 'Deals',
    items: take(
      data.deals.filter((d) => has(d.acquirer, d.target, d.headline)),
      (d) => ({
        key: d.id,
        title: `${d.acquirer} → ${d.target}`,
        sub: `${fmtDate(d.date)} · ${d.valueUsdM ? `${fmtMoney(d.valueUsdM)} · ` : ''}${TYPE_META[d.type].label}${d.status === 'talks' ? ' · reported talks' : ''}`,
        href: href('/deals', { q: d.target }),
        badge: { label: TYPE_META[d.type].short, color: TYPE_META[d.type].color },
      }),
    ),
  });
  groups.push({
    name: 'Reports',
    items: take(
      data.reports.filter((r) => has(r.title, r.publisher, r.summary, r.tags.join(' '))),
      (r) => ({
        key: r.id,
        title: r.title,
        sub: `${r.publisher} · ${fmtDate(r.date)}`,
        href: href('/reports', { q: r.title }),
        badge: { label: r.library ? 'Library' : PUB_META[r.publisherType].label, color: r.library ? '#78716C' : PUB_META[r.publisherType].color },
      }),
    ),
  });
  groups.push({
    name: 'Voices',
    items: take(
      data.voices.filter((v) => has(v.name, v.firm, v.focus)),
      (v) => ({
        key: v.id,
        title: v.name,
        sub: `${v.role}, ${v.firm}`,
        href: href('/voices', { q: v.name }),
        badge: { label: VOICE_META[v.kind].singular, color: VOICE_META[v.kind].color },
      }),
    ),
  });
  groups.push({
    name: 'Events',
    items: take(
      data.events.filter((e) => has(e.name, e.organizer, e.city)),
      (e) => ({
        key: e.id,
        title: e.name,
        sub: `${fmtDate(e.startDate)} · ${e.organizer}`,
        href: href('/events', { q: e.name }),
        badge: { label: EVENT_META[e.kind].short, color: EVENT_META[e.kind].color },
      }),
    ),
  });
  return groups.filter((g) => g.items.length > 0);
}

function highlight(text: string, needle: string): ReactNode {
  const index = text.toLowerCase().indexOf(needle.toLowerCase());
  if (!needle || index === -1) return text;
  return (
    <>
      {text.slice(0, index)}
      <mark>{text.slice(index, index + needle.length)}</mark>
      {text.slice(index + needle.length)}
    </>
  );
}

export function SearchMenu({ open, onClose, data }: { open: boolean; onClose: () => void; data: DataBundle | null }) {
  const [raw, setRaw] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const groups = useMemo(() => (data && raw.trim().length >= 2 ? searchAll(data, raw) : []), [data, raw]);
  const flat = useMemo(() => groups.flatMap((g) => g.items.map((item) => ({ group: g.name, item }))), [groups]);
  const showing = raw.trim().length >= 2;
  const total = groups.reduce((sum, g) => sum + g.items.length, 0);

  useEffect(() => {
    if (!open) return;
    setRaw('');
    setActive(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    listRef.current?.querySelector('.search-item.is-active')?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  if (!open) return null;

  const onKey = (e: ReactKeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => (flat.length ? (i + 1) % flat.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (flat.length ? (i - 1 + flat.length) % flat.length : 0));
    } else if (e.key === 'Enter') {
      const pick = flat[active];
      if (pick) {
        window.location.hash = pick.item.href.slice(1);
        onClose();
      }
    }
  };

  let cursor = -1;

  return (
    <div
      className="palette-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="palette" role="dialog" aria-modal="true" aria-label="Search">
        <div className="palette-input">
          <svg viewBox="0 0 20 20" aria-hidden="true" className="search-btn-icon">
            <circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <path d="M13 13l4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
          <input
            ref={inputRef}
            value={raw}
            onChange={(e) => {
              setRaw(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKey}
            placeholder="Search vendors, segments, deals, reports, people, events…"
            aria-label="Search everything"
            autoComplete="off"
            spellCheck={false}
          />
          <kbd>esc</kbd>
        </div>
        <div className="palette-results" ref={listRef}>
          {!showing && (
            <p className="palette-hint">
              Try a vendor (Wiz), a buyer (Palo Alto), a segment (identity), a firm (a16z), a report title or an event (RSA).
            </p>
          )}
          {showing && flat.length === 0 && <Empty title="Nothing matches" hint="Try a shorter or different term." />}
          {groups.map((group) => (
            <div className="palette-group" key={group.name}>
              <p className="palette-group-name">{group.name}</p>
              {group.items.map((item) => {
                cursor += 1;
                const index = cursor;
                return (
                  <a
                    key={item.key}
                    className={`search-item ${index === active ? 'is-active' : ''}`}
                    href={item.href}
                    onMouseEnter={() => setActive(index)}
                    onClick={onClose}
                  >
                    <span className="search-item-text">
                      <span className="search-item-title">{highlight(item.title, raw.trim())}</span>
                      {item.sub && <span className="search-item-sub">{item.sub}</span>}
                    </span>
                    {item.badge && <span className="search-item-badge" style={{ background: item.badge.color }}>{item.badge.label}</span>}
                  </a>
                );
              })}
            </div>
          ))}
          {flat.length > 0 && (
            <p className="palette-foot">
              {total === flat.length ? `${total} results` : `${total} shown`}
              <span className="palette-keys">
                <kbd>↑</kbd>
                <kbd>↓</kbd> move <kbd>↵</kbd> open
              </span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
