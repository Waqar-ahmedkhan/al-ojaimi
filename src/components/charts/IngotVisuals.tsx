"use client";
import React, { useState } from "react";
import Link from "next/link";
import { CollapsibleSection } from "@/components/ui/CollapsibleSection";
import { fmtIndex, fmtPct, fmtSAR } from "@/lib/evm";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { AnimatedTextValue } from "@/components/ui/AnimatedTextValue";
import { getStaffForProject } from "@/lib/staff";
import type { ProjectDetailDto } from "@/types/pms";

function shortWbsLabel(raw: string): string {
  const clean = raw.replace(/\s+/g, " ").trim();
  const low = clean.toLowerCase();
  if (low.includes("general") && low.includes("preparat")) return "General Setup";
  if (low.includes("testing") && low.includes("commission")) return "Testing & Comm.";
  if (low.includes("equipment") && low.includes("material")) return "Materials & Equip.";
  if (low.includes("engineering")) return "Engineering";
  if (low.includes("key milestone")) return "Key Milestones";
  if (low.includes("close-out") || low.includes("close out")) return "Close-Out";
  return clean.length > 18 ? `${clean.slice(0, 17)}…` : clean;
}

function shortPersonName(raw: string): string {
  return raw.replace(/^(Eng\.?|Dr\.?|Mr\.?)\s+/i, "").trim();
}

function stageBarColor(pct: number): string {
  if (pct < 10) return "bg-zinc-400/80";
  if (pct < 55) return "bg-amber-400/85";
  return "bg-emerald-400/90";
}

