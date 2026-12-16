const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const trim = (n: number): string => {
  const fixed = n < 10 ? n.toFixed(2) : n < 100 ? n.toFixed(1) : n.toFixed(0);
  return Number(fixed).toString();
};

/** Value in USD millions, formatted for a table cell or stat tile. Null reads as undisclosed. */
export function fmtMoney(usdM: number | null | undefined): string {
  if (usdM == null || !Number.isFinite(usdM) || usdM <= 0) return 'Undisclosed';
  if (usdM >= 1000) return `$${trim(usdM / 1000)}B`;
  return `$${trim(usdM)}M`;
};

export function fmtInt(n: number): string {
  return n.toLocaleString('en-US');
}

/** Share as a whole percentage; n of d. */
export function fmtPct(n: number, d: number): string {
  if (!d) return '0%';
  return `${Math.round((n / d) * 100)}%`;
}

function parts(iso: string): [number, number, number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/** '2026-03-14' -> 'Mar 14, 2026' (no Date parsing, so no timezone drift). */
export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const p = parts(iso);
  if (!p) return iso;
  const [y, m, d] = p;
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}

/** '2026-03-14' -> 'Mar 2026'; a YYYY-MM or YYYY input is accepted too. */
export function fmtMonth(iso: string | null | undefined): string {
  if (!iso) return '';
  const m = /^(\d{4})(?:-(\d{2}))?/.exec(iso);
  if (!m) return iso;
  return m[2] ? `${MONTHS[Number(m[2]) - 1]} ${m[1]}` : m[1];
}

/** '2026-03-14' -> 'Mar 14', for lists that already say the year in a heading. */
export function fmtDay(iso: string): string {
  const p = parts(iso);
  if (!p) return iso;
  return `${MONTHS[p[1] - 1]} ${p[2]}`;
}

/** '2026-03-14' -> '14 March 2026', for prose. */
export function fmtDateLong(iso: string): string {
  const p = parts(iso);
  if (!p) return iso;
  const [y, m, d] = p;
  return `${d} ${MONTHS_LONG[m - 1]} ${y}`;
}

/** '2026-Q1' -> "Q1 '26" */
export function fmtQuarter(quarter: string): string {
  const [year, q] = quarter.split('-Q');
  return `Q${q} '${year.slice(2)}`;
}

export function yearOf(iso: string): number | null {
  const m = /^(\d{4})/.exec(iso);
  return m ? Number(m[1]) : null;
}

export function initials(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  return (words.slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '')).join('');
}
