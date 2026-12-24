"use client";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArchiveRestore,
  ArrowRight,
  ArrowUpRight,
  Building2,
  Calendar,
  CreditCard,
  DollarSign,
  FileText,
  LayoutGrid,
  Search,
  Table as TableIcon,
  Trash2,
  TrendingUp,
  Upload,
  UserCheck,
} from "lucide-react";
import { useRole } from "@/context/RoleContext";
import { KpiTile } from "@/components/ui/KpiTile";
import { ArchivedBadge, ProgramBadge, RagBadge } from "@/components/ui/Badges";
import { ArchiveConfirmDialog } from "@/components/ui/ArchiveConfirmDialog";
import { PortfolioCharts } from "@/components/charts/PortfolioCharts";
import { SCurveChart } from "@/components/charts/ProjectDetailCharts";
import {
  DeliveryPipelineFlow,
  RadialCompletionGauge,
} from "@/components/charts/IngotVisuals";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtIndex, fmtPct, fmtSAR } from "@/lib/evm";
import type { ProgramDto, ProjectDetailDto, ProjectDto } from "@/types/pms";

interface DashboardPayload {
  programs: ProgramDto[];
  projects: ProjectDto[];
  primaryProject: ProjectDetailDto | null;
  delayAlerts: ProjectDto[];
  kpis: {
    projectCount: number;
    totalValue: number;
    totalBudget: number;
    totalEarned: number;
    totalPlanned: number;
    totalActualCost: number;
    totalInvoiced: number;
    invoicedPct: number;
    totalRequiredPayments: number;
    weightedProgress: number;
    avgProgress: number;
    portfolioSpi: number;
    portfolioCpi: number;
  };
}

