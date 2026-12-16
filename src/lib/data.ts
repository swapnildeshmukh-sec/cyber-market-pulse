import { useEffect, useState } from 'react';
import type { ChangelogEntry, DataBundle, Deal, EventItem, Meta, Report, Segment, Vendor, Voice } from '../types';

const BASE: string = import.meta.env.BASE_URL;

function dataUrl(file: string): string {
  return new URL(`${BASE}data/${file}`, window.location.href).toString();
}

async function get<T>(file: string, optional = false): Promise<T> {
  const res = await fetch(dataUrl(file), { cache: 'no-cache' });
  if (optional && res.status === 404) return [] as T;
  if (!res.ok) throw new Error(`data/${file} returned HTTP ${res.status}. Run "npm run data" to regenerate it.`);
  const type = res.headers.get('content-type') ?? '';
  if (!type.includes('json')) throw new Error(`data/${file} is not JSON. Run "npm run data" to regenerate it.`);
  return res.json() as Promise<T>;
}

function assertArray(name: string, value: unknown): void {
  if (!Array.isArray(value)) throw new Error(`data/${name} is not a list — the file looks malformed.`);
}

export type DataState = { data: DataBundle | null; error: string | null };

/** Loads the static datasets once. The shape was validated by scripts/build-data.mjs; this only guards against a missing or stale build. */
export function useData(): DataState {
  const [state, setState] = useState<DataState>({ data: null, error: null });

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [meta, segments, vendors, deals, reports, voices, changelog, events] = await Promise.all([
          get<Meta>('meta.json'),
          get<Segment[]>('segments.json'),
          get<Vendor[]>('vendors.json'),
          get<Deal[]>('deals.json'),
          get<Report[]>('reports.json'),
          get<Voice[]>('voices.json'),
          get<ChangelogEntry[]>('changelog.json', true),
          get<EventItem[]>('events.json', true),
        ]);
        for (const [name, value] of [
          ['segments', segments],
          ['vendors', vendors],
          ['deals', deals],
          ['reports', reports],
          ['voices', voices],
        ] as const) {
          assertArray(name, value);
        }
        if (!Array.isArray(changelog)) throw new Error('data/changelog.json is not a list — the file looks malformed.');
        assertArray('events', events);
        if (alive) setState({ data: { meta, segments, vendors, deals, reports, voices, changelog, events }, error: null });
      } catch (err) {
        if (!alive) return;
        setState({ data: null, error: err instanceof Error ? err.message : String(err) });
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  return state;
}
