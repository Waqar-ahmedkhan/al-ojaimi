"use client";
import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRole } from "@/context/RoleContext";
import { CollapsibleSection } from "@/components/ui/CollapsibleSection";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { KpiTile } from "@/components/ui/KpiTile";
import { ResourceCostHistogram } from "@/components/charts/ProjectDetailCharts";
import { SegmentedBudgetBar } from "@/components/charts/IngotVisuals";
import { computeEvm, fmtIndex, fmtPct, fmtSAR } from "@/lib/evm";
import { fetchProjectDetail, getCachedProject } from "@/lib/projectCache";
import type { ProjectDetailDto } from "@/types/pms";

export default function FinancePage() {
  const { activeProjectId, refreshKey } = useRole();
  const targetId = activeProjectId || "4400022064";
  const projectKey = `${targetId}:${refreshKey}`;
  const [projectState, setProjectState] = useState<{
    key: string;
    data: ProjectDetailDto | null;
  }>(() => ({
    key: projectKey,
    data: getCachedProject(targetId, refreshKey),
  }));
  const [evmBasis, setEvmBasis] = useState<"BUDGET_BAC" | "CONTRACT_VALUE">("BUDGET_BAC");

  const project =
    projectState.key === projectKey
      ? projectState.data
      : getCachedProject(targetId, refreshKey);
  const loading = !project;

  useEffect(() => {
    let cancelled = false;
    fetchProjectDetail(targetId, refreshKey, true)
      .then((json) => {
        if (!cancelled && json) {
          setProjectState({ key: `${targetId}:${refreshKey}`, data: json });
        }
      })
      .catch(() => {
        // Keep cached data on transient error
      });
    return () => {
      cancelled = true;
    };
  }, [targetId, refreshKey]);

  const evm = useMemo(() => {
    if (!project) return null;
    const scale = evmBasis === "CONTRACT_VALUE" && project.budgetBac > 0 ? project.projectValue / project.budgetBac : 1;
    const bac = evmBasis === "CONTRACT_VALUE" ? project.projectValue : project.budgetBac;
    const ev = project.earnedValue * scale;
    const pv = project.plannedValue * scale;
    return {
      scale,
      bac,
      ev,
      pv,
      ...computeEvm(bac, ev, pv, project.actualCost),
    };
  }, [project, evmBasis]);

  if (loading || !project || !evm) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-[172px] rounded-2xl" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[118px] rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-[360px] rounded-2xl" />
      </div>
    );
  }

  const baselineLabel = project.baselines?.find((b) => b.isPrimary)?.label || project.baselines?.[0]?.label || "Primary (B1)";
  const scrollToId = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  return (
    <div className="space-y-4">
      <div style={{ "--stagger": 0 } as React.CSSProperties} className="stagger-item">
      <SegmentedBudgetBar
        project={project}
        activeBac={evm.bac}
        evScaled={evm.ev}
        hideLink
        headerExtra={
          <div className="inline-flex items-center gap-0.5 rounded-lg border border-white/[0.08] bg-[#0c0c0e] p-0.5">
            <button
              type="button"
              aria-pressed={evmBasis === "BUDGET_BAC"}
              onClick={() => setEvmBasis("BUDGET_BAC")}
              className={`h-6 rounded-[6px] px-2.5 text-[11px] font-medium transition-all duration-150 cursor-pointer tabular-nums ${
                evmBasis === "BUDGET_BAC"
                  ? "bg-[#1e1e22] text-[#fafafa] shadow-[0_1px_2px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.09)]"
                  : "text-[#8e8e96] hover:text-zinc-200"
              }`}
            >
              Budget ({fmtSAR(project.budgetBac, true)})
            </button>
            <button
              type="button"
              aria-pressed={evmBasis === "CONTRACT_VALUE"}
              onClick={() => setEvmBasis("CONTRACT_VALUE")}
              className={`h-6 rounded-[6px] px-2.5 text-[11px] font-medium transition-all duration-150 cursor-pointer tabular-nums ${
                evmBasis === "CONTRACT_VALUE"
                  ? "bg-[#1e1e22] text-[#fafafa] shadow-[0_1px_2px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.09)]"
                  : "text-[#8e8e96] hover:text-zinc-200"
              }`}
            >
              Contract ({fmtSAR(project.projectValue, true)})
            </button>
          </div>
        }
      />
      </div>

      <div
        style={{ "--stagger": 1 } as React.CSSProperties}
        className="stagger-item grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <button
          type="button"
          onClick={() =>
            setEvmBasis((b) => (b === "BUDGET_BAC" ? "CONTRACT_VALUE" : "BUDGET_BAC"))
          }
          className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
        >
          <KpiTile
            interactive
            active={evmBasis === "CONTRACT_VALUE"}
            label="Contract Value"
            value={fmtSAR(project.projectValue, true)}
            subValue={`Internal BAC ${fmtSAR(project.budgetBac, true)}`}
            tone="primary"
            className="h-full"
          />
        </button>
        <button
          type="button"
          onClick={() => scrollToId("finance-handover")}
          className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
        >
          <KpiTile
            interactive
            label="Invoiced Amount"
            value={fmtSAR(project.invoicedAmount, true)}
            badge={{
              text: project.invoicedAmount === 0 ? "Unbilled" : "Billed",
              tone: project.invoicedAmount === 0 ? "warning" : "success",
            }}
            subValue={`${fmtPct(project.invoicedPct, 1)} · Last ${project.lastInvoiceDate || "—"}`}
            tone={project.invoicedAmount === 0 ? "warning" : "success"}
            className="h-full"
          />
        </button>
        <button
          type="button"
          onClick={() => scrollToId("finance-histogram")}
          className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
        >
          <KpiTile
            interactive
            label="Required Payments"
            value={fmtSAR(project.requiredPayments, true)}
            subValue="R008 demand"
            tone="success"
            className="h-full"
          />
        </button>
        <button
          type="button"
          onClick={() => scrollToId("finance-reconciliation")}
          className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
        >
          <KpiTile
            interactive
            label="Est. to Complete (ETC)"
            value={fmtSAR(evm.etc, true)}
            badge={
              evm.accrualLagDetected
                ? { text: "Accrual Lag", tone: "warning" }
                : undefined
            }
            subValue={`Forecast EAC ${fmtSAR(evm.eac, true)}`}
            tone={evm.accrualLagDetected ? "warning" : "default"}
            className="h-full"
          />
        </button>
      </div>

      <div id="finance-histogram" style={{ "--stagger": 2 } as React.CSSProperties} className="stagger-item scroll-mt-20">
        <ResourceCostHistogram project={project} baselineLabel={baselineLabel} scaleMultiplier={evm.scale} />
      </div>

      <div style={{ "--stagger": 3 } as React.CSSProperties} className="stagger-item grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div id="finance-reconciliation" className="xl:col-span-7 flex flex-col scroll-mt-20">
          <CollapsibleSection
            storageKey="finance-reconciliation"
            title="Finance ERP vs. Primavera P6 Reconciliation"
            summary={`PV ${fmtSAR(evm.pv, true)} · EV ${fmtSAR(evm.ev, true)} · AC ${fmtSAR(project.actualCost, true)}`}
            className="flex h-full flex-col"
            bodyClassName="flex flex-1 flex-col"
          >
            <div className="flex-1 overflow-x-auto">
              <Table className="h-full">
                <TableHeader>
                  <TableRow>
                    <TableHead>Metric</TableHead>
                    <TableHead>Source</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Notes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell className="font-medium">Planned Value (PV)</TableCell>
                    <TableCell className="text-xs text-muted-foreground">Baseline {baselineLabel}</TableCell>
                    <TableCell className="text-right font-mono font-semibold tabular-nums whitespace-nowrap">{fmtSAR(evm.pv, true)}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{fmtPct(project.plannedProgressPct, 1)} planned</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-medium">Work Earned (EV)</TableCell>
                    <TableCell className="text-xs text-muted-foreground">Primavera P6 Schedule-C</TableCell>
                    <TableCell className="text-right font-mono font-semibold tabular-nums whitespace-nowrap">{fmtSAR(evm.ev, true)}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{fmtPct(project.overallProgressPct, 1)} complete</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-medium">Finance Actual Cost (AC)</TableCell>
                    <TableCell className="text-xs text-muted-foreground">ERP Booked Cost</TableCell>
                    <TableCell className="text-right font-mono font-semibold tabular-nums whitespace-nowrap">{fmtSAR(project.actualCost, true)}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">CPI {fmtIndex(evm.cpi)}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-medium">P6 Resource Actuals</TableCell>
                    <TableCell className="text-xs text-muted-foreground">Primavera P6 PMXML</TableCell>
                    <TableCell className="text-right font-mono font-semibold tabular-nums whitespace-nowrap">{fmtSAR(project.p6ActualCost, true)}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">Schedule resource spread</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </CollapsibleSection>
        </div>

        <div id="finance-handover" className="xl:col-span-5 flex flex-col scroll-mt-20">
          <CollapsibleSection
            storageKey="finance-handover"
            title="Contractual Handover Dates"
            summary={`TCC ${project.tccDate || "—"} · ${project.remainDurationDays}d left`}
            className="flex h-full flex-col"
            bodyClassName="flex flex-1 flex-col"
            badge={
              <span className="font-mono text-xs font-normal text-[#8e8e96] tabular-nums">
                {project.remainDurationDays}d left
              </span>
            }
          >
            <div className="grid flex-1 divide-y divide-white/[0.06] text-xs">
              <Link
                href="/schedule?tab=milestones"
                className="flex items-center justify-between px-5 py-3 transition-colors hover:bg-white/[0.025]"
              >
                <span className="text-[#8e8e96]">Technical Completion (TCC)</span>
                <span className="font-mono font-semibold text-[#fafafa] tabular-nums">{project.tccDate || "—"}</span>
              </Link>
              <Link
                href="/schedule?tab=milestones"
                className="flex items-center justify-between px-5 py-3 transition-colors hover:bg-white/[0.025]"
              >
                <span className="text-[#8e8e96]">Preliminary Acceptance (PAC)</span>
                <span className="font-mono font-semibold text-[#fafafa] tabular-nums">{project.pacDate || "—"}</span>
              </Link>
              <Link
                href="/schedule?tab=milestones"
                className="flex items-center justify-between px-5 py-3 transition-colors hover:bg-white/[0.025]"
              >
                <span className="text-[#8e8e96]">Final Acceptance (FAC)</span>
                <span className="font-mono font-semibold text-[#fafafa] tabular-nums">{project.facDate || "—"}</span>
              </Link>
              <Link
                href="/schedule?tab=delays"
                className="flex items-center justify-between px-5 py-3 transition-colors hover:bg-white/[0.025]"
              >
                <span className="text-[#8e8e96]">Schedule Variance (EV − PV)</span>
                <span className={`font-mono font-semibold tabular-nums ${(evm.sv ?? 0) < 0 ? "text-[#f0a3ad]" : "text-[#34d399]"}`}>
                  {fmtSAR(evm.sv, true)}
                </span>
              </Link>
              <div className="flex items-center justify-between px-5 py-3">
                <span className="text-[#8e8e96]">Unbilled Earned (EV − Invoiced)</span>
                <span className={`font-mono font-semibold tabular-nums ${evm.ev - project.invoicedAmount > 0 ? "text-amber-300/90" : "text-[#34d399]"}`}>
                  {fmtSAR(Math.max(0, evm.ev - project.invoicedAmount), true)}
                </span>
              </div>
            </div>
          </CollapsibleSection>
        </div>
      </div>
    </div>
  );
}
