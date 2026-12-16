import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { QuarterRow } from '../lib/analytics';
import { DEAL_TYPES, TYPE_META } from '../lib/palette';

interface TipItem {
  name?: string | number;
  value?: number | string;
  color?: string;
  dataKey?: string | number;
  payload?: Record<string, unknown>;
}

interface TipProps {
  active?: boolean;
  label?: string | number;
  payload?: ReadonlyArray<TipItem>;
}

const number = (v: number | string | undefined): string => (typeof v === 'number' ? v.toLocaleString('en-US') : String(v ?? ''));

function StackTip({ active, label, payload }: TipProps) {
  if (!active || !payload?.length) return null;
  const items = payload.filter((p) => Number(p.value) > 0);
  return (
    <div className="tip">
      <p className="tip-label">{label}</p>
      {items.map((p) => (
        <p className="tip-row" key={String(p.dataKey)}>
          <span className="dot" style={{ background: p.color }} />
          <span className="tip-name">{String(p.name)}</span>
          <span className="tip-value">{number(p.value)}</span>
        </p>
      ))}
      <p className="tip-row tip-row--total">
        <span className="tip-name">Total</span>
        <span className="tip-value">{items.reduce((sum, p) => sum + Number(p.value), 0)}</span>
      </p>
    </div>
  );
}

function RankTip({ active, label, payload, unit }: TipProps & { unit: string }) {
  if (!active || !payload?.length) return null;
  const detail = payload[0]?.payload as { sub?: string } | undefined;
  return (
    <div className="tip">
      <p className="tip-label">{label}</p>
      <p className="tip-row">
        <span className="dot" style={{ background: payload[0]?.color }} />
        <span className="tip-name">{unit}</span>
        <span className="tip-value">{number(payload[0]?.value)}</span>
      </p>
      {detail?.sub && <p className="tip-sub">{detail.sub}</p>}
    </div>
  );
}

/** True below phone/tablet width, where twelve quarter labels no longer fit. */
function useNarrow(): boolean {
  const query = '(max-width: 700px)';
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = (): void => setNarrow(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return narrow;
}

const truncate = (value: string): string => (value.length > 23 ? `${value.slice(0, 22)}…` : value);

/** Deals per quarter as stacked bars by deal type. The quarter containing the as-of date is drawn lighter. */
export function QuarterChart({ rows, partial }: { rows: QuarterRow[]; partial: string | null }) {
  const narrow = useNarrow();
  // The year is printed under each Q1 and under the last bar; every other tick shows just the quarter.
  // On narrow screens the year is printed under its first quarter and nothing else is labelled.
  const yearTick = (value: string, index: number): string => {
    const row = rows[index];
    if (!row) return value;
    if (narrow) return row.quarter.endsWith('Q1') ? row.quarter.slice(0, 4) : '';
    const mark = row.quarter === partial ? '*' : '';
    return row.quarter.endsWith('Q1') || index === rows.length - 1 ? `${value}${mark}` : `${value.split(' ')[0]}${mark}`;
  };
  return (
    <ResponsiveContainer width="100%" height={290}>
      <BarChart data={rows} margin={{ top: 12, right: 8, left: -22, bottom: 0 }} barCategoryGap="30%">
        <CartesianGrid vertical={false} stroke="#e8e6df" />
        <XAxis
          dataKey="label"
          tickLine={false}
          axisLine={{ stroke: '#d6d3ca' }}
          tick={{ fill: '#6b7280', fontSize: 12 }}
          interval={0}
          tickFormatter={yearTick}
        />
        <YAxis tickLine={false} axisLine={false} tick={{ fill: '#6b7280', fontSize: 12 }} allowDecimals={false} />
        <Tooltip content={<StackTip />} cursor={{ fill: 'rgba(17,24,39,0.05)' }} />
        {DEAL_TYPES.map((type) => (
          <Bar key={type} dataKey={type} name={TYPE_META[type].label} stackId="quarter" fill={TYPE_META[type].color} maxBarSize={40} isAnimationActive={false}>
            {rows.map((row) => (
              <Cell key={row.quarter} fillOpacity={row.quarter === partial ? 0.5 : 1} />
            ))}
          </Bar>
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export interface RankRow {
  key: string;
  name: string;
  value: number;
  color?: string;
  sub?: string;
}

/** Horizontal ranked bars, e.g. deals per segment. */
export function RankChart({ rows, unit, color = '#0F6E56' }: { rows: RankRow[]; unit: string; color?: string }) {
  return (
    <ResponsiveContainer width="100%" height={Math.max(110, rows.length * 34 + 14)}>
      <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 40, left: 0, bottom: 0 }}>
        <CartesianGrid horizontal={false} stroke="#eeede7" />
        <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: '#6b7280', fontSize: 12 }} />
        <YAxis
          type="category"
          dataKey="name"
          width={158}
          tickLine={false}
          axisLine={false}
          interval={0}
          tick={{ fill: '#111827', fontSize: 12 }}
          tickFormatter={truncate}
        />
        <Tooltip content={<RankTip unit={unit} />} cursor={{ fill: 'rgba(17,24,39,0.05)' }} />
        <Bar dataKey="value" name={unit} radius={[0, 4, 4, 0]} maxBarSize={18} isAnimationActive={false}>
          {rows.map((row) => (
            <Cell key={row.key} fill={row.color ?? color} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
