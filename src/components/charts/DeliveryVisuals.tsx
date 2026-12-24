"use client";
import React, { useMemo, useState } from "react";
import { CollapsibleSection } from "@/components/ui/CollapsibleSection";
import { cn } from "@/lib/utils";
import { fmtPct } from "@/lib/evm";
import type { ProjectDetailDto } from "@/types/pms";

const READY_STATUSES = new Set(["APPROVED", "FAT_PASSED", "DELIVERED", "PASSED"]);
const RISK_STATUSES = new Set(["OVERDUE", "DELAYED", "FAILED"]);

const COLORS = {
  emerald: "#34d399",
  amber: "#fbbf24",
  rose: "rgba(224, 122, 136, 0.58)",
  track: "rgba(255, 255, 255, 0.08)",
};

export function DeliveryReadinessCard({
  project,
  onSelectDiscipline,
}: {
  project: ProjectDetailDto;
  onSelectDiscipline?: (tab: "engineering" | "materials" | "outage") => void;
}) {
  const [activeSeg, setActiveSeg] = useState<"ready" | "active" | "risk" | null>(null);

  const stats = useMemo(() => {
    const eng = project.engineeringDocs ?? [];
    const proc = project.procurementItems ?? [];
    const comm = project.commissioningTests ?? [];
    const all = [
      ...eng.map((d) => d.status.toUpperCase()),
      ...proc.map((m) => m.status.toUpperCase()),
      ...comm.map((t) => t.status.toUpperCase()),
    ];

    let ready = 0;
    let risk = 0;
    let active = 0;
    for (const s of all) {
      if (READY_STATUSES.has(s)) ready += 1;
      else if (RISK_STATUSES.has(s)) risk += 1;
      else active += 1;
    }

    const engReady = eng.filter((d) => READY_STATUSES.has(d.status.toUpperCase())).length;
    const procReady = proc.filter((m) => READY_STATUSES.has(m.status.toUpperCase())).length;
    const commReady = comm.filter((t) => READY_STATUSES.has(t.status.toUpperCase())).length;

    return {
      total: all.length,
      ready,
      active,
      risk,
      engReady,
      engTotal: eng.length,
      procReady,
      procTotal: proc.length,
      commReady,
      commTotal: comm.length,
    };
  }, [project.engineeringDocs, project.procurementItems, project.commissioningTests]);

  const hasItems = stats.total > 0;
  const totalTicks = 40;
  const readyPct = hasItems ? (stats.ready / stats.total) * 100 : project.overallProgressPct;
  const activePct = hasItems ? (stats.active / stats.total) * 100 : 0;
  const riskPct = hasItems ? (stats.risk / stats.total) * 100 : 0;

  const readyTicks = Math.max(0, Math.min(totalTicks, Math.round((readyPct / 100) * totalTicks)));
  const activeTicks = hasItems
    ? Math.max(0, Math.min(totalTicks - readyTicks, Math.round((activePct / 100) * totalTicks)))
    : 0;
  const riskTicks = hasItems
    ? Math.max(0, Math.min(totalTicks - readyTicks - activeTicks, Math.round((riskPct / 100) * totalTicks)))
    : 0;

  const centerHeadline = !hasItems
    ? fmtPct(project.overallProgressPct, 0)
    : activeSeg === "ready"
      ? String(stats.ready)
      : activeSeg === "active"
        ? String(stats.active)
        : activeSeg === "risk"
          ? String(stats.risk)
          : fmtPct(readyPct, 0);

  const centerCaption = !hasItems
    ? "no items logged"
    : activeSeg === "ready"
      ? `ready (${fmtPct(readyPct, 0)})`
      : activeSeg === "active"
        ? `active (${fmtPct(activePct, 0)})`
        : activeSeg === "risk"
          ? `at risk (${fmtPct(riskPct, 0)})`
          : `${stats.ready}/${stats.total} ready`;

  const legendItems: Array<{
    key: "risk" | "active" | "ready";
    label: string;
    count: number;
    dot: string;
  }> = [
    { key: "ready", label: "Ready", count: stats.ready, dot: "bg-[#34d399]" },
    { key: "active", label: "Active", count: stats.active, dot: "bg-[#fbbf24]" },
    { key: "risk", label: "At Risk", count: stats.risk, dot: "bg-[#e07a88]" },
  ];

  return (
    <CollapsibleSection
      storageKey="delivery-readiness-ring"
      testId="delivery-readiness-card"
      title="Delivery Readiness"
      summary={hasItems ? `${stats.ready}/${stats.total} ready` : fmtPct(project.overallProgressPct, 0)}
      className="flex h-full flex-col"
      bodyClassName="flex flex-1 flex-col"
    >
      <div className="flex flex-1 flex-col items-center justify-between gap-4 p-5">
        <svg
          width="228"
          height="148"
          viewBox="0 0 228 152"
          onMouseLeave={() => setActiveSeg(null)}
          aria-label={`Delivery readiness ${centerHeadline}`}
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

            let segKey: "ready" | "active" | "risk" | "none" = "none";
            if (!hasItems) {
              segKey = i < readyTicks ? "ready" : "none";
            } else if (i < readyTicks) {
              segKey = "ready";
            } else if (i < readyTicks + activeTicks) {
              segKey = "active";
            } else if (i < readyTicks + activeTicks + riskTicks || i >= readyTicks + activeTicks) {
              segKey = stats.risk > 0 ? "risk" : "none";
            }

            const isDimmed = activeSeg !== null && segKey !== activeSeg;
            const stroke =
              segKey === "ready"
                ? COLORS.emerald
                : segKey === "active"
                  ? COLORS.amber
                  : segKey === "risk"
                    ? COLORS.rose
                    : COLORS.track;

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
                onMouseEnter={() => {
                  if (hasItems && segKey !== "none") setActiveSeg(segKey);
                }}
                className={cn(
                  "transition-[stroke,stroke-opacity] duration-200 ease-out",
                  hasItems && segKey !== "none" && "cursor-pointer"
                )}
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
            {([
              { key: "engineering" as const, label: "Eng", ready: stats.engReady, total: stats.engTotal },
              { key: "materials" as const, label: "FAT", ready: stats.procReady, total: stats.procTotal },
              { key: "outage" as const, label: "SAT", ready: stats.commReady, total: stats.commTotal },
            ]).map((d) =>
              onSelectDiscipline ? (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => onSelectDiscipline(d.key)}
                  className="mx-0.5 rounded-lg px-1.5 py-1 transition-colors hover:bg-white/[0.04] cursor-pointer"
                >
                  <div className="text-[10.5px] font-medium text-[#a1a1aa]">{d.label}</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#fafafa]">
                    {d.total > 0 ? `${d.ready}/${d.total}` : "—"}
                  </div>
                </button>
              ) : (
                <div key={d.key} className="px-1.5 py-1">
                  <div className="text-[10.5px] font-medium text-[#a1a1aa]">{d.label}</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#fafafa]">
                    {d.total > 0 ? `${d.ready}/${d.total}` : "—"}
                  </div>
                </div>
              )
            )}
          </div>

          <div
            className="grid w-full grid-cols-3 gap-1.5 border-t border-white/[0.06] pt-2.5 text-[11px] tabular-nums"
            onMouseLeave={() => setActiveSeg(null)}
          >
            {legendItems.map((item) => (
              <button
                key={item.key}
                type="button"
                onMouseEnter={() => hasItems && setActiveSeg(item.key)}
                onFocus={() => hasItems && setActiveSeg(item.key)}
                onBlur={() => setActiveSeg(null)}
                className={cn(
                  "flex flex-col items-start rounded-lg px-2 py-1 text-left transition-colors",
                  hasItems ? "cursor-pointer" : "cursor-default opacity-60",
                  activeSeg === item.key ? "bg-white/[0.07]" : hasItems && "hover:bg-white/[0.04]"
                )}
              >
                <span className="flex items-center gap-1.5 text-[#a1a1aa]">
                  <span className={cn("h-1.5 w-1.5 rounded-full", item.dot)} />
                  {item.label}
                </span>
                <span className="mt-0.5 font-mono font-medium text-[#fafafa]">
                  {item.count}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </CollapsibleSection>
  );
}
