"use client";
import React, { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CollapsibleSection } from "@/components/ui/CollapsibleSection";
import { cn } from "@/lib/utils";
import { daysDiff, fmtIndex, fmtPct } from "@/lib/evm";
import type { StaffProfile } from "@/lib/staff";
import type { FloatBucketDto, P6ActivityDto, ProjectDetailDto } from "@/types/pms";

export const SCHEDULE_COLORS = {
  emerald: "#34d399",
  amber: "#fbbf24",
  rose: "#e07a88",
  zincLight: "#e4e4e7",
  zincMuted: "#71717a",
  zincDim: "#52525b",
} as const;

export type LookaheadHorizonKey =
  | "overdue"
  | "active"
  | "w1"
  | "w2"
  | "w3"
  | "w4"
  | "later";

export const LOOKAHEAD_HORIZON_META: Array<{
  key: LookaheadHorizonKey;
  label: string;
}> = [
  { key: "overdue", label: "Overdue" },
  { key: "active", label: "Active" },
  { key: "w1", label: "Wk 1" },
  { key: "w2", label: "Wk 2" },
  { key: "w3", label: "Wk 3" },
  { key: "w4", label: "Wk 4" },
  { key: "later", label: "Later" },
];

export function matchLeadForWbs(team: StaffProfile[], wbsName: string): StaffProfile {
  const low = (wbsName || "").toLowerCase();
  let dept: StaffProfile["department"] = "Project Management";
  if (
    low.includes("eng") ||
    low.includes("study") ||
    low.includes("calc") ||
    low.includes("design") ||
    low.includes("submittal")
  ) {
    dept = "Engineering";
  } else if (
    low.includes("material") ||
    low.includes("switch") ||
    low.includes("panel") ||
    low.includes("fat") ||
    low.includes("manuf") ||
    low.includes("equip") ||
    low.includes("proc")
  ) {
    dept = "Procurement";
  } else if (
    low.includes("test") ||
    low.includes("comm") ||
    low.includes("outage") ||
    low.includes("energ")
  ) {
    dept = "Commissioning";
  }
  return (
    team.find((s) => s.department === dept) ||
    team.find((s) => s.department === "Project Management") ||
    team[0]
  );
}

export function classifyLookaheadHorizon(
  activity: P6ActivityDto,
  dataDate: string
): LookaheadHorizonKey {
  const dd = dataDate || new Date().toISOString().slice(0, 10);
  const isComplete =
    activity.statusCode === "TK_Complete" || Boolean(activity.actualFinish);

  if (!isComplete && activity.plannedFinish && activity.plannedFinish < dd) {
    return "overdue";
  }
  if (activity.statusCode === "TK_Active") {
    return "active";
  }
  const refDate = activity.plannedStart || activity.plannedFinish;
  if (!refDate) return "later";
  const offset = daysDiff(dd, refDate);
  if (offset === null) return "later";
  if (offset <= 7) return "w1";
  if (offset <= 14) return "w2";
  if (offset <= 21) return "w3";
  if (offset <= 28) return "w4";
  return "later";
}

export interface EnrichedMilestone extends P6ActivityDto {
  msStatus: "COMPLETED" | "OVERDUE" | "UPCOMING";
  varDays: number | null;
  daysFromCutOff: number | null;
}

function parseProjectBuckets(project: ProjectDetailDto): FloatBucketDto[] {
  if (project.floatBuckets && project.floatBuckets.length > 0) {
    return project.floatBuckets;
  }
  if (project.floatBucketsJson) {
    try {
      const parsed = JSON.parse(project.floatBucketsJson);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      return [];
    }
  }
  return [];
}

