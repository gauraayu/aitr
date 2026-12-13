'use client';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, LineChart, Line, Legend } from 'recharts';
import { Empty } from './ui';

export const C = { indigo: '#373486', deep: '#25225F', green: '#479C55', light: '#8BCB59', amber: '#D97706', red: '#DC2626', blue: '#2563EB', grid: '#E3E7EF', muted: '#697386' };
const axis = { fontSize: 11, fill: C.muted };

export function BarsChart({ data, x, bars, height = 240, unit }: { data: any[]; x: string; bars: { key: string; name: string; color?: string }[]; height?: number; unit?: string }) {
  if (!data?.length) return <Empty title="No data yet" text="Data appears once assessments are conducted." />;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <CartesianGrid stroke={C.grid} vertical={false} />
        <XAxis dataKey={x} tick={axis} tickLine={false} axisLine={{ stroke: C.grid }} interval={0} angle={data.length > 6 ? -20 : 0} textAnchor={data.length > 6 ? 'end' : 'middle'} height={data.length > 6 ? 50 : 30} />
        <YAxis tick={axis} tickLine={false} axisLine={false} unit={unit} />
        <Tooltip cursor={{ fill: 'rgba(148,163,184,0.12)' }} contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: C.grid }} />
        {bars.length > 1 && <Legend wrapperStyle={{ fontSize: 11 }} />}
        {bars.map((b, i) => <Bar key={b.key} dataKey={b.key} name={b.name} fill={b.color ?? [C.indigo, C.green, C.amber][i % 3]} radius={[4, 4, 0, 0]} maxBarSize={40} />)}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function LinesChart({ data, x, lines, height = 240, unit }: { data: any[]; x: string; lines: { key: string; name: string; color?: string }[]; height?: number; unit?: string }) {
  if (!data?.length) return <Empty title="No data yet" />;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
        <CartesianGrid stroke={C.grid} vertical={false} />
        <XAxis dataKey={x} tick={axis} tickLine={false} axisLine={{ stroke: C.grid }} />
        <YAxis tick={axis} tickLine={false} axisLine={false} unit={unit} />
        <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: C.grid }} />
        {lines.map((l, i) => <Line key={l.key} type="monotone" dataKey={l.key} name={l.name} stroke={l.color ?? [C.indigo, C.green][i % 2]} strokeWidth={2} dot={{ r: 3 }} />)}
      </LineChart>
    </ResponsiveContainer>
  );
}

export function Heat({ items }: { items: { label: string; value: number }[] }) {
  if (!items.length) return <Empty title="No topic data yet" />;
  const color = (v: number) => (v >= 75 ? 'bg-gog text-white' : v >= 50 ? 'bg-gog-light text-indigo-navy' : v >= 35 ? 'bg-amber-300 text-indigo-navy' : 'bg-red-400 text-white');
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
      {items.map((t) => (
        <div key={t.label} className={`rounded-lg p-3 ${color(t.value)}`}>
          <p className="truncate text-xs font-medium">{t.label}</p>
          <p className="text-lg font-semibold">{t.value}%</p>
        </div>
      ))}
    </div>
  );
}