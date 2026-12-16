import { useCallback, useSyncExternalStore } from 'react';

export interface Route {
  path: string;
  query: URLSearchParams;
}

export type ParamValue = string | number | null | undefined;
export type ParamPatch = Record<string, ParamValue>;

let current: Route = read();
const listeners = new Set<() => void>();

function read(): Route {
  const raw = window.location.hash.replace(/^#/, '');
  const q = raw.indexOf('?');
  const path = (q === -1 ? raw : raw.slice(0, q)).replace(/\/+$/, '') || '/';
  return { path, query: new URLSearchParams(q === -1 ? '' : raw.slice(q + 1)) };
}

function emit(): void {
  current = read();
  listeners.forEach((fn) => fn());
}

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', emit);
  window.addEventListener('pulse:navigate', emit);
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function useRoute(): Route {
  return useSyncExternalStore(subscribe, () => current, () => current);
}

/** Builds a hash URL with query params; empty, null and undefined values are dropped. */
export function href(path: string, params?: ParamPatch): string {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && value !== null && value !== '') q.set(key, String(value));
  }
  const qs = q.toString();
  return `#${path}${qs ? `?${qs}` : ''}`;
}

export function navigate(to: string, options: { replace?: boolean } = {}): void {
  const target = to.startsWith('#') ? to : `#${to}`;
  if (window.location.hash === target) return;
  if (options.replace) {
    window.history.replaceState(null, '', target);
    window.dispatchEvent(new Event('pulse:navigate'));
  } else {
    window.location.hash = target;
  }
}

/** Filter state lives in the URL. Returns the current params and a setter that merges a patch in place (no history entries). */
export function useQuery(): [URLSearchParams, (patch: ParamPatch) => void, () => void] {
  const route = useRoute();
  const set = useCallback(
    (patch: ParamPatch) => {
      const next: Record<string, string> = {};
      route.query.forEach((value, key) => {
        next[key] = value;
      });
      for (const [key, value] of Object.entries(patch)) {
        if (value === null || value === undefined || value === '') delete next[key];
        else next[key] = String(value);
      }
      navigate(href(route.path, next), { replace: true });
    },
    [route],
  );
  const clear = useCallback(() => navigate(href(route.path), { replace: true }), [route]);
  return [route.query, set, clear];
}

/** Reads a comma-separated list param (multi-select filters). */
export function listParam(query: URLSearchParams, key: string): string[] {
  const raw = query.get(key);
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Toggles one value inside a comma-separated list param. */
export function toggleInList(query: URLSearchParams, key: string, value: string): string[] {
  const list = listParam(query, key);
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

export function go(path: string, params?: ParamPatch): void {
  navigate(href(path, params));
}

export const ROUTES = [
  { path: '/', label: 'Pulse' },
  { path: '/map', label: 'Market Map' },
  { path: '/deals', label: 'Deals' },
  { path: '/reports', label: 'Reports' },
  { path: '/voices', label: 'Voices' },
  { path: '/events', label: 'Events' },
  { path: '/about', label: 'About' },
] as const;