export function ScheduleHealthCard({ project }: { project: ProjectDetailDto }) {
  const [activeSeg, setActiveSeg] = useState<"behind" | "ontrack" | "done" | null>(null);

  const buckets = useMemo(() => parseProjectBuckets(project), [project]);
  const behindCount = useMemo(
    () =>
      buckets
        .filter(
          (b) =>
            b.bucket === "<-150d" ||
            b.bucket === "-150 to -60d" ||
            b.bucket === "-60 to 0d"
        )
        .reduce((s, b) => s + b.count, 0),
    [buckets]
  );
  const onTrackCount = useMemo(
    () =>
      buckets
        .filter((b) => b.bucket === "1 to 30d" || b.bucket === ">30d")
        .reduce((s, b) => s + b.count, 0),
    [buckets]
  );
  const doneCount = useMemo(
    () =>
      buckets
        .filter((b) => b.bucket === "Completed")
        .reduce((s, b) => s + b.count, 0),
    [buckets]
  );

  const fallbackTotal = Math.max(
    1,
    project.totalActivities ||
      project.completeActivities + project.activeActivities + project.notStartedActivities
  );
  const rawTotal = behindCount + onTrackCount + doneCount;
  const effDone = rawTotal > 0 ? doneCount : project.completeActivities;
  const effBehind = rawTotal > 0 ? behindCount : project.criticalActivities;
  const effOnTrack =
    rawTotal > 0
      ? onTrackCount
      : Math.max(0, fallbackTotal - effDone - effBehind);
  const total = Math.max(1, effDone + effOnTrack + effBehind);

  const healthyPct = ((effDone + effOnTrack) / total) * 100;
  const donePct = (effDone / total) * 100;
  const onTrackPct = (effOnTrack / total) * 100;
  const behindPct = (effBehind / total) * 100;

  const totalTicks = 40;
  const doneTicks = Math.round((effDone / total) * totalTicks);
  const onTrackTicks = Math.round((effOnTrack / total) * totalTicks);

  const totalDelay = Math.abs(Math.min(0, project.floatTotal));
  const worstFloatAbs = useMemo(() => {
    const worstTask = project.activities.reduce(
      (max, a) => Math.max(max, Math.abs(Math.min(0, a.totalFloatDays))),
      0
    );
    return Math.max(totalDelay, worstTask);
  }, [project.activities, totalDelay]);

  const centerHeadline =
    activeSeg === "done"
      ? effDone.toLocaleString("en-US")
      : activeSeg === "ontrack"
        ? effOnTrack.toLocaleString("en-US")
        : activeSeg === "behind"
          ? effBehind.toLocaleString("en-US")
          : fmtPct(healthyPct, 0);

  const centerCaption =
    activeSeg === "done"
      ? `done (${fmtPct(donePct, 1)})`
      : activeSeg === "ontrack"
        ? `on track (${fmtPct(onTrackPct, 1)})`
        : activeSeg === "behind"
          ? `behind (${fmtPct(behindPct, 1)})`
          : "healthy & done";

  const legendItems: Array<{
    key: "behind" | "ontrack" | "done";
    label: string;
    count: number;
    dot: string;
  }> = [
    { key: "behind", label: "Behind", count: effBehind, dot: "bg-[#e07a88]" },
    { key: "ontrack", label: "On Track", count: effOnTrack, dot: "bg-[#fbbf24]" },
    { key: "done", label: "Done", count: effDone, dot: "bg-[#34d399]" },
  ];

  const spiTone =
    project.spi >= 0.95
      ? "text-[#34d399]"
      : project.spi >= 0.85
        ? "text-amber-300/90"
        : "text-[#f0a3ad]";

  return (
    <CollapsibleSection
      storageKey="schedule-health-ring"
      testId="schedule-health-card"
      title="Schedule Health"
      summary={`${fmtPct(healthyPct, 0)} healthy & done`}
      className="flex h-full flex-col"
      bodyClassName="flex flex-1 flex-col"
    >
      <div className="flex flex-1 flex-col items-center justify-between gap-4 p-5">
        <svg
          width="228"
          height="148"
          viewBox="0 0 228 152"
          onMouseLeave={() => setActiveSeg(null)}
          aria-label={`Schedule health ${fmtPct(healthyPct, 0)} healthy and done`}
        >
          {Array.from({ length: totalTicks }).map((_, i) => {
            const angleDeg = -205 + (i / (totalTicks - 1)) * 230;
            const rad = (angleDeg * Math.PI) / 180;
            const r1 = 74;
            const r2 = 93;
            const cx = 114;
            const cy = 110;
            const x1 = cx + r1 * Math.cos(rad);
            const y1 = cy + r1 * Math.sin(rad);
            const x2 = cx + r2 * Math.cos(rad);
            const y2 = cy + r2 * Math.sin(rad);

            const segKey: "done" | "ontrack" | "behind" =
              i < doneTicks
                ? "done"
                : i < doneTicks + onTrackTicks
                  ? "ontrack"
                  : "behind";
            const isDimmed = activeSeg !== null && activeSeg !== segKey;
            const stroke =
              segKey === "done"
                ? SCHEDULE_COLORS.emerald
                : segKey === "ontrack"
                  ? SCHEDULE_COLORS.amber
                  : "rgba(224, 122, 136, 0.42)";

            return (
              <line
                key={i}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={stroke}
                strokeOpacity={isDimmed ? 0.16 : 1}
                strokeWidth={3.6}
                strokeLinecap="round"
                onMouseEnter={() => setActiveSeg(segKey)}
                className="cursor-pointer transition-[stroke,stroke-opacity] duration-200 ease-out"
              />
            );
          })}
          <text
            x="114"
            y="98"
            textAnchor="middle"
            className="fill-[#fafafa] font-sans text-[26px] font-semibold"
          >
            {centerHeadline}
          </text>
          <text
            x="114"
            y="119"
            textAnchor="middle"
            className="fill-[#8e8e96] font-mono text-[10.5px]"
          >
            {centerCaption}
          </text>
        </svg>

        <div className="w-full space-y-3 border-t border-white/[0.06] pt-3">
          <div className="grid grid-cols-3 divide-x divide-white/[0.06] text-center">
            <div className="px-1.5">
              <div className="text-[10.5px] font-medium text-[#a1a1aa]">SPI</div>
              <div className={cn("mt-0.5 font-mono text-sm font-semibold tabular-nums", spiTone)}>
                {fmtIndex(project.spi)}
              </div>
            </div>
            <div className="px-1.5">
              <div className="text-[10.5px] font-medium text-[#a1a1aa]">Deepest</div>
              <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#fafafa]">
                {worstFloatAbs > 0 ? `-${worstFloatAbs}d` : "0d"}
              </div>
            </div>
            <div className="px-1.5">
              <div className="text-[10.5px] font-medium text-[#a1a1aa]">Cut-Off</div>
              <div className="mt-0.5 font-mono text-[11px] font-medium tabular-nums text-zinc-200 leading-5">
                {project.dataDate || "Live"}
              </div>
            </div>
          </div>

          <div
            className="grid w-full grid-cols-3 gap-1.5 border-t border-white/[0.06] pt-2.5 text-[11px] tabular-nums"
            onMouseLeave={() => setActiveSeg(null)}
          >
            {legendItems.map((item) => (
              <button
                key={item.key}
                type="button"
                onMouseEnter={() => setActiveSeg(item.key)}
                onFocus={() => setActiveSeg(item.key)}
                onBlur={() => setActiveSeg(null)}
                className={cn(
                  "flex flex-col items-start rounded-lg px-2 py-1 text-left transition-colors cursor-pointer",
                  activeSeg === item.key ? "bg-white/[0.07]" : "hover:bg-white/[0.04]"
                )}
              >
                <span className="flex items-center gap-1.5 text-[#a1a1aa]">
                  <span className={cn("h-1.5 w-1.5 rounded-full", item.dot)} />
                  {item.label}
                </span>
                <span className="mt-0.5 font-mono font-medium text-[#fafafa]">
                  {item.count.toLocaleString("en-US")}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </CollapsibleSection>
  );
}

function LookaheadTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{
    payload?: {
      label: string;
      critical: number;
      nonCritical: number;
      total: number;
    };
  }>;
}) {
  if (!active || !payload?.length || !payload[0]?.payload) return null;
  const row = payload[0].payload;

  return (
    <div className="min-w-[180px] space-y-1.5 rounded-xl border border-white/[0.12] bg-[#121217]/96 px-3.5 py-2.5 text-xs text-zinc-100 shadow-2xl backdrop-blur-xl">
      <div className="flex items-center justify-between gap-3">
        <span className="font-semibold text-[#fafafa]">{row.label}</span>
        <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
          {row.total.toLocaleString("en-US")}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 tabular-nums">
        <span className="flex items-center gap-1.5 text-zinc-400">
          <span className="h-2 w-2 rounded-full bg-[#e07a88]" />
          Critical
        </span>
        <span className="font-mono font-medium text-[#f0a3ad]">
          {row.critical.toLocaleString("en-US")}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 tabular-nums">
        <span className="flex items-center gap-1.5 text-zinc-400">
          <span className="h-2 w-2 rounded-full bg-[#34d399]" />
          Float
        </span>
        <span className="font-mono font-medium text-[#34d399]">
          {row.nonCritical.toLocaleString("en-US")}
        </span>
      </div>
    </div>
  );
}

export function LookaheadWorkloadChart({
  activities,
  dataDate,
  selectedHorizon,
  onSelectHorizon,
}: {
  activities: P6ActivityDto[];
  dataDate: string;
  selectedHorizon: LookaheadHorizonKey | null;
  onSelectHorizon: (key: LookaheadHorizonKey | null) => void;
}) {
  const data = useMemo(() => {
    const counts = new Map<
      LookaheadHorizonKey,
      { critical: number; nonCritical: number }
    >();
    for (const meta of LOOKAHEAD_HORIZON_META) {
      counts.set(meta.key, { critical: 0, nonCritical: 0 });
    }
    for (const a of activities) {
      const k = classifyLookaheadHorizon(a, dataDate);
      const bucket = counts.get(k)!;
      if (a.totalFloatDays <= 0 || a.isCritical) bucket.critical += 1;
      else bucket.nonCritical += 1;
    }
    return LOOKAHEAD_HORIZON_META.map((meta) => {
      const b = counts.get(meta.key)!;
      return {
        key: meta.key,
        label: meta.label,
        critical: b.critical,
        nonCritical: b.nonCritical,
        total: b.critical + b.nonCritical,
      };
    });
  }, [activities, dataDate]);

  const activeLabel = selectedHorizon
    ? LOOKAHEAD_HORIZON_META.find((m) => m.key === selectedHorizon)?.label ?? selectedHorizon
    : null;

  return (
    <CollapsibleSection
      storageKey="schedule-lookahead-chart"
      testId="chart-lookahead-workload"
      title="Lookahead Workload"
      summary={`${activities.length.toLocaleString("en-US")} tasks`}
      className="flex h-full flex-col"
      bodyClassName="flex flex-1 flex-col justify-between"
      headerRight={
        <div className="flex items-center gap-2.5">
          {selectedHorizon && (
            <button
              type="button"
              onClick={() => onSelectHorizon(null)}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-white/[0.1] bg-white/[0.06] px-2 text-xs font-medium text-[#fafafa] transition-colors hover:bg-white/[0.1] cursor-pointer"
            >
              <span>{activeLabel}</span>
              <span aria-hidden="true" className="text-zinc-400">×</span>
            </button>
          )}
          <div className="hidden sm:flex items-center gap-3 text-[11px] text-[#8e8e96]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#e07a88]" />
              Critical
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#34d399]" />
              Float
            </span>
          </div>
        </div>
      }
    >
      <div className="p-5">
        {activities.length === 0 ? (
          <div className="flex h-[240px] items-center justify-center text-sm text-muted-foreground">
            No tasks in this window.
          </div>
        ) : (
          <div className="h-[240px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data}
                margin={{ top: 18, right: 12, left: 4, bottom: 4 }}
                barCategoryGap="28%"
              >
                <defs>
                  <linearGradient id="lhCritGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={SCHEDULE_COLORS.rose} stopOpacity={0.9} />
                    <stop offset="100%" stopColor={SCHEDULE_COLORS.rose} stopOpacity={0.4} />
                  </linearGradient>
                  <linearGradient id="lhNormGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={SCHEDULE_COLORS.emerald} stopOpacity={0.85} />
                    <stop offset="100%" stopColor={SCHEDULE_COLORS.emerald} stopOpacity={0.35} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11.5, fill: "var(--chart-tick)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  domain={[0, (max: number) => Math.max(5, Math.ceil(max * 1.18))]}
                  tick={{ fontSize: 11, fill: "var(--chart-tick)" }}
                  width={40}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "rgba(255,255,255,0.03)" }}
                  content={<LookaheadTooltip />}
                />
                <Bar
                  dataKey="critical"
                  stackId="work"
                  maxBarSize={34}
                  fill="url(#lhCritGrad)"
                  animationDuration={550}
                  animationEasing="ease-out"
                  cursor="pointer"
                  onClick={(entry) => {
                    const key = (entry as { key?: LookaheadHorizonKey })?.key;
                    if (!key) return;
                    onSelectHorizon(selectedHorizon === key ? null : key);
                  }}
                />
                <Bar
                  dataKey="nonCritical"
                  stackId="work"
                  maxBarSize={34}
                  radius={[5, 5, 0, 0]}
                  fill="url(#lhNormGrad)"
                  animationDuration={550}
                  animationEasing="ease-out"
                  cursor="pointer"
                  onClick={(entry) => {
                    const key = (entry as { key?: LookaheadHorizonKey })?.key;
                    if (!key) return;
                    onSelectHorizon(selectedHorizon === key ? null : key);
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </CollapsibleSection>
  );
}

export function LookaheadWbsRail({
  activities,
  selectedWbs,
  onSelectWbs,
}: {
  activities: P6ActivityDto[];
  selectedWbs: string;
  onSelectWbs: (wbs: string) => void;
}) {
  const rows = useMemo(() => {
    const map = new Map<string, { wbsName: string; total: number; critical: number }>();
    for (const a of activities) {
      const key = a.wbsName || "General";
      const cur = map.get(key) || { wbsName: key, total: 0, critical: 0 };
      cur.total += 1;
      if (a.totalFloatDays <= 0 || a.isCritical) cur.critical += 1;
      map.set(key, cur);
    }
    return Array.from(map.values())
      .sort((a, b) => {
        if (b.critical !== a.critical) return b.critical - a.critical;
        return b.total - a.total;
      })
      .slice(0, 5);
  }, [activities]);

  return (
    <CollapsibleSection
      storageKey="schedule-lookahead-wbs"
      title="Active Areas"
      summary={`${rows.length} areas`}
      className="flex h-full flex-col"
      bodyClassName="flex flex-1 flex-col"
      headerRight={
        selectedWbs !== "ALL" ? (
          <button
            type="button"
            onClick={() => onSelectWbs("ALL")}
            className="inline-flex h-7 items-center rounded-md px-2 text-xs font-medium text-zinc-300 hover:bg-white/[0.06] hover:text-[#fafafa] cursor-pointer"
          >
            Clear ×
          </button>
        ) : undefined
      }
    >
      <div className="flex flex-1 flex-col justify-center gap-1 p-3.5">
        {rows.length === 0 ? (
          <div className="py-10 text-center text-sm text-muted-foreground">
            No active areas.
          </div>
        ) : (
          rows.map((r) => {
            const active = selectedWbs === r.wbsName;
            const critPct = r.total > 0 ? Math.round((r.critical / r.total) * 100) : 0;
            const normPct = Math.max(0, 100 - critPct);
            return (
              <button
                key={r.wbsName}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectWbs(active ? "ALL" : r.wbsName)}
                className={cn(
                  "w-full rounded-xl border px-3 py-2 text-left transition-all duration-150 cursor-pointer",
                  active
                    ? "border-white/[0.18] bg-white/[0.08]"
                    : "border-transparent hover:border-white/[0.08] hover:bg-white/[0.03]"
                )}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="min-w-0 truncate font-medium text-[#fafafa]">
                    {r.wbsName}
                  </span>
                  <span className="shrink-0 font-mono text-[11px] tabular-nums">
                    <span className={r.critical > 0 ? "text-[#f0a3ad] font-semibold" : "text-zinc-400"}>
                      {r.critical}
                    </span>
                    <span className="text-zinc-500">/{r.total}</span>
                  </span>
                </div>
                <div
                  className="mt-2 flex h-[3px] w-full gap-0.5 overflow-hidden rounded-full bg-white/[0.06]"
                  aria-hidden="true"
                >
                  {critPct > 0 && (
                    <div
                      className="h-full rounded-full bg-[#e07a88]"
                      style={{ width: `${critPct}%` }}
                    />
                  )}
                  {normPct > 0 && (
                    <div
                      className="h-full rounded-full bg-[#34d399]/75"
                      style={{ width: `${normPct}%` }}
                    />
                  )}
                </div>
              </button>
            );
          })
        )}
      </div>
    </CollapsibleSection>
  );
}

export function ContractualGateTrack({
  project,
  milestones,
}: {
  project: ProjectDetailDto;
  milestones: EnrichedMilestone[];
}) {
  const dd = project.dataDate || new Date().toISOString().slice(0, 10);

  const gates = useMemo(() => {
    const findGateMilestone = (tag: "FAT" | "TCC" | "PAC" | "FAC") => {
      const wordRe = new RegExp(`\\b${tag}\\b`, "i");
      const phraseRe =
        tag === "FAT"
          ? /factory acceptance/i
          : tag === "TCC"
            ? /technical completion/i
            : tag === "PAC"
              ? /preliminary acceptance|provisional acceptance/i
              : /final acceptance/i;
      return milestones
        .filter((m) => wordRe.test(m.taskName) || phraseRe.test(m.taskName))
        .sort((a, b) => (a.plannedFinish || "9999").localeCompare(b.plannedFinish || "9999"))[0];
    };

    const fatMs = findGateMilestone("FAT");
    const tccMs = findGateMilestone("TCC");
    const pacMs = findGateMilestone("PAC");
    const facMs = findGateMilestone("FAC");

    const rawGates = [
      {
        label: "Start",
        date: project.planStart || "",
        actualDate: project.planStart && project.planStart <= dd ? project.planStart : "",
      },
      {
        label: "FAT",
        date: fatMs?.plannedFinish || "",
        actualDate: fatMs?.actualFinish || (fatMs?.msStatus === "COMPLETED" ? fatMs.plannedFinish : ""),
      },
      {
        label: "TCC",
        date: project.tccDate || tccMs?.plannedFinish || "",
        actualDate: project.tccDate
          ? project.tccDate <= dd
            ? project.tccDate
            : ""
          : tccMs?.actualFinish || (tccMs?.msStatus === "COMPLETED" ? tccMs.plannedFinish : ""),
      },
      {
        label: "PAC",
        date: project.pacDate || pacMs?.plannedFinish || "",
        actualDate: project.pacDate
          ? project.pacDate <= dd
            ? project.pacDate
            : ""
          : pacMs?.actualFinish || (pacMs?.msStatus === "COMPLETED" ? pacMs.plannedFinish : ""),
      },
      {
        label: "FAC",
        date: project.facDate || facMs?.plannedFinish || "",
        actualDate: project.facDate
          ? project.facDate <= dd
            ? project.facDate
            : ""
          : facMs?.actualFinish || (facMs?.msStatus === "COMPLETED" ? facMs.plannedFinish : ""),
      },
    ];

    return rawGates.map((g) => {
      const done = Boolean(g.actualDate);
      const diff = g.date ? daysDiff(dd, g.date) : null;
      const overdue = !done && diff !== null && diff < 0;
      const status: "done" | "overdue" | "upcoming" | "tbd" = !g.date
        ? "tbd"
        : done
          ? "done"
          : overdue
            ? "overdue"
            : "upcoming";
      const relLabel =
        status === "tbd"
          ? "TBD"
          : status === "done"
            ? "Done"
            : status === "overdue"
              ? `${diff ?? 0}d`
              : `In ${diff ?? 0}d`;
      return { ...g, status, relLabel };
    });
  }, [project.planStart, project.tccDate, project.pacDate, project.facDate, milestones, dd]);

  const completedCount = gates.filter((g) => g.status === "done").length;

  return (
    <CollapsibleSection
      storageKey="schedule-milestone-gates"
      title="Key Gates"
      summary={`${completedCount}/${gates.length} done`}
    >
      <div className="grid grid-cols-1 divide-y divide-white/[0.06] md:grid-cols-5 md:divide-y-0 md:divide-x">
        {gates.map((gate) => {
          const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
            const rect = e.currentTarget.getBoundingClientRect();
            e.currentTarget.style.setProperty("--spot-x", `${e.clientX - rect.left}px`);
            e.currentTarget.style.setProperty("--spot-y", `${e.clientY - rect.top}px`);
          };
          const dotColor =
            gate.status === "done"
              ? "bg-[#34d399]"
              : gate.status === "overdue"
                ? "bg-[#e07a88]"
                : gate.status === "upcoming"
                  ? "bg-[#fbbf24]"
                  : "bg-zinc-600";
          const relColor =
            gate.status === "done"
              ? "text-[#34d399]"
              : gate.status === "overdue"
                ? "text-[#f0a3ad]"
                : gate.status === "upcoming"
                  ? "text-amber-300/85"
                  : "text-zinc-500";

          return (
            <div
              key={gate.label}
              onMouseMove={handleMove}
              className="group relative flex flex-col gap-2 overflow-hidden px-4 py-3.5 transition-colors duration-200 hover:bg-white/[0.02]"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                style={{
                  background:
                    "radial-gradient(200px circle at var(--spot-x, 50%) var(--spot-y, 50%), rgba(255,255,255,0.045), transparent 70%)",
                }}
              />
              <div className="relative flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[12.5px] font-medium text-zinc-200">
                  <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", dotColor)} />
                  {gate.label}
                </span>
                <span className={cn("font-mono text-[10.5px] font-medium tabular-nums", relColor)}>
                  {gate.relLabel}
                </span>
              </div>
              <div className="relative font-mono text-[15px] font-semibold tracking-[-0.02em] text-[#fafafa] tabular-nums">
                {gate.actualDate || gate.date || "—"}
              </div>
            </div>
          );
        })}
      </div>
    </CollapsibleSection>
  );
}

function toPeriodKey(dateStr: string, useMonthly: boolean): string {
  const m = /^(\d{4})-(\d{2})/.exec(dateStr);
  if (!m) return dateStr;
  if (useMonthly) return `${m[1]}-${m[2]}`;
  const q = Math.floor((Number(m[2]) - 1) / 3) + 1;
  return `${m[1]} Q${q}`;
}

function BurnupTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{
    payload?: { planned: number; achieved: number | null };
  }>;
  label?: string;
}) {
  if (!active || !payload?.length || !payload[0]?.payload) return null;
  const row = payload[0].payload;
  const gap = row.achieved !== null ? row.achieved - row.planned : null;

  return (
    <div className="min-w-[180px] space-y-1.5 rounded-xl border border-white/[0.12] bg-[#121217]/96 px-3.5 py-2.5 text-xs text-zinc-100 shadow-2xl backdrop-blur-xl">
      <div className="font-semibold text-[#fafafa]">{label}</div>
      <div className="flex items-center justify-between gap-4 tabular-nums">
        <span className="flex items-center gap-1.5 text-zinc-400">
          <span className="h-2 w-2 rounded-full bg-[#e4e4e7]" />
          Planned
        </span>
        <span className="font-mono font-medium text-zinc-100">{row.planned}</span>
      </div>
      {row.achieved !== null && (
        <div className="flex items-center justify-between gap-4 tabular-nums">
          <span className="flex items-center gap-1.5 text-zinc-400">
            <span className="h-2 w-2 rounded-full bg-[#34d399]" />
            Done
          </span>
          <span className="font-mono font-medium text-[#34d399]">
            {row.achieved}
            {gap !== null && (
              <span className={cn("ml-1.5 text-[10.5px]", gap < 0 ? "text-[#f0a3ad]" : "text-zinc-400")}>
                {gap > 0 ? `+${gap}` : gap}
              </span>
            )}
          </span>
        </div>
      )}
    </div>
  );
}

