"use client";
import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import {
  ResponsiveContainer,
  ComposedChart,
  AreaChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
  BarChart,
  Bar,
  LabelList,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CollapsibleSection } from "@/components/ui/CollapsibleSection";
import type { FloatBucketDto, ProjectDetailDto, ProjectDto } from "@/types/pms";
import { fmtSAR } from "@/lib/evm";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function fmtPeriod(period: string): string {
  const m = /^(\d{4})-(\d{2})(?:-W(\d))?$/.exec(period);
  if (!m) return period;
  const mon = MONTHS[Number(m[2]) - 1] ?? m[2];
  const yr = m[1].slice(2);
  return m[3] ? `${mon} ${yr} W${m[3]}` : `${mon} ${yr}`;
}

function shortM(v: number) {
  if (Math.abs(v) >= 1e6) return `${(v / 1e6).toFixed(0)}M`;
  if (Math.abs(v) >= 1e3) return `${(v / 1e3).toFixed(0)}K`;
  return String(Math.round(v));
}

function shortWbsLabel(raw: string): string {
  const clean = raw.replace(/\s+/g, " ").trim();
  const low = clean.toLowerCase();
  if (low.includes("general") && low.includes("preparat")) return "General Setup";
  if (low.includes("testing") && low.includes("commission")) return "Testing & Comm.";
  if (low.includes("equipment") && low.includes("material")) return "Materials & Equip.";
  if (low.includes("engineering")) return "Engineering";
  if (low.includes("key milestone")) return "Key Milestones";
  if (low.includes("close-out") || low.includes("close out")) return "Project Close-Out";
  return clean.length > 18 ? `${clean.slice(0, 17)}…` : clean;
}

const FLOAT_FRIENDLY_LABELS: Record<string, string> = {
  "<-150d": ">5m Late",
  "-150 to -60d": "2–5m Late",
  "-60 to 0d": "0–2m Late",
  "1 to 30d": "On Time",
  ">30d": "Ahead",
  Completed: "Done",
};

const FLOAT_BUCKET_ORDER = [
  "<-150d",
  "-150 to -60d",
  "-60 to 0d",
  "1 to 30d",
  ">30d",
  "Completed",
];

const FLOAT_BUCKET_COLORS: Record<string, string> = {
  "<-150d": "#e07a88",
  "-150 to -60d": "#fbbf24",
  "-60 to 0d": "#a1a1aa",
  "1 to 30d": "#34d399",
  ">30d": "#34d399",
  Completed: "#52525b",
};