export default function ExecutiveDashboardPage() {
  const router = useRouter();
  const { profile, actorHeaders, canArchive, canImportData, activeProjectId, refreshKey } = useRole();
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [programFilter, setProgramFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [pmFilter, setPmFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState("cn");
  const [viewMode, setViewMode] = useState<"CARDS" | "TABLE">("CARDS");
  const [showArchived, setShowArchived] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<ProjectDto | null>(null);
  const [selectedBaseline, setSelectedBaseline] = useState<string>("");
  const [evmBasis, setEvmBasis] = useState<"BUDGET_BAC" | "CONTRACT_VALUE">("BUDGET_BAC");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/dashboard?projectId=${encodeURIComponent(activeProjectId)}&includeArchived=${showArchived}`
      );
      if (res.ok) {
        const json: DashboardPayload = await res.json();
        setData(json);
        if (json.primaryProject?.baselines?.length) {
          setSelectedBaseline((prev) =>
            prev && json.primaryProject?.baselines.some((b) => b.label === prev)
              ? prev
              : json.primaryProject?.baselines.find((b) => b.isPrimary)?.label ||
                json.primaryProject?.baselines[0]?.label ||
                ""
          );
        } else {
          setSelectedBaseline("Awaiting P6");
        }
      }
    } finally {
      setLoading(false);
    }
  }, [activeProjectId, showArchived]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshKey]);

  const roleScopedProjects = useMemo(() => {
    const list = data?.projects || [];
    if (profile.assignedProjectIds.length === 0) return list;
    return list.filter((p) => profile.assignedProjectIds.includes(p.id));
  }, [data, profile.assignedProjectIds]);

  const pmNames = useMemo(() => {
    return Array.from(new Set(roleScopedProjects.map((p) => p.pmName))).sort();
  }, [roleScopedProjects]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = roleScopedProjects.filter((p) => {
      if (!showArchived && p.archivedAt) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.contractNo.toLowerCase().includes(q)) return false;
      if (programFilter !== "ALL" && p.program?.code !== programFilter) return false;
      if (statusFilter !== "ALL" && p.statusRag !== statusFilter) return false;
      if (pmFilter !== "ALL" && p.pmName !== pmFilter) return false;
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "spi") return a.spi - b.spi;
      if (sortBy === "progress") return b.overallProgressPct - a.overallProgressPct;
      if (sortBy === "float") return a.floatTotal - b.floatTotal;
      if (sortBy === "budget") return b.budgetBac - a.budgetBac;
      return a.contractNo.localeCompare(b.contractNo);
    });
  }, [roleScopedProjects, search, programFilter, statusFilter, pmFilter, sortBy, showArchived]);

  const handleArchive = async () => {
    if (!archiveTarget) return;
    await fetch(`/api/projects/${archiveTarget.id}`, {
      method: "DELETE",
      headers: actorHeaders(),
    });
    await loadData();
  };

  const handleRestore = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    await fetch(`/api/projects/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...actorHeaders() },
      body: JSON.stringify({ restore: true }),
    });
    await loadData();
  };

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="h-[126px] p-5 flex flex-col justify-between">
              <Skeleton className="h-3 w-24 rounded-md" />
              <Skeleton className="h-7 w-32 rounded-md" />
              <div className="flex items-end justify-between gap-3">
                <Skeleton className="h-3 w-28 rounded-md" />
                <Skeleton className="h-[28px] w-[78px] rounded-md" />
              </div>
            </Card>
          ))}
        </div>
        <Card className="h-[184px] overflow-hidden">
          <div className="flex h-[48px] items-center justify-between border-b border-white/[0.06] px-5">
            <Skeleton className="h-3.5 w-44 rounded-md" />
            <Skeleton className="h-3 w-14 rounded-md" />
          </div>
          <div className="grid h-[136px] grid-cols-1 divide-y divide-white/[0.06] md:grid-cols-4 md:divide-y-0 md:divide-x">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex flex-col justify-between p-5">
                <Skeleton className="h-3 w-28 rounded-md" />
                <Skeleton className="h-6 w-16 rounded-md" />
                <Skeleton className="h-1.5 w-full rounded-full" />
                <Skeleton className="h-3 w-24 rounded-md" />
              </div>
            ))}
          </div>
        </Card>
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <Skeleton className="xl:col-span-8 h-[380px] rounded-2xl" />
          <Skeleton className="xl:col-span-4 h-[380px] rounded-2xl" />
        </div>
      </div>
    );
  }

  const kpis = data?.kpis;
  const activeAlerts = (data?.delayAlerts || []).filter((p) =>
    profile.assignedProjectIds.length ? profile.assignedProjectIds.includes(p.id) : true
  );
  const activeRoleProjects = roleScopedProjects.filter((p) => !p.archivedAt);
  const primaryProject =
    data?.primaryProject &&
    (activeRoleProjects.length === 0 || activeRoleProjects.some((p) => p.id === data.primaryProject?.id))
      ? data.primaryProject
      : null;

  const scaleMultiplier =
    primaryProject && evmBasis === "CONTRACT_VALUE" && primaryProject.budgetBac > 0
      ? primaryProject.projectValue / primaryProject.budgetBac
      : 1;
  const activeBac = primaryProject
    ? evmBasis === "CONTRACT_VALUE"
      ? primaryProject.projectValue
      : primaryProject.budgetBac
    : kpis?.totalBudget ?? 0;
  const evScaled = primaryProject ? primaryProject.earnedValue * scaleMultiplier : kpis?.totalEarned ?? 0;
  const pvScaled = primaryProject ? primaryProject.plannedValue * scaleMultiplier : kpis?.totalPlanned ?? 0;

  const njExposure = roleScopedProjects.filter((p) => !p.archivedAt && p.floatNotJustified < 0);
  const missingP6 = roleScopedProjects.filter((p) => !p.archivedAt && !p.hasP6Schedule);
  const accrualGaps = roleScopedProjects.filter((p) => !p.archivedAt && (p.cpi > 2.0 || p.invoicedAmount === 0));

  return (
    <div className="space-y-6">
      {/* Single-Project Visual Hero + 4 Sparkline KPIs + Delivery Pipeline + 1 Clean Analytics Row */}
      {primaryProject ? (
        <div className="space-y-4">
          {/* Row 1: 4 Clickable Icon-Free Sparkline KPI Cards */}
          {(() => {
            const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
            const shortPeriod = (raw: string) => {
              const m = /^(\d{4})-(\d{2})/.exec(raw);
              return m ? `${MONTHS_SHORT[Number(m[2]) - 1] ?? m[2]} ${m[1].slice(2)}` : raw;
            };
            const pts = primaryProject.sCurvePoints.filter((s) => s.baselineLabel === selectedBaseline);
            const pastPts = pts.filter((p) => p.ev !== null);
            const step = Math.max(1, Math.floor(pts.length / 10));
            const pvSample = pts.filter((_, i) => i % step === 0 || i === pts.length - 1);
            const pvSpark = pvSample.map((p) => p.pv * scaleMultiplier);
            const pvLabels = pvSample.map((p) => shortPeriod(p.period));
            const pastSample = pastPts.slice(-8);
            const evSpark = pastSample.map((p) => (p.ev ?? 0) * scaleMultiplier);
            const pastLabels = pastSample.map((p) => shortPeriod(p.period));
            const acSpark = pastSample.map((p) => p.ac ?? 0);
            const gapSpark = pastSample.map((p) => Math.max(0, p.pv - (p.ev ?? 0)));
            const sarFmt = (v: number) => fmtSAR(v, true);
            return (
              <div
                data-tour="overview-kpis"
                style={{ "--stagger": 0 } as React.CSSProperties}
                className="stagger-item grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
              >
                <Link href="/finance" className="block rounded-2xl focus:outline-none focus:ring-2 focus:ring-ring">
                  <KpiTile
                    interactive
                    label="Project Budget"
                    value={fmtSAR(activeBac, true)}
                    subValue={
                      evmBasis === "BUDGET_BAC"
                        ? `Contract ${fmtSAR(primaryProject.projectValue, true)}`
                        : `Budget ${fmtSAR(primaryProject.budgetBac, true)}`
                    }
                    sparkline={pvSpark}
                    sparklineLabels={pvLabels}
                    sparklineFormatter={sarFmt}
                    tone="primary"
                    className="h-full"
                  />
                </Link>
                <Link href="/delivery" className="block rounded-2xl focus:outline-none focus:ring-2 focus:ring-ring">
                  <KpiTile
                    interactive
                    label="Work Completed"
                    value={fmtSAR(evScaled, true)}
                    subValue={`Target ${fmtSAR(pvScaled, true)}`}
                    sparkline={evSpark}
                    sparklineLabels={pastLabels}
                    sparklineFormatter={sarFmt}
                    tone="success"
                    className="h-full"
                  />
                </Link>
                <Link href="/schedule?tab=delays" className="block rounded-2xl focus:outline-none focus:ring-2 focus:ring-ring">
                  <KpiTile
                    interactive
                    label="Schedule Delay"
                    value={primaryProject.floatTotal < 0 ? `${Math.abs(primaryProject.floatTotal)} Days` : "On Schedule"}
                    subValue={
                      primaryProject.floatTotal < 0
                        ? `${Math.abs(primaryProject.floatJustified)}d EOT · ${Math.abs(primaryProject.floatNotJustified)}d net`
                        : `${primaryProject.remainDurationDays}d left`
                    }
                    sparkline={gapSpark}
                    sparklineLabels={pastLabels}
                    sparklineFormatter={(v) => `-${fmtSAR(v, true)}`}
                    tone={primaryProject.floatTotal < 0 ? "danger" : "success"}
                    className="h-full"
                  />
                </Link>
                <Link href="/finance" className="block rounded-2xl focus:outline-none focus:ring-2 focus:ring-ring">
                  <KpiTile
                    interactive
                    label="Money Spent"
                    value={fmtSAR(primaryProject.actualCost, true)}
                    subValue={`Pay req. ${fmtSAR(primaryProject.requiredPayments, true)}`}
                    sparkline={acSpark}
                    sparklineLabels={pastLabels}
                    sparklineFormatter={sarFmt}
                    tone="warning"
                    className="h-full"
                  />
                </Link>
              </div>
            );
          })()}

          {/* Row 2: 4-Stage Visual Pipeline & Staff Ownership */}
          <div style={{ "--stagger": 1 } as React.CSSProperties} className="stagger-item">
            <DeliveryPipelineFlow project={primaryProject} />
          </div>

          {/* Row 3: 1 Clean Analytics Row (Progress Over Time + 40-tick Radial Gauge) */}
          <div
            data-testid="single-project-charts-grid"
            style={{ "--stagger": 2 } as React.CSSProperties}
            className="stagger-item grid grid-cols-1 gap-4 xl:grid-cols-12"
          >
            <div className="xl:col-span-8">
              <SCurveChart
                project={primaryProject}
                baselineLabel={selectedBaseline}
                scaleMultiplier={scaleMultiplier}
                basisNote={evmBasis === "CONTRACT_VALUE" ? "Contract Value Basis" : "Budget Basis"}
                headerControls={
                  <>
                    {primaryProject.baselines.length > 0 && (
                      <Select value={selectedBaseline} onValueChange={setSelectedBaseline}>
                        <SelectTrigger className="h-[30px] w-[148px] rounded-lg border-white/[0.08] bg-[#0c0c0e] px-2.5 text-[11px]" aria-label="Dashboard Baseline">
                          <SelectValue placeholder="Baseline" />
                        </SelectTrigger>
                        <SelectContent>
                          {primaryProject.baselines.map((b) => (
                            <SelectItem key={b.id} value={b.label}>
                              {b.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                    <div className="flex h-[30px] items-center gap-0.5 rounded-lg border border-white/[0.08] bg-[#0c0c0e] p-[3px] shrink-0">
                      <button
                        type="button"
                        aria-pressed={evmBasis === "BUDGET_BAC"}
                        onClick={() => setEvmBasis("BUDGET_BAC")}
                        className={`h-full rounded-[5px] px-2 text-[11px] font-medium transition-all duration-150 cursor-pointer ${
                          evmBasis === "BUDGET_BAC"
                            ? "bg-[#1e1e22] text-[#fafafa] shadow-[0_1px_2px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.09)]"
                            : "text-[#8e8e96] hover:text-zinc-200"
                        }`}
                      >
                        Budget
                      </button>
                      <button
                        type="button"
                        aria-pressed={evmBasis === "CONTRACT_VALUE"}
                        onClick={() => setEvmBasis("CONTRACT_VALUE")}
                        className={`h-full rounded-[5px] px-2 text-[11px] font-medium transition-all duration-150 cursor-pointer ${
                          evmBasis === "CONTRACT_VALUE"
                            ? "bg-[#1e1e22] text-[#fafafa] shadow-[0_1px_2px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.09)]"
                            : "text-[#8e8e96] hover:text-zinc-200"
                        }`}
                      >
                        Contract
                      </button>
                    </div>
                  </>
                }
              />
            </div>
            <div className="xl:col-span-4 flex flex-col">
              <RadialCompletionGauge project={primaryProject} scaleMultiplier={scaleMultiplier} />
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                DMM-Branch Portfolio Overview
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Consolidated Primavera P6 schedule control &amp; commercial status across {kpis?.projectCount ?? 0} active contracts
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button variant="outline" size="sm" asChild>
                <Link href="/reports">Executive Reports</Link>
              </Button>
              <Button size="sm" asChild>
                <Link href="/updates?tab=upload">Upload P6 / Excel</Link>
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiTile
              label="Total Contract Value"
              value={fmtSAR(kpis?.totalValue, true)}
              subValue={`Budget (BAC): ${fmtSAR(kpis?.totalBudget, true)}`}
              icon={Building2}
              tone="primary"
            />
            <KpiTile
              label="Actual Cost & Invoiced"
              value={fmtSAR(kpis?.totalActualCost, true)}
              subValue={`Invoiced: ${fmtSAR(kpis?.totalInvoiced, true)} (${fmtPct(kpis?.invoicedPct, 1)})`}
              icon={DollarSign}
              tone="success"
            />
            <KpiTile
              label="Weighted Progress & SPI"
              value={`${fmtPct(kpis?.weightedProgress, 2)} • SPI ${fmtIndex(kpis?.portfolioSpi)}`}
              subValue={`Earned: ${fmtSAR(kpis?.totalEarned, true)} | CPI ${fmtIndex(kpis?.portfolioCpi)}`}
              icon={TrendingUp}
              tone={(kpis?.portfolioSpi ?? 1) < 1 ? "danger" : "success"}
            />
            <KpiTile
              label="Required Payments & Alerts"
              value={fmtSAR(kpis?.totalRequiredPayments, true)}
              subValue={`${activeAlerts.length} active delay alerts`}
              icon={CreditCard}
              tone="warning"
            />
          </div>

          {activeAlerts.length > 0 && (
            <div className="flex flex-col gap-2 rounded-xl border border-red-200 bg-red-50/70 px-4 py-3 dark:border-red-900/70 dark:bg-red-950/40 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" strokeWidth={1.75} />
                <div className="text-sm text-red-950 dark:text-red-100">
                  <span className="font-semibold">{activeAlerts.length} Active Delay Alerts:</span>{" "}
                  <span className="text-red-800 dark:text-red-200">
                    {activeAlerts.map((a) => `${a.name} (SPI ${fmtIndex(a.spi)}, ${a.floatTotal}d)`).join(" • ")}
                  </span>
                </div>
              </div>
              <Button variant="outline" size="sm" className="border-red-200 bg-white text-red-700 hover:bg-red-50 dark:border-red-800 dark:bg-red-950 dark:text-red-200 dark:hover:bg-red-900/60 shrink-0" asChild>
                <Link href="/risks">Inspect Delay Register</Link>
              </Button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Unjustified Float &amp; LD Exposure</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {njExposure.length === 0 ? (
                  <p className="text-muted-foreground">Zero contractor-owned negative float exposure.</p>
                ) : (
                  njExposure.map((p) => (
                    <Link key={p.id} href={`/projects/${p.id}`} className="flex items-center justify-between rounded-md px-2 py-1.5 hover:bg-muted/60">
                      <span className="font-medium truncate">{p.name}</span>
                      <span className="font-mono font-semibold text-red-600 tabular-nums">{p.floatNotJustified}d NJ</span>
                    </Link>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Missing Primavera P6 Schedules</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {missingP6.length === 0 ? (
                  <p className="text-emerald-700 dark:text-emerald-400">All active contracts have live P6 schedules.</p>
                ) : (
                  missingP6.map((p) => (
                    <Link key={p.id} href={`/projects/${p.id}`} className="flex items-center justify-between rounded-md px-2 py-1.5 hover:bg-muted/60">
                      <span className="font-medium truncate">{p.name} (CN {p.contractNo})</span>
                      <span className="text-primary font-medium">Drop P6 File</span>
                    </Link>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Finance Accrual &amp; Billing Gaps</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {accrualGaps.length === 0 ? (
                  <p className="text-muted-foreground">All projects have aligned invoicing &amp; cost booking.</p>
                ) : (
                  accrualGaps.slice(0, 4).map((p) => (
                    <Link key={p.id} href={`/projects/${p.id}`} className="flex items-center justify-between rounded-md px-2 py-1.5 hover:bg-muted/60">
                      <span className="font-medium truncate">{p.name}</span>
                      <span className="font-mono text-amber-700 dark:text-amber-400 tabular-nums">
                        {p.invoicedAmount === 0 ? "SAR 0 Invoiced" : `CPI ${fmtIndex(p.cpi)} (Accrual lag)`}
                      </span>
                    </Link>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}

      {/* Multi-Project Filter & Directory Section (only shown when > 1 project exists or Show Archived is enabled) */}
      {(!primaryProject || showArchived) && (
        <>

      {/* Filter & View Controls */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-1 flex-wrap items-center gap-2.5">
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search project or CN..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-8"
                />
              </div>

              {roleScopedProjects.length > 1 && (
                <>
                  <Select value={programFilter} onValueChange={setProgramFilter}>
                    <SelectTrigger className="w-full sm:w-[140px]" aria-label="Filter Program">
                      <SelectValue placeholder="Program" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All Programs</SelectItem>
                      <SelectItem value="S/S">S/S Substation</SelectItem>
                      <SelectItem value="UG">UG Cable</SelectItem>
                      <SelectItem value="OHTL">OHTL Line</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="w-full sm:w-[140px]" aria-label="Filter Status">
                      <SelectValue placeholder="Status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All Statuses</SelectItem>
                      <SelectItem value="GREEN">On Track</SelectItem>
                      <SelectItem value="AMBER">At Risk</SelectItem>
                      <SelectItem value="RED">Delayed</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select value={pmFilter} onValueChange={setPmFilter}>
                    <SelectTrigger className="w-full sm:w-[175px]" aria-label="Filter PM">
                      <SelectValue placeholder="Project Manager" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All Managers</SelectItem>
                      {pmNames.map((pm) => (
                        <SelectItem key={pm} value={pm}>
                          {pm}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select value={sortBy} onValueChange={setSortBy}>
                    <SelectTrigger className="w-full sm:w-[150px]" aria-label="Sort Projects">
                      <SelectValue placeholder="Sort by" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="cn">Contract No.</SelectItem>
                      <SelectItem value="spi">Lowest SPI</SelectItem>
                      <SelectItem value="float">Worst Float</SelectItem>
                      <SelectItem value="progress">Highest Progress</SelectItem>
                      <SelectItem value="budget">Highest Budget</SelectItem>
                    </SelectContent>
                  </Select>
                </>
              )}
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <Switch id="show-archived-home" checked={showArchived} onCheckedChange={setShowArchived} />
                <Label htmlFor="show-archived-home" className="cursor-pointer text-xs text-muted-foreground">
                  Show Archived
                </Label>
              </div>
              <div className="flex items-center gap-1 rounded-lg border border-border bg-muted/40 p-0.5">
                <Button
                  size="sm"
                  variant={viewMode === "CARDS" ? "default" : "ghost"}
                  className="h-7 px-2.5 text-xs"
                  onClick={() => setViewMode("CARDS")}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  Cards
                </Button>
                <Button
                  size="sm"
                  variant={viewMode === "TABLE" ? "default" : "ghost"}
                  className="h-7 px-2.5 text-xs"
                  onClick={() => setViewMode("TABLE")}
                >
                  <TableIcon className="h-3.5 w-3.5" />
                  Table
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Project Cards OR DMM Status Table */}
      {filtered.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <p className="text-sm font-medium text-foreground">No matching projects found</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Adjust your search filters or enable Show Archived to view archived records.
            </p>
          </CardContent>
        </Card>
      ) : viewMode === "CARDS" ? (
        <div
          data-testid="project-cards-grid"
          className={
            filtered.length === 1
              ? "grid grid-cols-1 gap-4 lg:grid-cols-2"
              : "grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
          }
        >
          {filtered.map((p) => {
            const isArchived = Boolean(p.archivedAt);
            return (
              <Card
                key={p.id}
                onClick={() => router.push(`/projects/${p.id}`)}
                className={`cursor-pointer transition-colors hover:border-slate-300 dark:hover:border-slate-700 ${
                  isArchived ? "opacity-70 bg-slate-50 dark:bg-slate-900/50" : ""
                }`}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <ProgramBadge code={p.program?.code || "S/S"} />
                        <span className="font-mono text-xs text-muted-foreground tabular-nums">
                          CN {p.contractNo}
                        </span>
                        {isArchived && <ArchivedBadge />}
                      </div>
                      <CardTitle className="mt-2 flex items-center gap-1.5 text-base font-semibold">
                        <span className="truncate">{p.name}</span>
                        <ArrowUpRight className="h-4 w-4 text-muted-foreground shrink-0" />
                      </CardTitle>
                    </div>
                    <RagBadge status={p.statusRag} />
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="flex items-center gap-1.5 truncate">
                      <UserCheck className="h-3.5 w-3.5 shrink-0" />
                      {p.pmName}
                    </span>
                    <span className="font-mono tabular-nums">
                      {p.hasP6Schedule ? `${p.p6SourceFormat} • ${p.dataDate}` : "Excel Snapshot"}
                    </span>
                  </div>

                  {/* Progress Comparison */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">Physical vs. Planned %</span>
                      <span className="font-mono font-medium tabular-nums">
                        {fmtPct(p.overallProgressPct, 1)} / {fmtPct(p.plannedProgressPct, 1)}
                      </span>
                    </div>
                    <Progress
                      value={p.overallProgressPct}
                      indicatorClassName={
                        p.statusRag === "RED"
                          ? "bg-red-600"
                          : p.statusRag === "AMBER"
                            ? "bg-amber-500"
                            : "bg-emerald-600"
                      }
                    />
                  </div>

                  {/* Key Metrics Grid (clean flat list, no nested cards) */}
                  <div className="grid grid-cols-3 gap-2 border-t border-border pt-3 text-xs">
                    <div>
                      <div className="text-muted-foreground">SPI / CPI</div>
                      <div className="mt-0.5 font-mono font-semibold tabular-nums">
                        <span className={p.spi < 1 ? "text-red-600 dark:text-red-400" : "text-emerald-700 dark:text-emerald-400"}>{fmtIndex(p.spi)}</span>
                        {" / "}
                        <span>{fmtIndex(p.cpi)}</span>
                      </div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Budget (BAC)</div>
                      <div className="mt-0.5 font-mono font-semibold tabular-nums">{fmtSAR(p.budgetBac, true)}</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Total Float</div>
                      <div
                        className={`mt-0.5 font-mono font-semibold tabular-nums ${
                          p.floatTotal < 0 ? "text-red-600 dark:text-red-400" : "text-emerald-700 dark:text-emerald-400"
                        }`}
                      >
                        {p.floatTotal}d
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1 font-mono tabular-nums">
                      <Calendar className="h-3.5 w-3.5" />
                      {p.planStart || "—"} → {p.forecastFinish || p.baselineFinish || "—"}
                    </span>

                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      {isArchived ? (
                        <Button variant="outline" size="sm" className="h-7 px-2 text-xs" onClick={(e) => handleRestore(e, p.id)}>
                          <ArchiveRestore className="h-3.5 w-3.5" />
                          Restore
                        </Button>
                      ) : (
                        canArchive && (
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`Delete ${p.name}`}
                            className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                            onClick={() => setArchiveTarget(p)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
          {filtered.length === 1 && (
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-base font-semibold">
                    EPC Discipline Progress &amp; Milestones
                  </CardTitle>
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/projects/${filtered[0].id}`}>Open Control Room</Link>
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {[
                    { label: "Engineering & Design", pct: filtered[0].engPct },
                    { label: "Procurement & FAT", pct: filtered[0].procPct },
                    { label: "Construction & Install", pct: filtered[0].constPct },
                    { label: "Testing & Commissioning", pct: filtered[0].commPct },
                  ].map((d) => (
                    <div key={d.label} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground">{d.label}</span>
                        <span className="font-mono font-medium tabular-nums">{fmtPct(d.pct, 1)}</span>
                      </div>
                      <Progress value={d.pct} />
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-2 border-t border-border pt-3 text-xs">
                  <div>
                    <div className="text-muted-foreground">TCC Date</div>
                    <div className="mt-0.5 font-mono font-semibold tabular-nums">
                      {filtered[0].tccDate || "—"}
                    </div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">PAC Date</div>
                    <div className="mt-0.5 font-mono font-semibold tabular-nums">
                      {filtered[0].pacDate || "—"}
                    </div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">FAC Date</div>
                    <div className="mt-0.5 font-mono font-semibold tabular-nums">
                      {filtered[0].facDate || "—"}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Contract No.</TableHead>
                  <TableHead>Project Name</TableHead>
                  <TableHead>Program</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Project Value</TableHead>
                  <TableHead className="text-right">Budget (BAC)</TableHead>
                  <TableHead className="text-right">Actual Cost</TableHead>
                  <TableHead className="text-right">Invoiced</TableHead>
                  <TableHead className="text-right">Progress %</TableHead>
                  <TableHead className="text-right">SPI</TableHead>
                  <TableHead className="text-right">Float (J / NJ / T)</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((p) => (
                  <TableRow
                    key={p.id}
                    className="cursor-pointer"
                    onClick={() => router.push(`/projects/${p.id}`)}
                  >
                    <TableCell className="font-mono text-xs tabular-nums">{p.contractNo}</TableCell>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        <span>{p.name}</span>
                        {p.archivedAt && <ArchivedBadge />}
                      </div>
                    </TableCell>
                    <TableCell>
                      <ProgramBadge code={p.program?.code || "S/S"} />
                    </TableCell>
                    <TableCell>
                      <RagBadge status={p.statusRag} />
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">{fmtSAR(p.projectValue, true)}</TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">{fmtSAR(p.budgetBac, true)}</TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">{fmtSAR(p.actualCost, true)}</TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">{fmtSAR(p.invoicedAmount, true)}</TableCell>
                    <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                      {fmtPct(p.overallProgressPct, 2)}
                    </TableCell>
                    <TableCell className={`text-right font-mono text-xs font-semibold tabular-nums ${p.spi < 1 ? "text-red-600" : "text-emerald-700"}`}>
                      {fmtIndex(p.spi)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums text-red-600">
                      {p.floatJustified} / {p.floatNotJustified} / {p.floatTotal}d
                    </TableCell>
                    <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                      {p.archivedAt ? (
                        <Button variant="outline" size="sm" className="h-7 px-2 text-xs" onClick={(e) => handleRestore(e, p.id)}>
                          Restore
                        </Button>
                      ) : (
                        canArchive && (
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`Delete ${p.name}`}
                            className="h-7 px-2 text-muted-foreground hover:text-destructive"
                            onClick={() => setArchiveTarget(p)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={4}>Portfolio Active Totals</TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums">{fmtSAR(kpis?.totalValue, true)}</TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums">{fmtSAR(kpis?.totalBudget, true)}</TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums">{fmtSAR(kpis?.totalActualCost, true)}</TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums">{fmtSAR(kpis?.totalInvoiced, true)}</TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums">{fmtPct(kpis?.weightedProgress, 2)}</TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums">{fmtIndex(kpis?.portfolioSpi)}</TableCell>
                  <TableCell colSpan={2} />
                </TableRow>
              </TableFooter>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Executive Analytics Charts (only shown in multi-project mode) */}
      {!primaryProject && (
        <div className="space-y-3">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">Portfolio Analytics</h2>
          <PortfolioCharts projects={roleScopedProjects} />
        </div>
      )}
        </>
      )}

      <ArchiveConfirmDialog
        open={Boolean(archiveTarget)}
        onOpenChange={(o) => !o && setArchiveTarget(null)}
        entityType="Project"
        entityName={archiveTarget ? `${archiveTarget.name} (CN ${archiveTarget.contractNo})` : ""}
        onConfirm={handleArchive}
      />
    </div>
  );
}