export function MilestoneBurnupChart({
  milestones,
  dataDate,
}: {
  milestones: EnrichedMilestone[];
  dataDate: string;
}) {
  const { data, refPeriod } = useMemo(() => {
    const dated = milestones
      .map((m) => m.plannedFinish || m.actualFinish)
      .filter(Boolean)
      .sort();
    if (dated.length === 0) return { data: [], refPeriod: "" };

    const spanDays = daysDiff(dated[0], dated[dated.length - 1]) ?? 365;
    const useMonthly = spanDays <= 370;
    const ddKey = dataDate ? toPeriodKey(dataDate, useMonthly) : "";

    const periodSet = new Set<string>();
    for (const m of milestones) {
      if (m.plannedFinish) periodSet.add(toPeriodKey(m.plannedFinish, useMonthly));
      if (m.actualFinish) periodSet.add(toPeriodKey(m.actualFinish, useMonthly));
    }
    if (ddKey) periodSet.add(ddKey);

    const periods = Array.from(periodSet).sort();
    const rows = periods.map((period) => {
      const planned = milestones.filter(
        (m) => m.plannedFinish && toPeriodKey(m.plannedFinish, useMonthly) <= period
      ).length;
      const isPastOrCurrent = !ddKey || period <= ddKey;
      const achieved = isPastOrCurrent
        ? milestones.filter((m) => {
            if (m.msStatus !== "COMPLETED") return false;
            const doneDate = m.actualFinish || m.plannedFinish;
            return doneDate ? toPeriodKey(doneDate, useMonthly) <= period : false;
          }).length
        : null;
      return { period, planned, achieved };
    });

    return { data: rows, refPeriod: ddKey };
  }, [milestones, dataDate]);

  return (
    <CollapsibleSection
      storageKey="schedule-milestone-burnup"
      testId="chart-milestone-burnup"
      title="Milestone Trajectory"
      summary={`${milestones.length} gates`}
      className="flex h-full flex-col"
      bodyClassName="flex flex-1 flex-col justify-between"
      headerRight={
        <div className="hidden sm:flex items-center gap-3 text-[11px] text-[#8e8e96]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#e4e4e7]" />
            Planned
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#34d399]" />
            Done
          </span>
        </div>
      }
    >
      <div className="p-5">
        {data.length === 0 ? (
          <div className="flex h-[240px] items-center justify-center text-sm text-muted-foreground">
            No dated milestones.
          </div>
        ) : (
          <div className="h-[240px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data} margin={{ top: 18, right: 16, left: 4, bottom: 4 }}>
                <defs>
                  <linearGradient id="msPlannedGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={SCHEDULE_COLORS.zincLight} stopOpacity={0.14} />
                    <stop offset="95%" stopColor={SCHEDULE_COLORS.zincLight} stopOpacity={0.01} />
                  </linearGradient>
                  <linearGradient id="msAchievedGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={SCHEDULE_COLORS.emerald} stopOpacity={0.26} />
                    <stop offset="95%" stopColor={SCHEDULE_COLORS.emerald} stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis
                  dataKey="period"
                  tick={{ fontSize: 11, fill: "var(--chart-tick)" }}
                  minTickGap={22}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  domain={[0, (max: number) => Math.max(4, Math.ceil(max * 1.15))]}
                  tick={{ fontSize: 11, fill: "var(--chart-tick)" }}
                  width={36}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ stroke: "rgba(255,255,255,0.2)", strokeDasharray: "3 3" }}
                  content={<BurnupTooltip />}
                />
                {refPeriod && (
                  <ReferenceLine
                    x={refPeriod}
                    stroke="rgba(255,255,255,0.2)"
                    strokeDasharray="4 4"
                    label={{ value: "Cut-Off", position: "top", fill: "#a1a1aa", fontSize: 10 }}
                  />
                )}
                <Area
                  type="monotone"
                  dataKey="planned"
                  stroke={SCHEDULE_COLORS.zincLight}
                  strokeOpacity={0.78}
                  strokeWidth={1.75}
                  fill="url(#msPlannedGrad)"
                  dot={false}
                  activeDot={{ r: 4, fill: "#e4e4e7", stroke: "#111113", strokeWidth: 2 }}
                  animationDuration={550}
                  animationEasing="ease-out"
                />
                <Area
                  type="monotone"
                  dataKey="achieved"
                  stroke={SCHEDULE_COLORS.emerald}
                  strokeWidth={2.25}
                  fill="url(#msAchievedGrad)"
                  dot={false}
                  connectNulls={false}
                  activeDot={{ r: 4.5, fill: SCHEDULE_COLORS.emerald, stroke: "#111113", strokeWidth: 2 }}
                  animationDuration={550}
                  animationEasing="ease-out"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </CollapsibleSection>
  );
}

