import type { EventItem } from '../types';
import { fmtDate, fmtDay } from './format';

const DAY_MS = 86400000;
const pad = (n: number): string => String(n).padStart(2, '0');

function utc(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

/** Today in the reader's own time zone, as YYYY-MM-DD. The calendar is judged against it, not against the as-of date. */
export function todayIso(now = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** The last day an event runs. */
export const eventEnd = (event: EventItem): string => event.endDate ?? event.startDate;

export const isPast = (event: EventItem, today: string): boolean => eventEnd(event) < today;

/** Whole days from `from` up to (not including) the day `to`; 0 when both are the same day. */
export function daysBetween(from: string, to: string): number {
  return Math.round((utc(to) - utc(from)) / DAY_MS);
}

/** How far away an event is, for a reader deciding whether to register now. */
export function whenLabel(event: EventItem, today: string): string {
  if (isPast(event, today)) return 'Ended';
  const days = daysBetween(today, event.startDate);
  if (days < 0) return 'On now';
  if (days === 0) return 'Starts today';
  if (days === 1) return 'Tomorrow';
  if (days < 14) return `In ${days} days`;
  if (days < 60) return `In ${Math.round(days / 7)} weeks`;
  return `In ${Math.round(days / 30)} months`;
}

/** "May 3", "May 3–6" or "Sep 29 – Oct 2"; a range across years repeats the year on both ends. */
export function eventRange(event: EventItem): string {
  const start = fmtDay(event.startDate);
  if (!event.endDate || event.endDate === event.startDate) return start;
  if (event.endDate.slice(0, 7) === event.startDate.slice(0, 7)) return `${start}–${Number(event.endDate.slice(8, 10))}`;
  if (event.endDate.slice(0, 4) === event.startDate.slice(0, 4)) return `${start} – ${fmtDay(event.endDate)}`;
  return `${start}, ${event.startDate.slice(0, 4)} – ${fmtDay(event.endDate)}, ${event.endDate.slice(0, 4)}`;
}

/** "San Francisco, United States", or "Online" for an event with no place. */
export function eventPlace(event: EventItem): string {
  if (event.format === 'virtual') return 'Online';
  return [event.city, event.country].filter(Boolean).join(', ') || 'Place to be announced';
}

/** "Early-bird price ends: Dec 18, 2026", or "Register by …" when the page gives a date but no reason. Empty when there is none. */
export function deadlineLabel(event: EventItem): string {
  if (!event.deadline) return '';
  const date = fmtDate(event.deadline);
  return event.deadlineNote ? `${event.deadlineNote}: ${date}` : `Register by ${date}`;
}

/** "Early-bird price ends Dec 18" for a compact list: the reason without its bracketed detail, then the day. */
export function deadlineShort(event: EventItem): string {
  if (!event.deadline) return '';
  return `${(event.deadlineNote ?? 'Register by').replace(/\s*\([^)]*\)/, '')} ${fmtDay(event.deadline)}`;
}