export function DeliveryPipelineFlow({ project }: { project: ProjectDetailDto }) {
  const team = getStaffForProject(project.contractNo);
  const engLeadRaw =
    project.engineeringDocs?.[0]?.owner ||
    project.peName ||
    team.find((s) => s.department === "Engineering")?.name ||
    "Ahmed Al-Dossary";
  const procLeadRaw =
    team.find((s) => s.department === "Procurement")?.name || "Faisal Al-Qahtani";
  const rawCommLead = project.commissioningTests?.[0]?.engineer || "";
  const commLeadRaw =
    rawCommLead && rawCommLead.toLowerCase() !== engLeadRaw.toLowerCase()
      ? rawCommLead
      : team.find((s) => s.department === "Commissioning")?.name || "Tariq Al-Harbi";

  const engDocs = project.engineeringDocs ?? [];
  const engApproved = engDocs.filter((d) => d.status === "APPROVED").length;
  const engReview = engDocs.filter((d) => d.status === "IN_REVIEW").length;
  const engDetail = engDocs.length
    ? `${engApproved}/${engDocs.length} approved · ${engReview} in review`
    : `${project.wbsNodes.length} WBS areas · P6 tracked`;

  const procItems = project.procurementItems ?? [];
  const procReady = procItems.filter((m) => m.status === "FAT_PASSED" || m.status === "DELIVERED").length;
  const procDelayed = procItems.filter((m) => m.status === "DELAYED").length;
  const procDetail = procItems.length
    ? `${procReady}/${procItems.length} FAT/delivered · ${procDelayed} delayed`
    : "PO & FAT schedule tracked";

  const commTests = project.commissioningTests ?? [];
  const commPassed = commTests.filter((t) => t.status === "PASSED").length;
  const commDetail = commTests.length
    ? `${commPassed}/${commTests.length} passed · TCC ${project.tccDate || "TBD"}`
    : `TCC ${project.tccDate || "TBD"} · PAC ${project.pacDate || "TBD"}`;

  const constDetail = `${project.completeActivities.toLocaleString("en-US")} done · ${project.activeActivities.toLocaleString("en-US")} active tasks`;

  const stages = [
    {
      title: "Engineering",
      pct: project.engPct,
      staff: engLeadRaw,
      href: "/delivery?tab=engineering",
      meta: engDocs.length ? `${engApproved}/${engDocs.length} approved` : `${project.wbsNodes.length} areas`,
      breakdown: engDetail,
    },
    {
      title: "Materials & FAT",
      pct: project.procPct,
      staff: procLeadRaw,
      href: "/delivery?tab=materials",
      meta: procItems.length ? `${procReady}/${procItems.length} ready` : "FAT tracked",
      breakdown: procDetail,
    },
    {
      title: "Construction",
      pct: project.constPct,
      staff: project.pmName || "Basem Mohamed",
      href: "/delivery?tab=wbs",
      meta: `${project.completeActivities.toLocaleString("en-US")} done`,
      breakdown: constDetail,
    },
    {
      title: "Testing & Handover",
      pct: project.commPct,
      staff: commLeadRaw,
      href: "/delivery?tab=outage",
      meta: commTests.length ? `${commPassed}/${commTests.length} passed` : project.tccDate || "TBD",
      breakdown: commDetail,
    },
  ];

  const collapsedSummary = `Eng ${fmtPct(project.engPct, 0)} · FAT ${fmtPct(project.procPct, 0)} · Const ${fmtPct(project.constPct, 0)} · Test ${fmtPct(project.commPct, 0)}`;

  return (
    <CollapsibleSection
      storageKey="overview-pipeline"
      testId="delivery-pipeline-flow"
      title="Project Delivery Pipeline"
      summary={collapsedSummary}
      headerRight={
        <Link
          href="/delivery"
          className="group inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#8e8e96] transition-colors hover:bg-white/[0.05] hover:text-[#fafafa]"
        >
          <span>Details</span>
          <span aria-hidden="true" className="transition-transform duration-150 group-hover:translate-x-0.5">
            →
          </span>
        </Link>
      }
    >
      <div className="grid grid-cols-1 divide-y divide-white/[0.06] md:grid-cols-4 md:divide-y-0 md:divide-x">
        {stages.map((s) => {
          const fillColor = stageBarColor(s.pct);
          const widthPct = s.pct > 0 ? Math.max(6, Math.min(100, s.pct)) : 0;

          const handleStageMove = (e: React.MouseEvent<HTMLAnchorElement>) => {
            const rect = e.currentTarget.getBoundingClientRect();
            e.currentTarget.style.setProperty("--spot-x", `${e.clientX - rect.left}px`);
            e.currentTarget.style.setProperty("--spot-y", `${e.clientY - rect.top}px`);
          };

          return (
            <Link
              key={s.title}
              href={s.href}
              onMouseMove={handleStageMove}
              className="group relative flex flex-col justify-between gap-3.5 overflow-hidden p-5 transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.99] hover:bg-white/[0.025]"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                style={{
                  background:
                    "radial-gradient(220px circle at var(--spot-x, 50%) var(--spot-y, 50%), rgba(255,255,255,0.05), transparent 70%)",
                }}
              />
              <div className="relative flex items-center justify-between gap-2">
                <span className="truncate text-[13px] font-medium text-zinc-300 transition-colors group-hover:text-[#fafafa]">
                  {s.title}
                </span>
                <span
                  aria-hidden="true"
                  className="text-xs leading-none text-zinc-400 opacity-0 -translate-x-0.5 transition-all duration-200 group-hover:opacity-100 group-hover:translate-x-0"
                >
                  ↗
                </span>
              </div>

              <div className="relative space-y-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="font-sans text-[26px] font-semibold leading-none tracking-[-0.03em] text-[#fafafa] tabular-nums">
                    <AnimatedTextValue value={fmtPct(s.pct, 1)} />
                  </div>
                  <span className="truncate font-mono text-[10.5px] text-zinc-400 tabular-nums transition-opacity duration-200 group-hover:opacity-0">
                    {s.meta}
                  </span>
                </div>

                <div className="h-[6px] w-full overflow-hidden rounded-full bg-white/[0.06]" aria-hidden="true">
                  <div
                    className={`h-full rounded-full transition-[width] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${fillColor}`}
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
              </div>

              <div className="relative h-5 flex items-center text-[12px] text-[#a1a1aa]">
                <div className="flex items-center gap-2 transition-all duration-200 group-hover:opacity-0 group-hover:-translate-y-0.5 min-w-0">
                  <UserAvatar name={s.staff} size="xs" />
                  <span className="truncate font-medium text-zinc-300">
                    {shortPersonName(s.staff)}
                  </span>
                </div>
                <div className="pointer-events-none absolute inset-0 flex items-center font-mono text-[11px] text-zinc-200 tabular-nums opacity-0 translate-y-0.5 transition-all duration-200 group-hover:opacity-100 group-hover:translate-y-0">
                  <span className="truncate">{s.breakdown}</span>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </CollapsibleSection>
  );
}

export function RadialCompletionGauge({
  project,
  scaleMultiplier = 1,
}: {
  project: ProjectDetailDto;
  scaleMultiplier?: number;
}) {
  const [activeSegment, setActiveSegment] = useState<"done" | "active" | "remaining" | null>(null);
  const totalTicks = 40;
  const actualTicks = Math.max(0, Math.min(totalTicks, Math.round((project.overallProgressPct / 100) * totalTicks)));
  const targetTicks = Math.max(0, Math.min(totalTicks, Math.round((project.plannedProgressPct / 100) * totalTicks)));
  const earnedScaled = project.earnedValue * scaleMultiplier;
  const activeBac = project.budgetBac * scaleMultiplier;
  const deltaPct = project.overallProgressPct - project.plannedProgressPct;
  const spiTone =
    project.spi >= 0.95 ? "text-[#34d399]" : project.spi >= 0.85 ? "text-amber-300/90" : "text-zinc-200";

  const totalTasks = Math.max(
    1,
    project.totalActivities ||
      project.completeActivities + project.activeActivities + project.notStartedActivities
  );
  const doneTaskPct = (project.completeActivities / totalTasks) * 100;
  const activeTaskPct = (project.activeActivities / totalTasks) * 100;
  const openTaskPct = Math.max(0, 100 - doneTaskPct - activeTaskPct);

  const centerHeadline =
    activeSegment === "done"
      ? project.completeActivities.toLocaleString("en-US")
      : activeSegment === "active"
        ? project.activeActivities.toLocaleString("en-US")
        : activeSegment === "remaining"
          ? project.notStartedActivities.toLocaleString("en-US")
          : fmtPct(project.overallProgressPct, 1);

  const centerCaption =
    activeSegment === "done"
      ? `completed (${fmtPct(doneTaskPct, 1)})`
      : activeSegment === "active"
        ? `active · target ${fmtPct(project.plannedProgressPct, 1)}`
        : activeSegment === "remaining"
          ? `not started · ${fmtSAR(Math.max(0, activeBac - earnedScaled), true)} left`
          : `${fmtSAR(earnedScaled, true)} earned`;

  const taskRows: Array<{
    key: "done" | "active" | "remaining";
    label: string;
    count: number;
    pct: number;
    dot: string;
  }> = [
    { key: "done", label: "Done", count: project.completeActivities, pct: doneTaskPct, dot: "bg-[#34d399]" },
    { key: "active", label: "Active", count: project.activeActivities, pct: activeTaskPct, dot: "bg-[#fbbf24]" },
    { key: "remaining", label: "Open", count: project.notStartedActivities, pct: openTaskPct, dot: "bg-white/[0.24]" },
  ];

  return (
    <CollapsibleSection
      storageKey="overview-gauge"
      testId="radial-completion-gauge"
      title="Overall Completion"
      summary={`${fmtPct(project.overallProgressPct, 1)} actual · ${fmtPct(project.plannedProgressPct, 1)} target`}
      badge={
        <span
          className={
            deltaPct >= 0
              ? "font-mono text-xs font-medium tabular-nums text-[#34d399]"
              : "font-mono text-xs font-medium tabular-nums text-[#8e8e96]"
          }
        >
          {deltaPct >= 0 ? "+" : ""}
          {deltaPct.toFixed(1)}%
        </span>
      }
      headerRight={
        <Link
          href="/schedule"
          className="group inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#8e8e96] transition-colors hover:bg-white/[0.05] hover:text-[#fafafa]"
        >
          <span>Schedule</span>
          <span aria-hidden="true" className="transition-transform duration-150 group-hover:translate-x-0.5">
            →
          </span>
        </Link>
      }
      className="flex h-full flex-col"
      bodyClassName="flex flex-1 flex-col"
    >
      <div className="flex flex-1 flex-col items-center justify-between gap-4 p-5">
        <div className="relative flex items-center justify-center">
          <svg
            width="228"
            height="156"
            viewBox="0 0 228 156"
            onMouseLeave={() => setActiveSegment(null)}
            aria-label={`Overall completion ${fmtPct(project.overallProgressPct, 1)}`}
          >
            {Array.from({ length: totalTicks }).map((_, i) => {
              const angleDeg = -205 + (i / (totalTicks - 1)) * 230;
              const rad = (angleDeg * Math.PI) / 180;
              const isTargetMarker = i === Math.max(0, targetTicks - 1) && targetTicks > 0;
              const r1 = 74;
              const r2 = isTargetMarker ? 99 : 93;
              const cx = 114;
              const cy = 110;
              const x1 = cx + r1 * Math.cos(rad);
              const y1 = cy + r1 * Math.sin(rad);
              const x2 = cx + r2 * Math.cos(rad);
              const y2 = cy + r2 * Math.sin(rad);
              const isActual = i < actualTicks;
              const isTarget = i < targetTicks;
              const segKey: "done" | "active" | "remaining" = isActual
                ? "done"
                : isTarget
                  ? "active"
                  : "remaining";
              const isDimmed = activeSegment !== null && activeSegment !== segKey;
              const stroke = isActual
                ? "#34d399"
                : isTargetMarker
                  ? "#fbbf24"
                  : isTarget
                    ? "rgba(251, 191, 36, 0.38)"
                    : "rgba(255, 255, 255, 0.08)";
              return (
                <line
                  key={i}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={stroke}
                  strokeOpacity={isDimmed ? 0.22 : 1}
                  strokeWidth={isTargetMarker ? 4.2 : 3.6}
                  strokeLinecap="round"
                  onMouseEnter={() => setActiveSegment(segKey)}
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
        </div>

        <div className="w-full space-y-3.5 border-t border-white/[0.06] pt-3.5">
          <div className="grid grid-cols-3 divide-x divide-white/[0.06] text-center">
            <div className="px-2">
              <div className="text-[10.5px] font-medium text-[#a1a1aa]">SPI</div>
              <div className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${spiTone}`}>
                {fmtIndex(project.spi)}
              </div>
            </div>
            <div className="px-2">
              <div className="text-[10.5px] font-medium text-[#a1a1aa]">Target</div>
              <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#fbbf24]">
                {fmtPct(project.plannedProgressPct, 1)}
              </div>
            </div>
            <div className="px-2">
              <div className="text-[10.5px] font-medium text-[#a1a1aa]">Tasks</div>
              <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#fafafa]">
                {project.totalActivities.toLocaleString("en-US")}
              </div>
            </div>
          </div>

          <div
            className="space-y-2.5 border-t border-white/[0.06] pt-3"
            onMouseLeave={() => setActiveSegment(null)}
          >
            <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06] gap-0.5">
              {taskRows.map((row) =>
                row.pct > 0 ? (
                  <div
                    key={row.key}
                    onMouseEnter={() => setActiveSegment(row.key)}
                    style={{ width: `${Math.max(4, row.pct)}%` }}
                    className={`h-full rounded-full cursor-pointer transition-opacity duration-200 ${row.dot} ${
                      activeSegment !== null && activeSegment !== row.key ? "opacity-25" : "opacity-100"
                    }`}
                  />
                ) : null
              )}
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-[11px] tabular-nums">
              {taskRows.map((row) => (
                <button
                  key={row.key}
                  type="button"
                  onMouseEnter={() => setActiveSegment(row.key)}
                  onFocus={() => setActiveSegment(row.key)}
                  onBlur={() => setActiveSegment(null)}
                  className={`flex flex-col items-start rounded-lg px-2 py-1 text-left transition-colors cursor-pointer ${
                    activeSegment === row.key ? "bg-white/[0.07]" : "hover:bg-white/[0.04]"
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-[#a1a1aa]">
                    <span className={`h-1.5 w-1.5 rounded-full ${row.dot}`} />
                    {row.label}
                  </span>
                  <span className="mt-0.5 font-mono font-medium text-[#fafafa]">
                    {row.count.toLocaleString("en-US")}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </CollapsibleSection>
  );
}

export function DottedPhaseBars({
  project,
  onSelectArea,
}: {
  project: ProjectDetailDto;
  onSelectArea?: (name: string) => void;
}) {
  const [mode, setMode] = useState<"PROGRESS" | "BUDGET">("PROGRESS");
  const rows = project.wbsNodes.slice(0, 6).map((w) => ({
    id: w.id,
    fullName: w.name,
    label: shortWbsLabel(w.name),
    pct: Number(w.actualPct.toFixed(1)),
    plannedPct: Number(w.plannedPct.toFixed(1)),
    variance: Number((w.actualPct - w.plannedPct).toFixed(1)),
    budget: w.budget,
    earned: w.earned,
    budgetPct: w.budget > 0 ? Math.min(100, Math.max(0, (w.earned / w.budget) * 100)) : 0,
    activityCount: w.activityCount,
    criticalCount: w.criticalCount,
  }));

  return (
    <CollapsibleSection
      storageKey="delivery-phases"
      testId="dotted-phase-bars"
      title="Work Done by Area"
      summary={`${rows.length} phases tracked`}
      className="flex h-full flex-col"
      bodyClassName="flex flex-1 flex-col"
      headerRight={
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex h-[28px] items-center gap-0.5 rounded-lg border border-white/[0.08] bg-[#0c0c0e] p-[3px]">
            {(["PROGRESS", "BUDGET"] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
                className={`h-full rounded-[5px] px-2 text-[11px] font-medium transition-all duration-150 cursor-pointer ${
                  mode === m
                    ? "bg-[#1e1e22] text-[#fafafa] shadow-[0_1px_2px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.09)]"
                    : "text-[#8e8e96] hover:text-zinc-200"
                }`}
              >
                {m === "PROGRESS" ? "Progress" : "Budget"}
              </button>
            ))}
          </div>
          {onSelectArea ? (
            <button
              type="button"
              onClick={() => onSelectArea("")}
              className="hidden sm:inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#8e8e96] hover:bg-white/[0.05] hover:text-[#fafafa] transition-colors cursor-pointer"
            >
              <span>WBS</span>
              <span aria-hidden="true">→</span>
            </button>
          ) : (
            <Link
              href="/delivery?tab=wbs"
              className="hidden sm:inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#8e8e96] hover:bg-white/[0.05] hover:text-[#fafafa] transition-colors"
            >
              <span>WBS</span>
              <span aria-hidden="true">→</span>
            </Link>
          )}
        </div>
      }
    >
      <div className="flex flex-1 flex-col justify-center space-y-1.5 p-5">
        {rows.length === 0 ? (
          <div className="flex h-[200px] items-center justify-center text-sm text-[#8e8e96]">
            No work areas imported yet.
          </div>
        ) : (
          rows.map((r) => {
            const fillPct = mode === "PROGRESS" ? r.pct : r.budgetPct;
            const barColor = stageBarColor(fillPct);
            const inner = (
              <>
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="font-medium text-zinc-200 group-hover:text-[#fafafa] truncate">
                    {r.label}
                  </span>
                  <div className="flex items-center gap-3 shrink-0 tabular-nums">
                    {mode === "PROGRESS" ? (
                      <>
                        <span
                          className={`hidden sm:inline font-mono text-[10.5px] ${
                            r.variance < 0 ? "text-[#f0a3ad]" : "text-[#34d399]"
                          }`}
                        >
                          {r.variance >= 0 ? "+" : ""}
                          {r.variance.toFixed(1)}%
                        </span>
                        <span className="w-12 text-right font-mono font-semibold text-[#fafafa]">
                          {fmtPct(r.pct, 1)}
                        </span>
                      </>
                    ) : (
                      <span className="font-mono text-[11px] text-zinc-300">
                        {r.budget > 0
                          ? `${fmtSAR(r.earned, true)} / ${fmtSAR(r.budget, true)}`
                          : "—"}
                      </span>
                    )}
                  </div>
                </div>
                <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                  <div
                    className={`h-full rounded-full transition-[width] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${barColor}`}
                    style={{ width: `${fillPct > 0 ? Math.max(3, Math.min(100, fillPct)) : 0}%` }}
                  />
                  {mode === "PROGRESS" && r.plannedPct > 0 && (
                    <span
                      aria-hidden="true"
                      style={{ left: `${Math.min(99, Math.max(1, r.plannedPct))}%` }}
                      className="pointer-events-none absolute top-0 bottom-0 w-[2px] -translate-x-1/2 rounded-full bg-amber-300/65"
                    />
                  )}
                </div>
              </>
            );

            return onSelectArea ? (
              <button
                key={r.id}
                type="button"
                onClick={() => onSelectArea(r.fullName)}
                className="group -mx-2 block w-[calc(100%+1rem)] space-y-1.5 rounded-xl px-2.5 py-2 text-left transition-colors duration-150 hover:bg-white/[0.03] cursor-pointer"
              >
                {inner}
              </button>
            ) : (
              <Link
                key={r.id}
                href="/delivery?tab=wbs"
                className="group -mx-2 block space-y-1.5 rounded-xl px-2.5 py-2 transition-colors duration-150 hover:bg-white/[0.03]"
              >
                {inner}
              </Link>
            );
          })
        )}
      </div>
    </CollapsibleSection>
  );
}

export function SegmentedBudgetBar({
  project,
  activeBac,
  evScaled,
  hideLink = false,
  headerExtra,
}: {
  project: ProjectDetailDto;
  activeBac: number;
  evScaled: number;
  hideLink?: boolean;
  headerExtra?: React.ReactNode;
}) {
  const [hoveredPart, setHoveredPart] = useState<"spent" | "earned" | "remaining" | null>(null);
  const spent = project.actualCost;
  const remaining = Math.max(0, activeBac - evScaled);
  const spentPct = activeBac > 0 ? Math.min(100, (spent / activeBac) * 100) : 0;
  const earnedNetPct =
    activeBac > 0 ? Math.min(100 - spentPct, Math.max(0, ((evScaled - spent) / activeBac) * 100)) : 0;
  const remPct = Math.max(0, 100 - spentPct - earnedNetPct);

  const liveReadout =
    hoveredPart === "spent"
      ? `Money Spent: ${fmtSAR(spent, true)} (${fmtPct(spentPct, 1)} of basis)`
      : hoveredPart === "earned"
        ? `Work Earned: ${fmtSAR(evScaled, true)} (${fmtPct(project.overallProgressPct, 1)} complete)`
        : hoveredPart === "remaining"
          ? `Remaining: ${fmtSAR(remaining, true)} (${fmtPct(remPct, 1)} unexecuted)`
          : null;

  return (
    <CollapsibleSection
      storageKey="finance-budget-usage"
      testId="segmented-budget-bar"
      title="Budget Usage"
      summary={`${fmtSAR(activeBac, true)} · Remaining ${fmtSAR(remaining, true)}`}
      headerRight={
        headerExtra || !hideLink ? (
          <div className="flex flex-wrap items-center gap-2">
            {headerExtra}
            {!hideLink && (
              <Link
                href="/finance"
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#8e8e96] hover:bg-white/[0.05] hover:text-[#fafafa] transition-colors shrink-0"
              >
                <span>Budget &amp; Cash</span>
                <span aria-hidden="true">→</span>
              </Link>
            )}
          </div>
        ) : undefined
      }
    >
      <div className="space-y-3 p-5" onMouseLeave={() => setHoveredPart(null)}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="font-sans text-[28px] font-semibold tracking-[-0.03em] tabular-nums text-[#fafafa]">
            {fmtSAR(activeBac, true)}
          </div>
          <div className="text-xs tabular-nums">
            {liveReadout ? (
              <span className="font-mono font-medium text-zinc-200">{liveReadout}</span>
            ) : (
              <span className="text-[#8e8e96]">
                Remaining: <span className="font-mono text-zinc-200">{fmtSAR(remaining, true)}</span>
              </span>
            )}
          </div>
        </div>

        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/[0.06] gap-0.5 p-0.5">
          {spentPct > 0 && (
            <div
              onMouseEnter={() => setHoveredPart("spent")}
              style={{ width: `${Math.max(4, spentPct)}%` }}
              className={`h-full cursor-pointer rounded-full bg-[#fbbf24] transition-opacity duration-200 ${
                hoveredPart !== null && hoveredPart !== "spent" ? "opacity-35" : "opacity-100"
              }`}
            />
          )}
          {earnedNetPct > 0 && (
            <div
              onMouseEnter={() => setHoveredPart("earned")}
              style={{ width: `${Math.max(6, earnedNetPct)}%` }}
              className={`h-full cursor-pointer rounded-full bg-[#34d399] transition-opacity duration-200 ${
                hoveredPart !== null && hoveredPart !== "earned" ? "opacity-35" : "opacity-100"
              }`}
            />
          )}
          <div
            onMouseEnter={() => setHoveredPart("remaining")}
            style={{ width: `${Math.max(10, remPct)}%` }}
            className={`h-full cursor-pointer rounded-full bg-white/[0.11] transition-opacity duration-200 ${
              hoveredPart !== null && hoveredPart !== "remaining" ? "opacity-35" : "opacity-100"
            }`}
          />
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-[#8e8e96] tabular-nums">
          {[
            { key: "spent" as const, label: `Spent (${fmtPct(spentPct, 1)})`, dot: "bg-[#fbbf24]" },
            { key: "earned" as const, label: `Earned (${fmtPct(project.overallProgressPct, 1)})`, dot: "bg-[#34d399]" },
            { key: "remaining" as const, label: `Remaining (${fmtPct(remPct, 1)})`, dot: "bg-white/[0.2]" },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onMouseEnter={() => setHoveredPart(item.key)}
              onFocus={() => setHoveredPart(item.key)}
              onBlur={() => setHoveredPart(null)}
              className={`flex items-center gap-1.5 rounded-md px-1.5 py-0.5 transition-all cursor-pointer ${
                hoveredPart === item.key
                  ? "bg-white/[0.06] text-[#fafafa]"
                  : hoveredPart !== null
                    ? "opacity-45"
                    : "hover:text-zinc-200"
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${item.dot}`} />
              {item.label}
            </button>
          ))}
        </div>
      </div>
    </CollapsibleSection>
  );
}