export function MilestoneWatchlist({
  milestones,
  onSelectMilestone,
}: {
  milestones: EnrichedMilestone[];
  onSelectMilestone: (m: EnrichedMilestone) => void;
}) {
  const priority = useMemo(() => {
    const overdue = milestones
      .filter((m) => m.msStatus === "OVERDUE")
      .sort((a, b) => (a.varDays ?? 0) - (b.varDays ?? 0));
    const upcoming = milestones
      .filter((m) => m.msStatus === "UPCOMING")
      .sort((a, b) =>
        (a.plannedFinish || "9999").localeCompare(b.plannedFinish || "9999")
      );
    return [...overdue, ...upcoming].slice(0, 4);
  }, [milestones]);

  return (
    <CollapsibleSection
      storageKey="schedule-milestone-watchlist"
      title="Next & Overdue"
      summary={`${priority.length} gates`}
      className="flex h-full flex-col"
      bodyClassName="flex flex-1 flex-col"
    >
      <div className="flex flex-1 flex-col justify-center gap-1 p-3.5">
        {priority.length === 0 ? (
          <div className="py-10 text-center text-sm text-muted-foreground">
            All milestones done.
          </div>
        ) : (
          priority.map((m) => {
            const isOverdue = m.msStatus === "OVERDUE";
            const pillText = isOverdue
              ? m.varDays !== null
                ? `${m.varDays}d`
                : m.daysFromCutOff !== null
                  ? `${m.daysFromCutOff}d`
                  : "Late"
              : m.daysFromCutOff !== null
                ? `In ${m.daysFromCutOff}d`
                : "Next";
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectMilestone(m)}
                className="group w-full rounded-xl border border-transparent px-3 py-2 text-left transition-all duration-150 hover:border-white/[0.08] hover:bg-white/[0.03] cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-xs font-medium text-[#fafafa]">
                    {m.taskName}
                  </span>
                  <span
                    className={cn(
                      "shrink-0 rounded-md border px-1.5 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums",
                      isOverdue
                        ? "border-rose-400/20 bg-rose-400/10 text-[#f0a3ad]"
                        : "border-amber-300/20 bg-amber-300/10 text-amber-200"
                    )}
                  >
                    {pillText}
                  </span>
                </div>
                <div className="mt-1 font-mono text-[11px] text-[#8e8e96] tabular-nums">
                  {m.plannedFinish || "TBD"}
                </div>
              </button>
            );
          })
        )}
      </div>
    </CollapsibleSection>
  );
}
