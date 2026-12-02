"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { cn } from "./ui";

export type Slice = { label: string; value: number; color: string; href?: string };

const fmt = (n: number) => n.toLocaleString("id-ID");
const pct = (n: number, total: number) => (total ? `${((n / total) * 100).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%` : "0%");

/** Donut dengan angka di tengah + legenda yang bisa diklik (drill-down). */
export function DonutChart({ data, centerValue, centerLabel }: { data: Slice[]; centerValue: string; centerLabel: string }) {
  const router = useRouter();
  const total = data.reduce((n, d) => n + d.value, 0);
  const shown = data.filter((d) => d.value > 0);
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
      <div className="relative h-44 w-44 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={shown.length ? shown : [{ label: "Kosong", value: 1, color: "#e2e8f0" }]}
              dataKey="value"
              nameKey="label"
              innerRadius="68%"
              outerRadius="100%"
              paddingAngle={shown.length > 1 ? 2 : 0}
              stroke="none"
              isAnimationActive={false}
              onClick={(_, i) => shown[i]?.href && router.push(shown[i].href!)}
            >
              {(shown.length ? shown : [{ color: "#e2e8f0" }]).map((d, i) => (
                <Cell key={i} fill={d.color} className={shown[i]?.href ? "cursor-pointer" : ""} />
              ))}
            </Pie>
            {shown.length > 0 && <Tooltip formatter={(v) => [fmt(Number(v)), ""]} separator="" />}
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-semibold text-slate-900">{centerValue}</span>
          <span className="text-[11px] text-slate-500">{centerLabel}</span>
        </div>
      </div>
      <ul className="w-full space-y-1.5 text-sm">
        {data.map((d) => {
          const row = (
            <>
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: d.color }} />
              <span className="flex-1 text-slate-700">{d.label}</span>
              <span className="font-medium text-slate-900">{fmt(d.value)}</span>
              <span className="w-12 text-right text-xs text-slate-500">{pct(d.value, total)}</span>
            </>
          );
          return (
            <li key={d.label}>
              {d.href ? (
                <Link href={d.href} className="flex items-center gap-2 rounded px-1 py-0.5 hover:bg-slate-50">{row}</Link>
              ) : (
                <span className="flex items-center gap-2 px-1 py-0.5">{row}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Batang horizontal (gaya "Distribusi Kategori" pada referensi). Baris bisa diklik. */
export function BarList({ data, color = "#a80a0f", empty = "Belum ada data." }: { data: { label: string; value: number; href?: string; sub?: string }[]; color?: string; empty?: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const total = data.reduce((n, d) => n + d.value, 0);
  if (!data.length) return <p className="py-6 text-center text-sm text-slate-500">{empty}</p>;
  return (
    <ul className="space-y-2">
      {data.map((d) => {
        const inner = (
          <div className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-sm">
            <span className="truncate text-slate-700" title={d.label}>{d.label}{d.sub && <span className="block text-[11px] text-slate-400">{d.sub}</span>}</span>
            <span className="h-3 overflow-hidden rounded-full bg-slate-100">
              <span className="block h-full rounded-full" style={{ width: `${(d.value / max) * 100}%`, background: color }} />
            </span>
            <span className="w-20 text-right text-xs text-slate-600"><b className="text-slate-900">{fmt(d.value)}</b> · {pct(d.value, total)}</span>
          </div>
        );
        return (
          <li key={d.label}>
            {d.href ? <Link href={d.href} className="block rounded px-1 py-0.5 hover:bg-slate-50">{inner}</Link> : <div className="px-1 py-0.5">{inner}</div>}
          </li>
        );
      })}
    </ul>
  );
}

/** Tren 12 bulan: dilaporkan vs selesai. */
export function TrendChart({ data }: { data: { label: string; dilaporkan: number; selesai: number }[] }) {
  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id="gLapor" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#a80a0f" stopOpacity={0.25} />
              <stop offset="100%" stopColor="#a80a0f" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="gSelesai" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#16a34a" stopOpacity={0.2} />
              <stop offset="100%" stopColor="#16a34a" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748b" }} tickLine={false} axisLine={false} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} tickLine={false} axisLine={false} />
          <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
          <Area type="monotone" dataKey="dilaporkan" name="Dilaporkan" stroke="#a80a0f" strokeWidth={2} fill="url(#gLapor)" isAnimationActive={false} />
          <Area type="monotone" dataKey="selesai" name="Selesai" stroke="#16a34a" strokeWidth={2} fill="url(#gSelesai)" isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Kasus aktif per tahap (batang vertikal, klik → daftar kasus tahap tsb). */
export function StageChart({ data }: { data: { label: string; owner: string; value: number; href: string }[] }) {
  const router = useRouter();
  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 16, right: 8, left: -18, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" vertical={false} />
          <XAxis dataKey="owner" tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} interval={0} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} tickLine={false} axisLine={false} />
          <Tooltip
            cursor={{ fill: "#fdf3f3" }}
            contentStyle={{ fontSize: 12, borderRadius: 8 }}
            formatter={(v) => [fmt(Number(v)), "Kasus aktif"]}
            labelFormatter={(_, p) => (p?.[0]?.payload as { label?: string })?.label ?? ""}
          />
          <Bar dataKey="value" radius={[6, 6, 0, 0]} isAnimationActive={false} onClick={(d) => router.push((d as unknown as { href: string }).href)} className="cursor-pointer" label={{ position: "top", fontSize: 11, fill: "#334155" }}>
            {data.map((d, i) => <Cell key={i} fill={d.value ? "#a80a0f" : "#e2e8f0"} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Progress tipis untuk kartu KPI. */
export function Progress({ value, tone = "brand" }: { value: number; tone?: "brand" | "green" | "amber" }) {
  return (
    <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-slate-100">
      <span className={cn("block h-full rounded-full", tone === "green" ? "bg-green-600" : tone === "amber" ? "bg-amber-500" : "bg-brand-600")} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </span>
  );
}