function SCurveTooltip({
  active,
  payload,
  label,
  activeBac,
}: {
  active?: boolean;
  payload?: Array<{
    dataKey?: string;
    name?: string;
    value?: number;
    color?: string;
    payload?: { pv?: number; ev?: number | null; ac?: number | null; plannedPeriod?: number; actualPeriod?: number };
  }>;
  label?: string;
  activeBac?: number;
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  const pv = row?.pv ?? payload.find((p) => p.dataKey === "pv")?.value;
  const ev = row?.ev ?? payload.find((p) => p.dataKey === "ev")?.value;
  const sv = typeof pv === "number" && typeof ev === "number" ? ev - pv : null;
  const spi = typeof pv === "number" && typeof ev === "number" && pv > 0 ? ev / pv : null;
  const plannedPeriod = typeof row?.plannedPeriod === "number" ? row.plannedPeriod : null;
  const actualPeriod = typeof row?.actualPeriod === "number" ? row.actualPeriod : null;
  const denom = activeBac && activeBac > 0 ? activeBac : 0;

  return (
    <div className="min-w-[248px] space-y-2 rounded-xl border border-white/[0.12] bg-[#121217]/96 px-3.5 py-2.5 text-xs text-zinc-100 shadow-2xl backdrop-blur-xl">
      <div className="flex items-center justify-between gap-3">
        <span className="font-semibold text-[#fafafa]">{fmtPeriod(String(label ?? ""))}</span>
        {spi !== null && (
          <span
            className={`font-mono text-[10.5px] font-medium tabular-nums ${
              spi >= 0.95 ? "text-[#34d399]" : spi >= 0.85 ? "text-amber-300/90" : "text-rose-300/90"
            }`}
          >
            SPI {spi.toFixed(2)}
          </span>
        )}
      </div>

      <div className="space-y-1">
        {payload.map((entry) => {
          const val = Number(entry.value ?? 0);
          const pct = denom > 0 ? `${((val / denom) * 100).toFixed(1)}%` : null;
          return (
            <div key={String(entry.dataKey)} className="flex items-center justify-between gap-4 text-xs">
              <span className="flex items-center gap-1.5 text-zinc-400">
                <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
                {entry.name}
              </span>
              <span className="font-mono font-medium tabular-nums text-zinc-100">
                {fmtSAR(val, true)}
                {pct && <span className="ml-1.5 text-[10.5px] text-zinc-500">{pct}</span>}
              </span>
            </div>
          );
        })}
      </div>

      {(plannedPeriod !== null || sv !== null) && (
        <div className="space-y-1 border-t border-white/[0.08] pt-1.5 text-[11px]">
          {plannedPeriod !== null && (
            <div className="flex items-center justify-between gap-4 text-zinc-400 tabular-nums">
              <span>Period Gain</span>
              <span className="font-mono text-zinc-200">
                {actualPeriod !== null && actualPeriod > 0 ? `+${fmtSAR(actualPeriod, true)}` : fmtSAR(0, true)}
                <span className="ml-1 text-zinc-500">/ {fmtSAR(plannedPeriod, true)} plan</span>
              </span>
            </div>
          )}
          {sv !== null && (
            <div className="flex items-center justify-between gap-4 tabular-nums">
              <span className="text-zinc-400">Net Variance</span>
              <span
                className={`font-mono font-semibold ${
                  sv < 0 ? "text-rose-300/90" : "text-[#34d399]"
                }`}
              >
                {sv > 0 ? `+${fmtSAR(sv, true)}` : sv < 0 ? `-${fmtSAR(Math.abs(sv), true)}` : fmtSAR(0, true)}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function SCurveChart({
  project,
  baselineLabel,
  scaleMultiplier = 1,
  headerControls,
}: {
  project: ProjectDetailDto;
  baselineLabel: string;
  scaleMultiplier?: number;
  basisNote?: string;
  headerControls?: React.ReactNode;
}) {
  const [granularity, setGranularity] = useState<"MONTHLY" | "WEEKLY">("MONTHLY");
  const [showPv, setShowPv] = useState(true);
  const [showEv, setShowEv] = useState(true);
  const [showAc, setShowAc] = useState(true);

  const monthlyData = useMemo(() => {
    const filtered = project.sCurvePoints.filter((s) => s.baselineLabel === baselineLabel);
    const base = filtered.length
      ? filtered
      : project.sCurvePoints.filter((s) => s.baselineLabel === project.sCurvePoints[0]?.baselineLabel);
    return base.map((p) => ({
      ...p,
      pv: Number((p.pv * scaleMultiplier).toFixed(2)),
      ev: p.ev !== null ? Number((p.ev * scaleMultiplier).toFixed(2)) : null,
      ac: p.ac,
      plannedPeriod: Number((p.plannedPeriod * scaleMultiplier).toFixed(2)),
      actualPeriod: Number((p.actualPeriod * scaleMultiplier).toFixed(2)),
    }));
  }, [project.sCurvePoints, baselineLabel, scaleMultiplier]);

  const chartData = useMemo(() => {
    if (granularity === "MONTHLY") return monthlyData;
    const weekly: Array<{
      period: string;
      pv: number;
      ev: number | null;
      ac: number | null;
      plannedPeriod: number;
      actualPeriod: number;
    }> = [];
    for (let i = 0; i < monthlyData.length; i++) {
      const prev = monthlyData[i - 1];
      const curr = monthlyData[i];
      for (let w = 1; w <= 4; w++) {
        const ratio = w / 4;
        const pvPrev = prev?.pv ?? 0;
        const evPrev = prev?.ev ?? 0;
        const acPrev = prev?.ac ?? 0;
        weekly.push({
          period: `${curr.period}-W${w}`,
          pv: Number((pvPrev + (curr.pv - pvPrev) * ratio).toFixed(2)),
          ev: curr.ev !== null ? Number((evPrev + (curr.ev - evPrev) * ratio).toFixed(2)) : null,
          ac: curr.ac !== null ? Number((acPrev + (curr.ac - acPrev) * ratio).toFixed(2)) : null,
          plannedPeriod: Number((curr.plannedPeriod / 4).toFixed(2)),
          actualPeriod: Number((curr.actualPeriod / 4).toFixed(2)),
        });
      }
    }
    return weekly;
  }, [monthlyData, granularity]);

  const dataDateMonth = project.dataDate ? project.dataDate.slice(0, 7) : "";
  const refPeriod =
    granularity === "MONTHLY"
      ? dataDateMonth
      : chartData.find((d) => d.period.startsWith(dataDateMonth))?.period || "";

  const latestActualPoint = useMemo(() => {
    for (let i = monthlyData.length - 1; i >= 0; i--) {
      if (monthlyData[i].ev !== null) return monthlyData[i];
    }
    return monthlyData[monthlyData.length - 1] ?? null;
  }, [monthlyData]);

  const latestPv = latestActualPoint?.pv ?? 0;
  const latestEv = latestActualPoint?.ev ?? 0;
  const latestAc = latestActualPoint?.ac ?? project.actualCost;
  const svLatest = latestEv - latestPv;
  const activeBac =
    project.budgetBac * scaleMultiplier ||
    monthlyData[monthlyData.length - 1]?.pv ||
    0;

  const seriesToggles = [
    {
      key: "pv",
      label: "Target Plan",
      value: fmtSAR(latestPv, true),
      color: "bg-zinc-200",
      active: showPv,
      toggle: () => setShowPv((v) => !v),
    },
    {
      key: "ev",
      label: "Work Done",
      value: fmtSAR(latestEv, true),
      color: "bg-[#34d399]",
      active: showEv,
      toggle: () => setShowEv((v) => !v),
    },
    {
      key: "ac",
      label: "Money Spent",
      value: fmtSAR(latestAc, true),
      color: "bg-[#fbbf24]",
      active: showAc,
      toggle: () => setShowAc((v) => !v),
    },
  ];

  return (
    <CollapsibleSection
      storageKey="overview-scurve"
      testId="chart-scurve"
      title="Progress Over Time"
      summary={
        chartData.length > 0
          ? `${svLatest > 0 ? `+${fmtSAR(svLatest, true)}` : svLatest < 0 ? `-${fmtSAR(Math.abs(svLatest), true)}` : fmtSAR(0, true)} vs plan`
          : undefined
      }
      badge={
        chartData.length > 0 ? (
          <span
            className={`text-xs font-medium tabular-nums ${
              svLatest < 0 ? "text-[#8e8e96]" : "text-[#34d399]"
            }`}
          >
            {svLatest > 0
              ? `+${fmtSAR(svLatest, true)}`
              : svLatest < 0
                ? `-${fmtSAR(Math.abs(svLatest), true)}`
                : fmtSAR(0, true)}{" "}
            <span className="hidden font-normal text-[#8e8e96] 2xl:inline">vs plan</span>
          </span>
        ) : undefined
      }
      headerRight={
        <div className="flex flex-wrap items-center gap-1.5 xl:flex-nowrap">
          {headerControls}
          <div className="flex h-[30px] items-center gap-0.5 rounded-lg border border-white/[0.08] bg-[#0c0c0e] p-[3px] shrink-0">
            <button
              type="button"
              aria-pressed={granularity === "MONTHLY"}
              onClick={() => setGranularity("MONTHLY")}
              className={`h-full rounded-[5px] px-2 text-[11px] font-medium transition-all duration-150 cursor-pointer ${
                granularity === "MONTHLY"
                  ? "bg-[#1e1e22] text-[#fafafa] shadow-[0_1px_2px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.09)]"
                  : "text-[#8e8e96] hover:text-zinc-200"
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              aria-pressed={granularity === "WEEKLY"}
              onClick={() => setGranularity("WEEKLY")}
              className={`h-full rounded-[5px] px-2 text-[11px] font-medium transition-all duration-150 cursor-pointer ${
                granularity === "WEEKLY"
                  ? "bg-[#1e1e22] text-[#fafafa] shadow-[0_1px_2px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.09)]"
                  : "text-[#8e8e96] hover:text-zinc-200"
              }`}
            >
              Weekly
            </button>
          </div>
        </div>
      }
    >
      <div className="p-5 space-y-3">
        {chartData.length === 0 ? (
          <div className="flex h-[300px] flex-col items-center justify-center gap-3 text-center">
            <div className="text-sm text-muted-foreground">
              No Primavera P6 S-Curve series uploaded for this project yet.
            </div>
            <Button size="sm" variant="outline" asChild>
              <Link href="/updates?tab=upload">Upload P6 Schedule (.XER / .XML)</Link>
            </Button>
          </div>
        ) : (
          <>
            <div className="h-[290px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 18, right: 16, left: 4, bottom: 4 }}>
                  <defs>
                    <linearGradient id="pvAreaGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#e4e4e7" stopOpacity={0.14} />
                      <stop offset="95%" stopColor="#e4e4e7" stopOpacity={0.01} />
                    </linearGradient>
                    <linearGradient id="evAreaGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.24} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis dataKey="period" tickFormatter={fmtPeriod} tick={{ fontSize: 11, fill: "var(--chart-tick)" }} minTickGap={22} axisLine={{ stroke: "rgba(255,255,255,0.08)" }} tickLine={false} />
                  <YAxis tickFormatter={shortM} tick={{ fontSize: 11, fill: "var(--chart-tick)" }} width={46} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ stroke: "rgba(255,255,255,0.22)", strokeDasharray: "3 3" }}
                    content={<SCurveTooltip activeBac={activeBac} />}
                  />
                  {refPeriod && (
                    <ReferenceLine
                      x={refPeriod}
                      stroke="rgba(255,255,255,0.22)"
                      strokeDasharray="4 4"
                      label={{ value: `Cut-Off ${fmtPeriod(refPeriod)}`, position: "top", fill: "#a1a1aa", fontSize: 10 }}
                    />
                  )}
                  {showPv && (
                    <Area
                      type="monotone"
                      dataKey="pv"
                      name="Target Plan"
                      stroke="#e4e4e7"
                      strokeOpacity={0.82}
                      strokeWidth={2}
                      fill="url(#pvAreaGradient)"
                      dot={false}
                      activeDot={{ r: 4.5, fill: "#e4e4e7", stroke: "#111113", strokeWidth: 2 }}
                    />
                  )}
                  {showEv && (
                    <Area
                      type="monotone"
                      dataKey="ev"
                      name="Work Done"
                      stroke="#34d399"
                      strokeWidth={2.5}
                      fill="url(#evAreaGradient)"
                      dot={false}
                      connectNulls={false}
                      activeDot={{ r: 4.5, fill: "#34d399", stroke: "#111113", strokeWidth: 2 }}
                    />
                  )}
                  {showAc && (
                    <Line
                      type="monotone"
                      dataKey="ac"
                      name="Money Spent"
                      stroke="#fbbf24"
                      strokeWidth={2}
                      strokeDasharray="5 3"
                      dot={false}
                      connectNulls={false}
                      activeDot={{ r: 4.5, fill: "#fbbf24", stroke: "#111113", strokeWidth: 2 }}
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>

            {/* Interactive Series Toggle Chips */}
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {seriesToggles.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  aria-pressed={s.active}
                  onClick={s.toggle}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs transition-all duration-150 cursor-pointer ${
                    s.active
                      ? "text-zinc-200 hover:bg-white/[0.04]"
                      : "text-zinc-500 opacity-45 hover:opacity-80"
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${s.color} ${s.active ? "" : "opacity-40"}`} />
                  <span>{s.label}</span>
                  <span className="font-mono text-[11px] text-zinc-400 tabular-nums">{s.value}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </CollapsibleSection>
  );
}

function WbsTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{
    payload?: {
      fullName: string;
      "Target %": number;
      "Completed %": number;
      activityCount: number;
      criticalCount: number;
      budget: number;
      earned: number;
    };
  }>;
}) {
  if (!active || !payload?.length || !payload[0]?.payload) return null;
  const row = payload[0].payload;
  const delta = row["Completed %"] - row["Target %"];
  return (
    <div className="min-w-[235px] space-y-1.5 rounded-xl border border-white/[0.12] bg-[#121217]/96 px-3.5 py-2.5 text-xs text-zinc-100 shadow-2xl backdrop-blur-xl">
      <div className="font-semibold text-[#fafafa]">{row.fullName}</div>
      <div className="flex items-center justify-between gap-4 tabular-nums">
        <span className="text-zinc-400">Target %</span>
        <span className="font-mono text-zinc-200">{row["Target %"].toFixed(1)}%</span>
      </div>
      <div className="flex items-center justify-between gap-4 tabular-nums">
        <span className="text-zinc-400">Completed %</span>
        <span className="font-mono font-medium text-[#34d399]">{row["Completed %"].toFixed(1)}%</span>
      </div>
      <div className="flex items-center justify-between gap-4 border-t border-white/[0.08] pt-1.5 text-[11px] tabular-nums">
        <span className="text-zinc-400">Variance</span>
        <span className={`font-mono font-semibold ${delta < 0 ? "text-rose-300/90" : "text-[#34d399]"}`}>
          {delta >= 0 ? "+" : ""}
          {delta.toFixed(1)}%
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 text-[11px] text-zinc-400 tabular-nums">
        <span>Tasks / Critical</span>
        <span className="font-mono text-zinc-200">
          {row.activityCount.toLocaleString("en-US")} / <span className="text-rose-300/90">{row.criticalCount.toLocaleString("en-US")}</span>
        </span>
      </div>
      {row.budget > 0 && (
        <div className="flex items-center justify-between gap-4 text-[11px] text-zinc-400 tabular-nums">
          <span>Earned / Budget</span>
          <span className="font-mono text-zinc-200">
            {fmtSAR(row.earned, true)} / {fmtSAR(row.budget, true)}
          </span>
        </div>
      )}
    </div>
  );
}

export function WbsProgressChart({
  project,
  maxRows = 12,
  detailHref,
}: {
  project: ProjectDetailDto;
  maxRows?: number;
  detailHref?: string;
}) {
  const data = project.wbsNodes.slice(0, maxRows).map((w) => {
    const fullName = w.name.replace(/\s+/g, " ").trim();
    return {
      name: shortWbsLabel(fullName),
      fullName,
      "Target %": Number(w.plannedPct.toFixed(1)),
      "Completed %": Number(w.actualPct.toFixed(1)),
      activityCount: w.activityCount,
      criticalCount: w.criticalCount,
      budget: w.budget,
      earned: w.earned,
    };
  });

  return (
    <Card data-testid="chart-wbs">
      <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
        <div>
          <CardTitle>Work Done by Area</CardTitle>
          <CardDescription>Target vs. Completed % by phase</CardDescription>
        </div>
        {detailHref && (
          <Link
            href={detailHref}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors shrink-0"
          >
            Details
            <ArrowRight className="h-3 w-3" />
          </Link>
        )}
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <div className="flex h-[300px] items-center justify-center text-sm text-muted-foreground">
            No work breakdown imported yet.
          </div>
        ) : (
          <div style={{ height: Math.max(300, Math.min(360, data.length * 36)) }} className="w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart layout="vertical" data={data} margin={{ top: 6, right: 16, left: 4, bottom: 6 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" horizontal={false} />
                <XAxis type="number" domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11, fill: "var(--chart-tick)" }} />
                <YAxis type="category" dataKey="name" width={148} tick={{ fontSize: 11, fill: "var(--chart-tick)" }} />
                <Tooltip cursor={{ fill: "rgba(255,255,255,0.04)" }} content={<WbsTooltip />} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Target %" fill="#94a3b8" barSize={10} radius={[0, 5, 5, 0]} />
                <Bar dataKey="Completed %" fill="#34d399" barSize={10} radius={[0, 5, 5, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function FloatBreakdownTooltip({
  active,
  payload,
  totalActivities,
}: {
  active?: boolean;
  payload?: Array<{ payload?: { bucket: string; label: string; count: number } }>;
  totalActivities: number;
}) {
  if (!active || !payload?.length || !payload[0]?.payload) return null;
  const item = payload[0].payload;
  const sharePct = totalActivities > 0 ? (item.count / totalActivities) * 100 : 0;
  const color = FLOAT_BUCKET_COLORS[item.bucket] ?? "#a1a1aa";

  return (
    <div className="min-w-[188px] space-y-2 rounded-xl border border-white/[0.12] bg-[#121217]/96 px-3.5 py-2.5 text-xs text-zinc-100 shadow-2xl backdrop-blur-xl">
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-1.5 font-semibold text-[#fafafa]">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
          {item.label}
        </span>
        <span className="font-mono text-[10.5px] text-zinc-400">{sharePct.toFixed(1)}%</span>
      </div>
      <div className="font-mono text-base font-semibold text-[#fafafa] tabular-nums">
        {item.count.toLocaleString("en-US")} tasks
      </div>
      <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
        <div
          className="h-full rounded-full"
          style={{ width: `${Math.max(4, Math.min(100, sharePct))}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}

function SlipTrendTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ payload?: { sv: number; spi: number | null } }>;
  label?: string;
}) {
  if (!active || !payload?.length || !payload[0]?.payload) return null;
  const row = payload[0].payload;
  const svColor = row.sv < 0 ? "text-[#f0a3ad]" : "text-[#34d399]";
  return (
    <div className="min-w-[205px] space-y-1.5 rounded-xl border border-white/[0.12] bg-[#121217]/96 px-3.5 py-2.5 text-xs text-zinc-100 shadow-2xl backdrop-blur-xl">
      <div className="font-semibold text-[#fafafa]">{fmtPeriod(String(label ?? ""))}</div>
      <div className="flex items-center justify-between gap-4 tabular-nums">
        <span className="text-zinc-400">Schedule Var.</span>
        <span className={`font-mono font-semibold ${svColor}`}>
          {row.sv > 0 ? `+${fmtSAR(row.sv, true)}` : row.sv < 0 ? `-${fmtSAR(Math.abs(row.sv), true)}` : fmtSAR(0, true)}
        </span>
      </div>
      {row.spi !== null && (
        <div className="flex items-center justify-between gap-4 border-t border-white/[0.07] pt-1.5 text-[11px] tabular-nums">
          <span className="text-zinc-400">SPI Index</span>
          <span
            className={`font-mono font-medium ${
              row.spi >= 0.95 ? "text-[#34d399]" : row.spi >= 0.85 ? "text-amber-300/90" : "text-[#f0a3ad]"
            }`}
          >
            {row.spi.toFixed(2)}
          </span>
        </div>
      )}
    </div>
  );
}

export function FloatDistributionChart({
  project,
  detailHref,
  selectedBucket = null,
  onSelectBucket,
}: {
  project: ProjectDetailDto | ProjectDto;
  detailHref?: string;
  selectedBucket?: string | null;
  onSelectBucket?: (bucket: string | null) => void;
}) {
  const [chartMode, setChartMode] = useState<"profile" | "slip">("profile");

  const hasSCurve =
    "sCurvePoints" in project &&
    Array.isArray(project.sCurvePoints) &&
    project.sCurvePoints.length > 0;

  const slipData = useMemo(() => {
    if (!hasSCurve || !("sCurvePoints" in project)) return [];
    const primaryLabel =
      project.baselines?.find((b) => b.isPrimary)?.label ||
      project.baselines?.[0]?.label ||
      project.sCurvePoints[0]?.baselineLabel;
    return project.sCurvePoints
      .filter((s) => s.baselineLabel === primaryLabel && s.ev !== null)
      .map((s) => {
        const ev = s.ev ?? 0;
        const sv = Number((ev - s.pv).toFixed(2));
        const spi = s.pv > 0 ? ev / s.pv : null;
        return { period: s.period, sv, spi };
      });
  }, [hasSCurve, project]);

  const buckets = useMemo(() => {
    let raw: FloatBucketDto[] = [];
    if (project.floatBuckets && project.floatBuckets.length > 0) {
      raw = project.floatBuckets;
    } else if (project.floatBucketsJson) {
      try {
        const parsed = JSON.parse(project.floatBucketsJson);
        if (Array.isArray(parsed)) raw = parsed;
      } catch {
        raw = [];
      }
    }
    const orderMap = new Map(FLOAT_BUCKET_ORDER.map((k, i) => [k, i]));
    const sorted = [...raw].sort(
      (a, b) => (orderMap.get(a.bucket) ?? 99) - (orderMap.get(b.bucket) ?? 99)
    );
    return sorted.map((b) => ({
      ...b,
      label: FLOAT_FRIENDLY_LABELS[b.bucket] ?? b.bucket,
    }));
  }, [project.floatBuckets, project.floatBucketsJson]);

  const lateCount = buckets
    .filter(
      (b) =>
        b.bucket === "<-150d" ||
        b.bucket === "-150 to -60d" ||
        b.bucket === "-60 to 0d"
    )
    .reduce((sum, b) => sum + b.count, 0);
  const onTrackCount = buckets
    .filter((b) => b.bucket === "1 to 30d" || b.bucket === ">30d")
    .reduce((sum, b) => sum + b.count, 0);
  const doneCount = buckets
    .filter((b) => b.bucket === "Completed")
    .reduce((sum, b) => sum + b.count, 0);
  const bucketTotal = lateCount + onTrackCount + doneCount;
  const totalCount = bucketTotal || project.totalActivities;
  const hasBoundaryBucket = buckets.some((b) => b.bucket === "1 to 30d");

  const activeBucketLabel = selectedBucket
    ? FLOAT_FRIENDLY_LABELS[selectedBucket] ?? selectedBucket
    : null;

  return (
    <CollapsibleSection
      storageKey="schedule-float-dist"
      testId="chart-float-distribution"
      title={chartMode === "slip" ? "Slip Trend" : "Float Distribution"}
      summary={`${lateCount.toLocaleString("en-US")} behind · ${onTrackCount.toLocaleString("en-US")} on track · ${doneCount.toLocaleString("en-US")} done`}
      className="flex h-full flex-col"
      bodyClassName="flex flex-1 flex-col justify-between"
      headerRight={
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {selectedBucket && onSelectBucket && chartMode === "profile" && (
            <button
              type="button"
              onClick={() => onSelectBucket(null)}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-white/[0.1] bg-white/[0.06] px-2 text-xs font-medium text-[#fafafa] transition-colors hover:bg-white/[0.1] cursor-pointer"
            >
              <span>{activeBucketLabel}</span>
              <span aria-hidden="true" className="text-zinc-400">×</span>
            </button>
          )}
          {hasSCurve && slipData.length > 1 && (
            <div className="flex h-[28px] items-center gap-0.5 rounded-lg border border-white/[0.08] bg-[#0c0c0e] p-[3px] shrink-0">
              <button
                type="button"
                aria-pressed={chartMode === "profile"}
                onClick={() => setChartMode("profile")}
                className={`h-full rounded-[5px] px-2.5 text-[11px] font-medium transition-all duration-150 cursor-pointer ${
                  chartMode === "profile"
                    ? "bg-[#1e1e22] text-[#fafafa] shadow-[0_1px_2px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.09)]"
                    : "text-[#8e8e96] hover:text-zinc-200"
                }`}
              >
                Float
              </button>
              <button
                type="button"
                aria-pressed={chartMode === "slip"}
                onClick={() => setChartMode("slip")}
                className={`h-full rounded-[5px] px-2.5 text-[11px] font-medium transition-all duration-150 cursor-pointer ${
                  chartMode === "slip"
                    ? "bg-[#1e1e22] text-[#fafafa] shadow-[0_1px_2px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.09)]"
                    : "text-[#8e8e96] hover:text-zinc-200"
                }`}
              >
                Trend
              </button>
            </div>
          )}
          {detailHref && (
            <Link
              href={detailHref}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#8e8e96] hover:bg-white/[0.05] hover:text-[#fafafa] transition-colors shrink-0"
            >
              Details
              <ArrowRight className="h-3 w-3" />
            </Link>
          )}
        </div>
      }
    >
      <div className="flex flex-1 flex-col justify-center p-5">
        {buckets.length === 0 ? (
          <div className="flex h-[244px] flex-col items-center justify-center gap-3 text-center">
            <div className="text-sm text-muted-foreground">
              No Primavera P6 schedule uploaded yet.
            </div>
            <Button size="sm" variant="outline" asChild>
              <Link href="/updates?tab=upload">Upload P6 Schedule</Link>
            </Button>
          </div>
        ) : chartMode === "slip" && slipData.length > 1 ? (
          <div className="h-[244px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={slipData} margin={{ top: 18, right: 16, left: 4, bottom: 4 }}>
                <defs>
                  <linearGradient id="slipTrendGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#e07a88" stopOpacity={0.26} />
                    <stop offset="95%" stopColor="#e07a88" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis
                  dataKey="period"
                  tickFormatter={fmtPeriod}
                  tick={{ fontSize: 11, fill: "var(--chart-tick)" }}
                  minTickGap={22}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={shortM}
                  tick={{ fontSize: 11, fill: "var(--chart-tick)" }}
                  width={46}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ stroke: "rgba(255,255,255,0.2)", strokeDasharray: "3 3" }}
                  content={<SlipTrendTooltip />}
                />
                <ReferenceLine y={0} stroke="rgba(255,255,255,0.22)" strokeDasharray="4 4" />
                <Area
                  type="monotone"
                  dataKey="sv"
                  name="Schedule Variance"
                  stroke="#e07a88"
                  strokeWidth={2}
                  fill="url(#slipTrendGrad)"
                  dot={false}
                  activeDot={{ r: 4.5, fill: "#e07a88", stroke: "#111113", strokeWidth: 2 }}
                  animationDuration={550}
                  animationEasing="ease-out"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="h-[244px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={buckets}
                margin={{ top: 24, right: 12, left: 4, bottom: 4 }}
                barCategoryGap="28%"
              >
                <defs>
                  {buckets.map((entry, idx) => {
                    const col = FLOAT_BUCKET_COLORS[entry.bucket] ?? "#a1a1aa";
                    return (
                      <linearGradient key={entry.bucket} id={`floatGrad-${idx}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={col} stopOpacity={0.9} />
                        <stop offset="100%" stopColor={col} stopOpacity={0.32} />
                      </linearGradient>
                    );
                  })}
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11.5, fill: "var(--chart-tick)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, (max: number) => Math.max(10, Math.ceil(max * 1.18))]}
                  tick={{ fontSize: 11, fill: "var(--chart-tick)" }}
                  width={44}
                  axisLine={false}
                  tickLine={false}
                />
                {hasBoundaryBucket && (
                  <ReferenceLine
                    x={FLOAT_FRIENDLY_LABELS["1 to 30d"]}
                    stroke="rgba(255,255,255,0.16)"
                    strokeDasharray="3 3"
                    label={{ value: "0d", position: "top", fill: "#71717a", fontSize: 10 }}
                  />
                )}
                <Tooltip
                  cursor={{ fill: "rgba(255,255,255,0.03)" }}
                  content={<FloatBreakdownTooltip totalActivities={totalCount} />}
                />
                <Bar
                  dataKey="count"
                  name="Tasks"
                  radius={[6, 6, 1, 1]}
                  maxBarSize={44}
                  minPointSize={5}
                  animationDuration={550}
                  animationEasing="ease-out"
                  cursor={onSelectBucket ? "pointer" : undefined}
                  onClick={(entry) => {
                    if (!onSelectBucket) return;
                    const clickedBucket = (entry as { bucket?: string })?.bucket;
                    if (!clickedBucket) return;
                    onSelectBucket(clickedBucket === selectedBucket ? null : clickedBucket);
                  }}
                >
                  <LabelList
                    dataKey="count"
                    position="top"
                    formatter={(v: unknown) => Number(v ?? 0).toLocaleString("en-US")}
                    style={{ fill: "#a1a1aa", fontSize: 11, fontWeight: 500 }}
                  />
                  {buckets.map((entry, idx) => (
                    <Cell
                      key={entry.bucket}
                      fill={`url(#floatGrad-${idx})`}
                      fillOpacity={selectedBucket && selectedBucket !== entry.bucket ? 0.22 : 1}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </CollapsibleSection>
  );
}

function CostHistogramTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{
    dataKey?: string;
    name?: string;
    value?: number;
    color?: string;
    payload?: { "Target Spend"?: number; "Earned Spend"?: number; cumTarget?: number; cumEarned?: number };
  }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  const target = row?.["Target Spend"] ?? payload.find((p) => p.dataKey === "Target Spend")?.value;
  const earned = row?.["Earned Spend"] ?? payload.find((p) => p.dataKey === "Earned Spend")?.value;
  const variance = typeof target === "number" && typeof earned === "number" ? earned - target : null;
  const execPct = typeof target === "number" && typeof earned === "number" && target > 0 ? (earned / target) * 100 : null;
  const cumEarned = typeof row?.cumEarned === "number" ? row.cumEarned : null;

  return (
    <div className="min-w-[235px] space-y-1.5 rounded-xl border border-white/[0.12] bg-[#111114]/96 px-3.5 py-2.5 text-xs text-zinc-100 shadow-2xl backdrop-blur-xl">
      <div className="flex items-center justify-between gap-3">
        <span className="font-semibold text-[#fafafa]">{fmtPeriod(String(label ?? ""))}</span>
        {execPct !== null && (
          <span
            className={`font-mono text-[10.5px] font-medium tabular-nums ${
              execPct >= 95 ? "text-[#34d399]" : execPct >= 60 ? "text-amber-300/90" : "text-rose-300/90"
            }`}
          >
            {execPct.toFixed(0)}% of plan
          </span>
        )}
      </div>
      {payload.map((entry) => (
        <div key={String(entry.dataKey)} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-[#8e8e96]">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{
                backgroundColor: entry.dataKey === "Earned Spend" ? "#34d399" : "#e4e4e7",
              }}
            />
            {entry.name}
          </span>
          <span className="font-mono font-medium tabular-nums text-[#fafafa]">
            {fmtSAR(Number(entry.value ?? 0), true)}
          </span>
        </div>
      ))}
      {variance !== null && (
        <div className="flex items-center justify-between gap-4 border-t border-white/[0.08] pt-1.5">
          <span className="text-[#8e8e96]">Monthly Variance</span>
          <span
            className={`font-mono font-semibold tabular-nums ${
              variance < 0 ? "text-rose-300/90" : "text-[#34d399]"
            }`}
          >
            {variance > 0 ? `+${fmtSAR(variance, true)}` : variance < 0 ? `-${fmtSAR(Math.abs(variance), true)}` : fmtSAR(0, true)}
          </span>
        </div>
      )}
      {cumEarned !== null && cumEarned > 0 && (
        <div className="flex items-center justify-between gap-4 text-[11px] text-[#8e8e96] tabular-nums">
          <span>Cumulative Earned</span>
          <span className="font-mono text-zinc-200">{fmtSAR(cumEarned, true)}</span>
        </div>
      )}
    </div>
  );
}

export function ResourceCostHistogram({
  project,
  baselineLabel,
  scaleMultiplier = 1,
}: {
  project: ProjectDetailDto;
  baselineLabel: string;
  scaleMultiplier?: number;
}) {
  const [showTarget, setShowTarget] = useState(true);
  const [showEarned, setShowEarned] = useState(true);

  const data = useMemo(() => {
    const filtered = project.sCurvePoints.filter((s) => s.baselineLabel === baselineLabel);
    const list = filtered.length ? filtered : project.sCurvePoints;
    return list.reduce<
      Array<{
        period: string;
        "Target Spend": number;
        "Earned Spend": number;
        cumTarget: number;
        cumEarned: number;
      }>
    >((acc, s) => {
      const targetVal = Math.round(s.plannedPeriod * scaleMultiplier);
      const earnedVal = Math.round(s.actualPeriod * scaleMultiplier);
      const prev = acc[acc.length - 1];
      acc.push({
        period: s.period,
        "Target Spend": targetVal,
        "Earned Spend": earnedVal,
        cumTarget: (prev?.cumTarget ?? 0) + targetVal,
        cumEarned: (prev?.cumEarned ?? 0) + earnedVal,
      });
      return acc;
    }, []);
  }, [project.sCurvePoints, baselineLabel, scaleMultiplier]);

  return (
    <CollapsibleSection
      storageKey="finance-cost-histogram"
      testId="chart-cost-histogram"
      title="Monthly Planned vs. Earned Value"
      summary={`${data.length} monthly periods`}
      headerRight={
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-pressed={showTarget}
            onClick={() => setShowTarget((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11.5px] font-medium transition-all duration-150 cursor-pointer ${
              showTarget
                ? "text-zinc-200 hover:bg-white/[0.04]"
                : "text-zinc-500 opacity-45 hover:opacity-80"
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-[#e4e4e7]" />
            Target Spend
          </button>
          <button
            type="button"
            aria-pressed={showEarned}
            onClick={() => setShowEarned((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11.5px] font-medium transition-all duration-150 cursor-pointer ${
              showEarned
                ? "text-zinc-200 hover:bg-white/[0.04]"
                : "text-zinc-500 opacity-45 hover:opacity-80"
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-[#34d399]" />
            Earned Spend
          </button>
        </div>
      }
    >
      <div className="p-5">
        {data.length === 0 ? (
          <div className="flex h-[300px] flex-col items-center justify-center gap-3 text-center">
            <div className="text-sm text-muted-foreground">
              No monthly P6 cashflow spread uploaded yet.
            </div>
            <Button size="sm" variant="outline" asChild>
              <Link href="/updates?tab=upload">Upload P6 Schedule</Link>
            </Button>
          </div>
        ) : (
          <div className="h-[300px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ top: 10, right: 14, left: 4, bottom: 8 }} barGap={2}>
                <defs>
                  <linearGradient id="costTargetGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#e4e4e7" stopOpacity={0.62} />
                    <stop offset="100%" stopColor="#e4e4e7" stopOpacity={0.14} />
                  </linearGradient>
                  <linearGradient id="costEarnedGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#34d399" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#34d399" stopOpacity={0.32} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis dataKey="period" tickFormatter={fmtPeriod} tick={{ fontSize: 11, fill: "var(--chart-tick)" }} minTickGap={20} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={shortM} tick={{ fontSize: 11, fill: "var(--chart-tick)" }} width={46} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: "rgba(255,255,255,0.035)" }} content={<CostHistogramTooltip />} />
                {showTarget && <Bar dataKey="Target Spend" fill="url(#costTargetGrad)" radius={[5, 5, 1, 1]} maxBarSize={22} />}
                {showEarned && <Bar dataKey="Earned Spend" fill="url(#costEarnedGrad)" radius={[5, 5, 1, 1]} maxBarSize={22} />}
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </CollapsibleSection>
  );
}

function DonutTooltip({
  active,
  payload,
  total,
}: {
  active?: boolean;
  payload?: Array<{ payload?: { name: string; value: number; color: string } }>;
  total: number;
}) {
  if (!active || !payload?.length || !payload[0]?.payload) return null;
  const item = payload[0].payload;
  const pct = total > 0 ? (item.value / total) * 100 : 0;
  return (
    <div className="min-w-[180px] space-y-1 rounded-xl border border-white/[0.12] bg-[#121217]/96 px-3 py-2 text-xs text-zinc-100 shadow-2xl backdrop-blur-xl">
      <div className="flex items-center gap-1.5 font-semibold text-[#fafafa]">
        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
        {item.name}
      </div>
      <div className="flex items-center justify-between gap-4 tabular-nums">
        <span className="font-mono font-medium text-zinc-200">{item.value.toLocaleString("en-US")} tasks</span>
        <span className="font-mono text-zinc-400">{pct.toFixed(1)}%</span>
      </div>
    </div>
  );
}

export function ActivityStatusDonut({ project }: { project: ProjectDetailDto }) {
  const data = [
    { name: "Completed", value: project.completeActivities, color: "#34d399" },
    { name: "In Progress", value: project.activeActivities, color: "#fbbf24" },
    { name: "Not Started", value: project.notStartedActivities, color: "#64748b" },
  ].filter((d) => d.value > 0);
  const total = data.reduce((sum, d) => sum + d.value, 0);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>Activity Status Breakdown</CardTitle>
        <CardDescription>
          {project.totalActivities.toLocaleString("en-US")} total activities • {project.criticalActivities.toLocaleString("en-US")} critical (Float ≤ 0)
        </CardDescription>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <div className="flex h-[240px] items-center justify-center text-sm text-muted-foreground">
            Activity counts unlock when a P6 schedule is uploaded.
          </div>
        ) : (
          <div className="h-[240px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={54} outerRadius={84} paddingAngle={2}>
                  {data.map((d) => (
                    <Cell key={d.name} fill={d.color} />
                  ))}
                </Pie>
                <Tooltip content={<DonutTooltip total={total} />} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
