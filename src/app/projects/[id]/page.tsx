"use client";
import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Calculator,
  ClipboardList,
  Clock3,
  CreditCard,
  Download,
  FileCode2,
  FileUp,
  Flag,
  GitBranch,
  HardHat,
  LayoutGrid,
  MessageSquarePlus,
  Package,
  Printer,
  ShieldAlert,
  Target,
  Trash2,
  TrendingUp,
  Zap,
} from "lucide-react";
import { useRole } from "@/context/RoleContext";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ProgramBadge, RagBadge, SeverityBadge, StatusPill } from "@/components/ui/Badges";
import { ArchiveConfirmDialog } from "@/components/ui/ArchiveConfirmDialog";
import { KpiTile } from "@/components/ui/KpiTile";
import {
  ActivityStatusDonut,
  FloatDistributionChart,
  ResourceCostHistogram,
  SCurveChart,
  WbsProgressChart,
} from "@/components/charts/ProjectDetailCharts";
import { cn } from "@/lib/utils";
import { computeEvm, daysDiff, fmtIndex, fmtPct, fmtSAR } from "@/lib/evm";
import type { ProjectDetailDto } from "@/types/pms";

type SectionKey =
  | "overview"
  | "progress"
  | "milestones"
  | "evm"
  | "scurve"
  | "target"
  | "etc"
  | "materials"
  | "payments"
  | "delays"
  | "outage"
  | "activities"
  | "risks"
  | "issues";

function ProjectDetailContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { profile, actorHeaders, canEditCommentary, canImportData, canArchive, refreshKey } = useRole();

  const [project, setProject] = useState<ProjectDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeSection, setActiveSection] = useState<SectionKey>("overview");
  const VALID_SECTIONS: SectionKey[] = [
    "overview", "progress", "milestones", "evm", "scurve", "target", "etc",
    "materials", "payments", "delays", "outage", "activities", "risks", "issues",
  ];

  useEffect(() => {
    const s = searchParams.get("section") as SectionKey | null;
    if (s && VALID_SECTIONS.includes(s)) {
      setActiveSection(s);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const selectSection = (sec: SectionKey) => {
    setActiveSection(sec);
    const url = new URL(window.location.href);
    if (sec === "overview") url.searchParams.delete("section");
    else url.searchParams.set("section", sec);
    window.history.replaceState(null, "", url.pathname + url.search);
  };
  const [selectedBaseline, setSelectedBaseline] = useState<string>("Primary (B1)");
  const [wbsFilter, setWbsFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [activityMode, setActivityMode] = useState<"CRITICAL" | "2W" | "4W" | "ALL">("CRITICAL");
  const [milestoneFilter, setMilestoneFilter] = useState<"ALL" | "COMPLETED" | "UPCOMING" | "OVERDUE">("ALL");
  const [archiveOpen, setArchiveOpen] = useState(false);

  // Commentary form state
  const [delayNotes, setDelayNotes] = useState("");
  const [recoveryPlan, setRecoveryPlan] = useState("");
  const [floatJustification, setFloatJustification] = useState("");
  const [savingNote, setSavingNote] = useState(false);

  // Inline P6 drop state
  const [draggingFile, setDraggingFile] = useState(false);
  const [uploadingP6, setUploadingP6] = useState(false);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);

  const loadProject = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/projects/${params.id}`);
      if (res.ok) {
        const d: ProjectDetailDto = await res.json();
        setProject(d);
        if (d.baselines?.length) {
          const primary = d.baselines.find((b) => b.isPrimary) || d.baselines[0];
          setSelectedBaseline(primary.label);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    loadProject();
  }, [loadProject, refreshKey]);

  const handleInlineP6File = async (file: File) => {
    if (!project) return;
    setUploadingP6(true);
    setUploadMsg(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const pRes = await fetch("/api/import/parse", { method: "POST", body: fd });
      const pData = await pRes.json();
      if (!pRes.ok) {
        setUploadMsg(`Parse error: ${pData.error}`);
        return;
      }
      const cRes = await fetch("/api/import/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...actorHeaders() },
        body: JSON.stringify({
          parsed: pData.parsed,
          targetProjectId: project.id,
        }),
      });
      if (cRes.ok) {
        setUploadMsg(`Imported ${file.name} (${pData.parsed.totalActivities ?? pData.parsed.rows?.length ?? 0} records).`);
        await loadProject();
      } else {
        const err = await cRes.json();
        setUploadMsg(`Commit failed: ${err.error}`);
      }
    } finally {
      setUploadingP6(false);
    }
  };

  const handleSaveCommentary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || !delayNotes.trim()) return;
    setSavingNote(true);
    try {
      const res = await fetch(`/api/projects/${project.id}/commentary`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...actorHeaders() },
        body: JSON.stringify({
          authorName: profile.actorName,
          authorRole: profile.role,
          dataDate: project.dataDate,
          delayNotes,
          recoveryPlan,
          floatJustification,
        }),
      });
      if (res.ok) {
        setDelayNotes("");
        setRecoveryPlan("");
        setFloatJustification("");
        await loadProject();
      }
    } finally {
      setSavingNote(false);
    }
  };

  const handleArchiveProject = async () => {
    if (!project) return;
    await fetch(`/api/projects/${project.id}`, { method: "DELETE", headers: actorHeaders() });
    router.push("/");
  };

  const evm = useMemo(() => {
    if (!project) return null;
    const base = project.baselines.find((b) => b.label === selectedBaseline);
    const bac = base && base.totalBudget > 0 ? base.totalBudget : project.budgetBac;
    return {
      bac,
      ...computeEvm(bac, project.earnedValue, project.plannedValue, project.actualCost),
    };
  }, [project, selectedBaseline]);

  const wbsOptions = useMemo(() => {
    if (!project) return [];
    return Array.from(new Set(project.activities.map((a) => a.wbsName).filter(Boolean))).sort();
  }, [project]);

  const filteredActivities = useMemo(() => {
    if (!project) return [];
    const dd = project.dataDate ? new Date(`${project.dataDate}T00:00:00Z`) : new Date();
    const w2 = new Date(dd.getTime() + 14 * 86400000);
    const w4 = new Date(dd.getTime() + 28 * 86400000);

    return project.activities.filter((a) => {
      if (wbsFilter !== "ALL" && a.wbsName !== wbsFilter) return false;
      if (statusFilter !== "ALL" && a.statusCode !== statusFilter) return false;

      if (activityMode === "CRITICAL") return a.isCritical;
      if (activityMode === "2W" || activityMode === "4W") {
        const cap = activityMode === "2W" ? w2 : w4;
        const ps = a.plannedStart ? new Date(`${a.plannedStart}T00:00:00Z`) : null;
        const pf = a.plannedFinish ? new Date(`${a.plannedFinish}T00:00:00Z`) : null;
        const inWin = (ps && ps >= dd && ps <= cap) || (pf && pf >= dd && pf <= cap);
        return inWin || a.statusCode === "TK_Active";
      }
      return true;
    });
  }, [project, wbsFilter, statusFilter, activityMode]);

  const delayedActivities = useMemo(() => {
    if (!project) return [];
    return [...project.activities]
      .filter((a) => a.totalFloatDays < 0 || a.isCritical)
      .sort((a, b) => a.totalFloatDays - b.totalFloatDays);
  }, [project]);

  const milestones = useMemo(() => {
    if (!project) return [];
    const dd = project.dataDate || new Date().toISOString().slice(0, 10);
    return project.activities
      .filter((a) => a.isMilestone)
      .map((m) => {
        const isDone = m.statusCode === "TK_Complete" || Boolean(m.actualFinish);
        const isOverdue = !isDone && Boolean(m.plannedFinish) && m.plannedFinish < dd;
        const msStatus = isDone ? "COMPLETED" : isOverdue ? "OVERDUE" : "UPCOMING";
        const varDays = m.actualFinish && m.plannedFinish ? daysDiff(m.plannedFinish, m.actualFinish) : m.totalFloatDays;
        return { ...m, msStatus, varDays };
      })
      .filter((m) => milestoneFilter === "ALL" || m.msStatus === milestoneFilter);
  }, [project, milestoneFilter]);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-72" />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[224px_1fr]">
          <Skeleton className="h-[520px] rounded-xl" />
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24" />)}
            </div>
            <Skeleton className="h-80" />
          </div>
        </div>
      </div>
    );
  }

  if (!project || !evm) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <p className="text-sm font-medium">Project not found</p>
          <Button className="mt-4" asChild><Link href="/">Back to Dashboard</Link></Button>
        </CardContent>
      </Card>
    );
  }

  const engDocs = project.engineeringDocs ?? [];
  const procItems = project.procurementItems ?? [];
  const commTests = project.commissioningTests ?? [];

  const navGroups: Array<{
    title: string | null;
    items: Array<{
      id: SectionKey;
      label: string;
      icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
      badge?: number;
      badgeTone?: "amber" | "red" | "neutral";
    }>;
  }> = [
    {
      title: null,
      items: [
        { id: "overview", label: "Overview", icon: LayoutGrid },
        { id: "progress", label: "Overall Progress", icon: TrendingUp },
        { id: "milestones", label: "Milestones", icon: Flag, badge: milestones.length, badgeTone: "neutral" },
        { id: "evm", label: "Schedule & EVM", icon: BarChart3 },
        { id: "scurve", label: "S-Curve", icon: GitBranch },
        { id: "target", label: "Target Plan", icon: Target },
        { id: "etc", label: "ETC", icon: Calculator },
      ],
    },
    {
      title: "TRACKING",
      items: [
        { id: "materials", label: "Materials", icon: Package, badge: procItems.length, badgeTone: "neutral" },
        { id: "payments", label: "Payments", icon: CreditCard },
        { id: "delays", label: "Delays", icon: Clock3, badge: delayedActivities.length, badgeTone: "amber" },
        { id: "outage", label: "Outage Plan", icon: Zap, badge: commTests.length, badgeTone: "neutral" },
        { id: "activities", label: "P6 Activities", icon: ClipboardList, badge: project.activities.length, badgeTone: "amber" },
      ],
    },
    {
      title: "MANAGEMENT",
      items: [
        { id: "risks", label: "Risks", icon: AlertTriangle, badge: project.risks.length, badgeTone: "red" },
        { id: "issues", label: "Issues & Commentary", icon: ShieldAlert, badge: project.commentaries.length, badgeTone: "neutral" },
      ],
    },
  ];

  const allNavItems = navGroups.flatMap((g) => g.items);

  return (
    <div
      className="space-y-5"
      onDragOver={(e) => {
        if (canImportData && e.dataTransfer?.types?.includes("Files")) {
          e.preventDefault();
          setDraggingFile(true);
        }
      }}
      onDragLeave={() => setDraggingFile(false)}
      onDrop={(e) => {
        if (!canImportData) return;
        e.preventDefault();
        setDraggingFile(false);
        const f = e.dataTransfer.files[0];
        if (f) handleInlineP6File(f);
      }}
    >
      {/* Compact Inside-Project Top Header */}
      <div className="flex flex-col gap-3 border-b border-border pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 no-print" aria-label="Back to Dashboard" asChild>
              <Link href="/">
                <ArrowLeft className="h-4 w-4" />
              </Link>
            </Button>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground truncate">
              {project.name}
            </h1>
            <RagBadge status={project.statusRag} />
            <ProgramBadge code={project.program?.code || "S/S"} />
            <Badge variant="outline" className="font-mono text-xs">CN {project.contractNo}</Badge>
          </div>
          <p className="pl-0 lg:pl-10 text-xs text-muted-foreground">
            Saudi Electricity Company (SEC) • {project.projectType} • PM: {project.pmName} • Data Date {project.dataDate || "—"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          {project.baselines.length > 0 && (
            <Select value={selectedBaseline} onValueChange={setSelectedBaseline}>
              <SelectTrigger className="h-9 w-[190px] text-xs" aria-label="Select Baseline">
                <SelectValue placeholder="Baseline" />
              </SelectTrigger>
              <SelectContent>
                {project.baselines.map((b) => (
                  <SelectItem key={b.id} value={b.label}>
                    {b.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {canImportData && (
            <label className="cursor-pointer">
              <input
                type="file"
                accept=".xer,.xml,.zip,.xlsx,.csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleInlineP6File(f);
                }}
              />
              <span className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90">
                <FileUp className="h-3.5 w-3.5" />
                {uploadingP6 ? "Importing..." : "Import P6"}
              </span>
            </label>
          )}
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" />
            PDF
          </Button>
          <Button variant="outline" size="sm" asChild>
            <a href={`/api/export?type=activities&format=xlsx&projectId=${project.id}`}>
              <Download className="h-3.5 w-3.5" />
              Excel
            </a>
          </Button>
          {canArchive && !project.archivedAt && (
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Delete ${project.name}`}
              className="h-9 w-9 text-muted-foreground hover:text-destructive"
              onClick={() => setArchiveOpen(true)}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      {(uploadMsg || draggingFile) && (
        <div
          className={`no-print rounded-xl border border-dashed px-4 py-2.5 text-xs ${
            draggingFile
              ? "border-primary bg-blue-50 dark:bg-blue-950/40 text-primary"
              : "border-border bg-card text-foreground"
          }`}
        >
          {draggingFile
            ? `Drop Primavera P6 (.xer / .xml / .zip) file anywhere here to update CN ${project.contractNo}...`
            : uploadMsg}
        </div>
      )}

      {/* Single Horizontal Section Navigation Pill Bar (Zero Double Sidebar) */}
      <div
        data-testid="project-section-tabs"
        className="no-print flex flex-wrap items-center gap-1.5 rounded-xl border border-border bg-card p-1.5"
      >
        {allNavItems.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectSection(item.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors",
                active
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span>{item.label}</span>
              {typeof item.badge === "number" && item.badge > 0 && (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums",
                    active ? "bg-background/20 text-primary-foreground" : "bg-muted text-muted-foreground"
                  )}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Clean Single-Column Project Workspace */}
      <div className="min-w-0 space-y-5">
          {/* SECTION 1: OVERVIEW (Matches Reference Inside-Project Overview Layout) */}
          {activeSection === "overview" && (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold tracking-tight text-foreground">Overview</h2>
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  {project.p6SourceFormat} • {project.totalActivities.toLocaleString("en-US")} P6 activities
                </span>
              </div>

              {/* 4 Discipline KPI Cards */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  { label: "Engineering", pct: project.engPct, icon: FileCode2, color: "text-blue-600 dark:text-blue-400" },
                  { label: "Procurement", pct: project.procPct, icon: Package, color: "text-emerald-600 dark:text-emerald-400" },
                  { label: "Construction", pct: project.constPct, icon: HardHat, color: "text-amber-600 dark:text-amber-400" },
                  { label: "Commissioning", pct: project.commPct, icon: Zap, color: "text-violet-600 dark:text-violet-400" },
                ].map((d) => {
                  const Icon = d.icon;
                  return (
                    <Card key={d.label}>
                      <CardContent className="p-4 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{d.label}</span>
                          <Icon className={cn("h-4 w-4", d.color)} strokeWidth={1.75} />
                        </div>
                        <div className="font-mono text-2xl font-semibold tabular-nums text-foreground">
                          {fmtPct(d.pct, 1)}
                        </div>
                        <Progress value={d.pct} />
                      </CardContent>
                    </Card>
                  );
                })}
              </div>

              {/* 2-Column Project Information & Earned Value Management */}
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle>Project Information</CardTitle>
                  </CardHeader>
                  <CardContent className="grid grid-cols-2 gap-x-6 gap-y-3 text-xs">
                    <div>
                      <div className="text-muted-foreground">Client</div>
                      <div className="mt-0.5 font-medium text-foreground">Saudi Electricity Company (SEC)</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Scope / System</div>
                      <div className="mt-0.5 font-medium text-primary">{project.projectType}</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Contract Number</div>
                      <div className="mt-0.5 font-mono font-medium text-foreground">{project.contractNo}</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Status</div>
                      <div className="mt-0.5"><RagBadge status={project.statusRag} /></div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Start Date</div>
                      <div className="mt-0.5 font-mono font-medium text-foreground tabular-nums">{project.planStart || "—"}</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Baseline / Forecast Finish</div>
                      <div className="mt-0.5 font-mono font-medium text-foreground tabular-nums">
                        {project.baselineFinish || "—"} ({project.forecastFinish || "—"})
                      </div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Project Manager</div>
                      <div className="mt-0.5 font-medium text-foreground">{project.pmName}</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Project Engineer</div>
                      <div className="mt-0.5 font-medium text-foreground">{project.peName}</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Contract Value (Schedule-C)</div>
                      <div className="mt-0.5 font-mono font-semibold text-foreground tabular-nums">{fmtSAR(project.projectValue, true)}</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Internal Budget (BAC)</div>
                      <div className="mt-0.5 font-mono font-semibold text-foreground tabular-nums">{fmtSAR(evm.bac, true)}</div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle>Earned Value Management</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-lg border border-border bg-muted/40 p-3 text-center">
                        <div className={cn("font-mono text-xl font-semibold tabular-nums", (evm.spi ?? 1) < 1 ? "text-red-600 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400")}>
                          {fmtIndex(evm.spi)}
                        </div>
                        <div className="mt-0.5 text-[11px] font-medium text-muted-foreground">SPI (Schedule Performance)</div>
                      </div>
                      <div className="rounded-lg border border-border bg-muted/40 p-3 text-center">
                        <div className="font-mono text-xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                          {fmtIndex(evm.cpi)}
                        </div>
                        <div className="mt-0.5 text-[11px] font-medium text-muted-foreground">CPI (Cost Performance)</div>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground">Overall Physical vs. Planned Progress</span>
                        <span className="font-mono font-semibold tabular-nums">
                          {fmtPct(project.overallProgressPct, 2)} / {fmtPct(project.plannedProgressPct, 2)}
                        </span>
                      </div>
                      <Progress
                        value={project.overallProgressPct}
                        indicatorClassName={project.statusRag === "RED" ? "bg-red-600" : "bg-emerald-600"}
                      />
                    </div>

                    <div className="space-y-1.5 border-t border-border pt-3 text-xs">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Planned Value (PV)</span>
                        <span className="font-mono font-medium tabular-nums">{fmtSAR(project.plannedValue, true)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Earned Value (EV)</span>
                        <span className="font-mono font-medium tabular-nums">{fmtSAR(project.earnedValue, true)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Actual Cost (Finance AC)</span>
                        <span className="font-mono font-medium tabular-nums">{fmtSAR(project.actualCost, true)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">P6 Resource Actual Cost</span>
                        <span className="font-mono font-medium tabular-nums">{fmtSAR(project.p6ActualCost, true)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Schedule Variance (SV)</span>
                        <span className={cn("font-mono font-semibold tabular-nums", (evm.sv ?? 0) < 0 ? "text-red-600 dark:text-red-400" : "text-emerald-600")}>
                          {fmtSAR(evm.sv, true)}
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>

              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <SCurveChart project={project} baselineLabel={selectedBaseline} />
                <FloatDistributionChart project={project} />
              </div>
            </div>
          )}

          {/* SECTION 2: OVERALL PROGRESS & WBS */}
          {activeSection === "progress" && (
            <div className="space-y-5">
              <WbsProgressChart project={project} maxRows={14} />
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle>WBS Phase Summary</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Code</TableHead>
                        <TableHead>WBS Name</TableHead>
                        <TableHead className="text-right">Activities</TableHead>
                        <TableHead className="text-right">Critical</TableHead>
                        <TableHead className="text-right">Budget (SAR)</TableHead>
                        <TableHead className="text-right">Planned %</TableHead>
                        <TableHead className="text-right">Actual %</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {project.wbsNodes.length === 0 ? (
                        <TableRow><TableCell colSpan={7} className="py-8 text-center text-muted-foreground">No WBS rows imported yet.</TableCell></TableRow>
                      ) : (
                        project.wbsNodes.map((w) => (
                          <TableRow key={w.id}>
                            <TableCell className="font-mono text-xs">{w.code}</TableCell>
                            <TableCell className="font-medium">{w.name}</TableCell>
                            <TableCell className="text-right font-mono text-xs tabular-nums">{w.activityCount}</TableCell>
                            <TableCell className="text-right font-mono text-xs text-red-600 dark:text-red-400 tabular-nums">{w.criticalCount}</TableCell>
                            <TableCell className="text-right font-mono text-xs tabular-nums">{fmtSAR(w.budget, true)}</TableCell>
                            <TableCell className="text-right font-mono text-xs tabular-nums">{fmtPct(w.plannedPct, 1)}</TableCell>
                            <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">{fmtPct(w.actualPct, 1)}</TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle>Engineering Deliverables ({engDocs.length})</CardTitle>
                  <Button variant="outline" size="sm" asChild><Link href="/engineering">Manage All</Link></Button>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Code</TableHead>
                        <TableHead>Document Title</TableHead>
                        <TableHead>Discipline</TableHead>
                        <TableHead>Rev</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Planned</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {engDocs.length === 0 ? (
                        <TableRow><TableCell colSpan={6} className="py-6 text-center text-muted-foreground">No engineering deliverables logged.</TableCell></TableRow>
                      ) : (
                        engDocs.map((d) => (
                          <TableRow key={d.id}>
                            <TableCell className="font-mono text-xs">{d.docCode}</TableCell>
                            <TableCell className="font-medium">{d.title}</TableCell>
                            <TableCell className="text-xs text-muted-foreground">{d.discipline}</TableCell>
                            <TableCell className="font-mono text-xs">{d.revision}</TableCell>
                            <TableCell><StatusPill status={d.status} /></TableCell>
                            <TableCell className="font-mono text-xs tabular-nums">{d.plannedDate || "—"}</TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>
          )}

          {/* SECTION 3: MILESTONES */}
          {activeSection === "milestones" && (
            <Card>
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-3">
                <div>
                  <CardTitle>Milestone Tracker (TCC / PAC / FAC / FAT)</CardTitle>
                  <CardDescription>Schedule milestones anchored to Data Date ({project.dataDate})</CardDescription>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(["ALL", "COMPLETED", "UPCOMING", "OVERDUE"] as const).map((st) => (
                    <Button
                      key={st}
                      size="sm"
                      variant={milestoneFilter === st ? "default" : "outline"}
                      className="h-7 px-2.5 text-xs"
                      onClick={() => setMilestoneFilter(st)}
                    >
                      {st}
                    </Button>
                  ))}
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Code</TableHead>
                      <TableHead>Milestone Name</TableHead>
                      <TableHead>Tag</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Planned Date</TableHead>
                      <TableHead>Actual Date</TableHead>
                      <TableHead className="text-right">Float / Var</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {milestones.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                          No milestones match the selected filter.
                        </TableCell>
                      </TableRow>
                    ) : (
                      milestones.map((m) => (
                        <TableRow key={m.id}>
                          <TableCell className="font-mono text-xs">{m.taskCode}</TableCell>
                          <TableCell className="font-medium">{m.taskName}</TableCell>
                          <TableCell>{m.milestoneCategory ? <Badge variant="outline">{m.milestoneCategory}</Badge> : "—"}</TableCell>
                          <TableCell><StatusPill status={m.msStatus} /></TableCell>
                          <TableCell className="font-mono text-xs tabular-nums">{m.plannedFinish || "—"}</TableCell>
                          <TableCell className="font-mono text-xs tabular-nums">{m.actualFinish || "—"}</TableCell>
                          <TableCell className={cn("text-right font-mono text-xs tabular-nums", m.totalFloatDays < 0 ? "text-red-600 dark:text-red-400" : "text-emerald-700 dark:text-emerald-400")}>
                            {m.varDays !== null ? `${m.varDays}d` : "—"}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          {/* SECTION 4: SCHEDULE & EVM */}
          {activeSection === "evm" && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
                <KpiTile label="Budget (BAC)" value={fmtSAR(evm.bac, true)} subValue={`Value: ${fmtSAR(project.projectValue, true)}`} />
                <KpiTile label="Earned Value (EV)" value={fmtSAR(project.earnedValue, true)} subValue={`Progress ${fmtPct(project.overallProgressPct, 2)}`} tone="success" />
                <KpiTile label="Planned Value (PV)" value={fmtSAR(project.plannedValue, true)} subValue={`Planned ${fmtPct(project.plannedProgressPct, 2)}`} />
                <KpiTile label="Actual Cost (AC)" value={fmtSAR(project.actualCost, true)} subValue={`P6 ${fmtSAR(project.p6ActualCost, true)}`} tone="warning" />
                <KpiTile label="SPI / SV" value={fmtIndex(evm.spi)} subValue={fmtSAR(evm.sv, true)} tone={(evm.spi ?? 1) < 1 ? "danger" : "success"} />
                <KpiTile label="CPI / CV" value={fmtIndex(evm.cpi)} subValue={fmtSAR(evm.cv, true)} tone={(evm.cpi ?? 1) < 1 ? "danger" : "success"} />
                <KpiTile label="Total Float" value={`${project.floatTotal}d`} subValue={`J: ${project.floatJustified}d | NJ: ${project.floatNotJustified}d`} tone={project.floatTotal < 0 ? "danger" : "success"} />
              </div>
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <FloatDistributionChart project={project} />
                <ActivityStatusDonut project={project} />
              </div>
            </div>
          )}

          {/* SECTION 5: S-CURVE */}
          {activeSection === "scurve" && (
            <div className="space-y-4">
              <SCurveChart project={project} baselineLabel={selectedBaseline} />
              <ResourceCostHistogram project={project} baselineLabel={selectedBaseline} />
            </div>
          )}

          {/* SECTION 6: TARGET PLAN / BASELINES */}
          {activeSection === "target" && (
            <div className="space-y-5">
              <Card>
                <CardHeader>
                  <CardTitle>Baseline &amp; Target Plan Comparison</CardTitle>
                  <CardDescription>Compare Primary Embedded P6 Baseline vs. Active Schedule Forecast</CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Baseline Label</TableHead>
                        <TableHead>P6 Baseline ID</TableHead>
                        <TableHead>Plan Start</TableHead>
                        <TableHead>Data Date</TableHead>
                        <TableHead>Target Finish</TableHead>
                        <TableHead className="text-right">Total Budget</TableHead>
                        <TableHead>Role</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {project.baselines.map((b) => (
                        <TableRow key={b.id}>
                          <TableCell className="font-medium">{b.label}</TableCell>
                          <TableCell className="font-mono text-xs">{b.p6BaseProjId}</TableCell>
                          <TableCell className="font-mono text-xs tabular-nums">{b.planStart}</TableCell>
                          <TableCell className="font-mono text-xs tabular-nums">{b.dataDate}</TableCell>
                          <TableCell className="font-mono text-xs tabular-nums">{b.finishDate}</TableCell>
                          <TableCell className="text-right font-mono text-xs tabular-nums">{fmtSAR(b.totalBudget, true)}</TableCell>
                          <TableCell>
                            <Badge variant={b.isPrimary ? "default" : "outline"}>
                              {b.isPrimary ? "Primary BL" : "Secondary / Current"}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
              <ResourceCostHistogram project={project} baselineLabel={selectedBaseline} />
            </div>
          )}

          {/* SECTION 7: ETC FORECASTING */}
          {activeSection === "etc" && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
                <KpiTile label="Budget at Completion" value={fmtSAR(evm.bac, true)} />
                <KpiTile label="Forecast Cost (EAC)" value={fmtSAR(evm.eac, true)} />
                <KpiTile label="Est. to Complete (ETC)" value={fmtSAR(evm.etc, true)} tone="primary" />
                <KpiTile label="Variance at Completion" value={fmtSAR(evm.vac, true)} tone={(evm.vac ?? 0) < 0 ? "danger" : "success"} />
                <KpiTile label="TCPI" value={fmtIndex(evm.tcpi)} />
                <KpiTile label="Remaining Duration" value={`${project.remainDurationDays} days`} />
              </div>
              <Card>
                <CardHeader>
                  <CardTitle>Completion Dates &amp; Estimate-to-Complete Basis</CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-3 text-xs">
                  <div className="rounded-lg border border-border bg-muted/40 p-3">
                    <div className="text-muted-foreground">Technical Completion (TCC)</div>
                    <div className="mt-1 font-mono text-base font-semibold tabular-nums">{project.tccDate || "—"}</div>
                  </div>
                  <div className="rounded-lg border border-border bg-muted/40 p-3">
                    <div className="text-muted-foreground">Preliminary Acceptance (PAC)</div>
                    <div className="mt-1 font-mono text-base font-semibold tabular-nums">{project.pacDate || "—"}</div>
                  </div>
                  <div className="rounded-lg border border-border bg-muted/40 p-3">
                    <div className="text-muted-foreground">Final Acceptance (FAC)</div>
                    <div className="mt-1 font-mono text-base font-semibold tabular-nums">{project.facDate || "—"}</div>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* SECTION 8: MATERIALS / PROCUREMENT */}
          {activeSection === "materials" && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                  <CardTitle>Materials, Long-Lead Equipment &amp; FAT Tracking</CardTitle>
                  <CardDescription>Procurement packages linked to CN {project.contractNo}</CardDescription>
                </div>
                <Button variant="outline" size="sm" asChild><Link href="/procurement">Open Procurement Module</Link></Button>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>PO Code</TableHead>
                      <TableHead>Package Name</TableHead>
                      <TableHead>Vendor</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>FAT Date</TableHead>
                      <TableHead>Delivery / Forecast</TableHead>
                      <TableHead className="text-right">Var</TableHead>
                      <TableHead className="text-right">Value (SAR)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {procItems.length === 0 ? (
                      <TableRow><TableCell colSpan={8} className="py-8 text-center text-muted-foreground">No procurement packages logged for this project.</TableCell></TableRow>
                    ) : (
                      procItems.map((m) => (
                        <TableRow key={m.id}>
                          <TableCell className="font-mono text-xs">{m.itemCode}</TableCell>
                          <TableCell className="font-medium">{m.name}</TableCell>
                          <TableCell className="text-xs text-muted-foreground">{m.vendor}</TableCell>
                          <TableCell><StatusPill status={m.status} /></TableCell>
                          <TableCell className="font-mono text-xs tabular-nums">{m.fatDate || "—"}</TableCell>
                          <TableCell className="font-mono text-xs tabular-nums">{m.deliveryDate} → {m.forecastDate}</TableCell>
                          <TableCell className={cn("text-right font-mono text-xs font-semibold tabular-nums", m.varianceDays < 0 ? "text-red-600 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400")}>
                            {m.varianceDays > 0 ? `+${m.varianceDays}d` : `${m.varianceDays}d`}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs tabular-nums">{fmtSAR(m.costSar, true)}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          {/* SECTION 9: PAYMENTS & COMMERCIAL */}
          {activeSection === "payments" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                <KpiTile label="Contract Value" value={fmtSAR(project.projectValue, true)} subValue={`Internal BAC ${fmtSAR(project.budgetBac, true)}`} tone="primary" />
                <KpiTile label="Invoiced Amount" value={fmtSAR(project.invoicedAmount, true)} subValue={`${fmtPct(project.invoicedPct, 1)} • Last ${project.lastInvoiceDate}`} tone="warning" />
                <KpiTile label="Finance Actual Cost" value={fmtSAR(project.actualCost, true)} subValue={`P6 Resource Cost ${fmtSAR(project.p6ActualCost, true)}`} />
                <KpiTile label="Required Payments" value={fmtSAR(project.requiredPayments, true)} subValue="DMM Report No. 008 cash demand" tone="success" />
              </div>
              <Card>
                <CardHeader><CardTitle>Commercial &amp; Cost Reconciliation</CardTitle></CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Metric</TableHead>
                        <TableHead>Source System</TableHead>
                        <TableHead className="text-right">Amount (SAR)</TableHead>
                        <TableHead>Control Notes</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      <TableRow>
                        <TableCell className="font-medium">Earned Value (EV)</TableCell>
                        <TableCell className="text-xs text-muted-foreground">Primavera P6 Schedule-C</TableCell>
                        <TableCell className="text-right font-mono font-semibold tabular-nums">{fmtSAR(project.earnedValue, true)}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{fmtPct(project.overallProgressPct, 2)} of Internal BAC</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell className="font-medium">Finance Actual Cost (AC)</TableCell>
                        <TableCell className="text-xs text-muted-foreground">DMM-Branch Report R008</TableCell>
                        <TableCell className="text-right font-mono font-semibold tabular-nums">{fmtSAR(project.actualCost, true)}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">Authoritative ERP booked cost</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell className="font-medium">P6 Resource Actual Cost</TableCell>
                        <TableCell className="text-xs text-muted-foreground">Primavera P6 PMXML</TableCell>
                        <TableCell className="text-right font-mono font-semibold tabular-nums">{fmtSAR(project.p6ActualCost, true)}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">Schedule resource assignment actuals prior to ERP reconciliation</TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>
          )}

          {/* SECTION 10: DELAYS & FLOAT ANALYSIS */}
          {activeSection === "delays" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <KpiTile label="Total Float Exposure" value={`${project.floatTotal} days`} subValue="Report No. 008 net float" tone="danger" />
                <KpiTile label="Justified Delay" value={`${project.floatJustified} days`} subValue="Client / SEC outage EOT" tone="warning" />
                <KpiTile label="Not Justified Delay" value={`${project.floatNotJustified} days`} subValue="Contractor recovery target" tone="danger" />
              </div>
              <FloatDistributionChart project={project} />
              <Card>
                <CardHeader>
                  <CardTitle>Worst Negative-Float &amp; Critical Activities ({delayedActivities.length})</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Activity ID</TableHead>
                        <TableHead>Activity Name</TableHead>
                        <TableHead>WBS</TableHead>
                        <TableHead>Finish</TableHead>
                        <TableHead className="text-right">Total Float</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {delayedActivities.slice(0, 25).map((a) => (
                        <TableRow key={a.id}>
                          <TableCell className="font-mono text-xs">{a.taskCode}</TableCell>
                          <TableCell className="font-medium max-w-[280px] truncate">{a.taskName}</TableCell>
                          <TableCell className="text-xs text-muted-foreground max-w-[180px] truncate">{a.wbsName}</TableCell>
                          <TableCell className="font-mono text-xs tabular-nums">{a.plannedFinish || "—"}</TableCell>
                          <TableCell className="text-right font-mono text-xs font-semibold text-red-600 dark:text-red-400 tabular-nums">
                            {a.totalFloatDays}d
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>
          )}

          {/* SECTION 11: OUTAGE PLAN & COMMISSIONING */}
          {activeSection === "outage" && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                  <CardTitle>Substation Outage Windows &amp; Commissioning Readiness</CardTitle>
                  <CardDescription>Pre-commissioning, SAT, and energization readiness tests for CN {project.contractNo}</CardDescription>
                </div>
                <Button variant="outline" size="sm" asChild><Link href="/commissioning">Open Commissioning Module</Link></Button>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Test Code</TableHead>
                      <TableHead>Outage / SAT Package</TableHead>
                      <TableHead>System</TableHead>
                      <TableHead>Gate</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Planned Date</TableHead>
                      <TableHead>Lead Engineer</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {commTests.length === 0 ? (
                      <TableRow><TableCell colSpan={7} className="py-8 text-center text-muted-foreground">No outage/commissioning packages logged.</TableCell></TableRow>
                    ) : (
                      commTests.map((t) => (
                        <TableRow key={t.id}>
                          <TableCell className="font-mono text-xs">{t.testCode}</TableCell>
                          <TableCell className="font-medium">{t.title}</TableCell>
                          <TableCell className="text-xs text-muted-foreground">{t.systemName}</TableCell>
                          <TableCell><Badge variant="outline">{t.milestoneTag}</Badge></TableCell>
                          <TableCell><StatusPill status={t.status} /></TableCell>
                          <TableCell className="font-mono text-xs tabular-nums">{t.plannedDate || "—"}</TableCell>
                          <TableCell className="text-xs">{t.engineer}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          {/* SECTION 12: P6 ACTIVITIES & LOOKAHEAD */}
          {activeSection === "activities" && (
            <Card>
              <CardHeader className="space-y-3 pb-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle>Critical Path &amp; Lookahead Schedule</CardTitle>
                    <CardDescription>Filter critical tasks (Total Float ≤ 0) or 2-week / 4-week windows</CardDescription>
                  </div>
                  <Button variant="outline" size="sm" asChild>
                    <a href={`/api/export?type=critical&format=csv&projectId=${project.id}`}>
                      <Download className="h-3.5 w-3.5" />
                      Export Critical CSV
                    </a>
                  </Button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant={activityMode === "CRITICAL" ? "default" : "outline"} className="h-8 text-xs" onClick={() => setActivityMode("CRITICAL")}>
                    Critical Path (Float ≤ 0)
                  </Button>
                  <Button size="sm" variant={activityMode === "2W" ? "default" : "outline"} className="h-8 text-xs" onClick={() => setActivityMode("2W")}>
                    2-Week Lookahead
                  </Button>
                  <Button size="sm" variant={activityMode === "4W" ? "default" : "outline"} className="h-8 text-xs" onClick={() => setActivityMode("4W")}>
                    4-Week Lookahead
                  </Button>
                  <Button size="sm" variant={activityMode === "ALL" ? "default" : "outline"} className="h-8 text-xs" onClick={() => setActivityMode("ALL")}>
                    All Extracted
                  </Button>

                  <Select value={wbsFilter} onValueChange={setWbsFilter}>
                    <SelectTrigger className="h-8 w-[190px] text-xs"><SelectValue placeholder="Filter WBS" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All WBS Nodes</SelectItem>
                      {wbsOptions.map((w) => <SelectItem key={w} value={w}>{w}</SelectItem>)}
                    </SelectContent>
                  </Select>

                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="h-8 w-[150px] text-xs"><SelectValue placeholder="Status" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All Statuses</SelectItem>
                      <SelectItem value="TK_Active">In Progress</SelectItem>
                      <SelectItem value="TK_NotStart">Not Started</SelectItem>
                      <SelectItem value="TK_Complete">Completed</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Activity ID</TableHead>
                      <TableHead>Activity Name</TableHead>
                      <TableHead>WBS</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Start</TableHead>
                      <TableHead>Finish</TableHead>
                      <TableHead className="text-right">Rem. Dur</TableHead>
                      <TableHead className="text-right">Float</TableHead>
                      <TableHead className="text-right">% Comp</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredActivities.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={9} className="py-8 text-center text-muted-foreground">
                          No activities match this filter.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredActivities.map((a) => (
                        <TableRow key={a.id}>
                          <TableCell className="font-mono text-xs">{a.taskCode}</TableCell>
                          <TableCell className="font-medium max-w-[260px] truncate">{a.taskName}</TableCell>
                          <TableCell className="text-xs text-muted-foreground max-w-[160px] truncate">{a.wbsName}</TableCell>
                          <TableCell><StatusPill status={a.statusCode} /></TableCell>
                          <TableCell className="font-mono text-xs tabular-nums">{a.plannedStart || "—"}</TableCell>
                          <TableCell className="font-mono text-xs tabular-nums">{a.plannedFinish || "—"}</TableCell>
                          <TableCell className="text-right font-mono text-xs tabular-nums">{a.remainDurationDays}d</TableCell>
                          <TableCell className={cn("text-right font-mono text-xs font-semibold tabular-nums", a.totalFloatDays <= 0 ? "text-red-600 dark:text-red-400" : "text-emerald-700 dark:text-emerald-400")}>
                            {a.totalFloatDays}d
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs tabular-nums">{fmtPct(a.physCompletePct, 0)}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          {/* SECTION 13: RISKS */}
          {activeSection === "risks" && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                  <CardTitle>Project Risks &amp; Automated Delay Triggers ({project.risks.length})</CardTitle>
                  <CardDescription>Risks and SPI / Float escalation alerts scoped to CN {project.contractNo}</CardDescription>
                </div>
                <Button variant="outline" size="sm" asChild><Link href="/risks">Manage All Risks</Link></Button>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Severity</TableHead>
                      <TableHead>Risk / Issue Title</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Mitigation Plan</TableHead>
                      <TableHead>Owner</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {project.risks.length === 0 ? (
                      <TableRow><TableCell colSpan={6} className="py-8 text-center text-muted-foreground">No active risks logged.</TableCell></TableRow>
                    ) : (
                      project.risks.map((r) => (
                        <TableRow key={r.id}>
                          <TableCell><SeverityBadge severity={r.severity} /></TableCell>
                          <TableCell className="font-medium max-w-[240px]">{r.title}</TableCell>
                          <TableCell className="text-xs text-muted-foreground">{r.category}</TableCell>
                          <TableCell className="text-xs text-muted-foreground max-w-[280px]">{r.mitigation || r.impact}</TableCell>
                          <TableCell className="text-xs">{r.owner}</TableCell>
                          <TableCell><StatusPill status={r.status} /></TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          {/* SECTION 14: ISSUES & PM COMMENTARY */}
          {activeSection === "issues" && (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Add Executive Delay Commentary</CardTitle>
                  <CardDescription>
                    {canEditCommentary
                      ? "Document root causes, float justifications, and recovery plans alongside P6 data."
                      : "Read-only for your current role. Switch to Project Director or Admin to add notes."}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleSaveCommentary} className="space-y-3">
                    <div className="space-y-1.5">
                      <Label>Delay Analysis &amp; Root Cause</Label>
                      <Textarea
                        required
                        disabled={!canEditCommentary}
                        value={delayNotes}
                        onChange={(e) => setDelayNotes(e.target.value)}
                        placeholder="Explain critical path slip or client/vendor bottleneck..."
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Recovery Plan</Label>
                      <Textarea
                        disabled={!canEditCommentary}
                        value={recoveryPlan}
                        onChange={(e) => setRecoveryPlan(e.target.value)}
                        placeholder="Mitigation steps, crew mobilization, or fast-track sequencing..."
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Float Justification Notes</Label>
                      <Input
                        disabled={!canEditCommentary}
                        value={floatJustification}
                        onChange={(e) => setFloatJustification(e.target.value)}
                        placeholder="e.g., 140d justified via EOT #2 / NOC permit wait"
                      />
                    </div>
                    <Button type="submit" disabled={!canEditCommentary || savingNote}>
                      <MessageSquarePlus className="h-4 w-4" />
                      {savingNote ? "Saving Note..." : "Save Commentary"}
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Commentary Log</CardTitle>
                  <CardDescription>Timestamped executive notes persisted in database</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {project.commentaries.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No commentary logged for this project yet.</p>
                  ) : (
                    project.commentaries.map((c) => (
                      <div key={c.id} className="rounded-lg border border-border p-3.5 space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span className="font-semibold text-foreground">{c.authorName}</span>
                          <span className="font-mono tabular-nums">Data Date {c.dataDate || "—"}</span>
                        </div>
                        <p className="text-sm text-foreground">{c.delayNotes}</p>
                        {c.recoveryPlan && (
                          <p className="text-xs text-muted-foreground">
                            <strong>Recovery:</strong> {c.recoveryPlan}
                          </p>
                        )}
                        {c.floatJustification && (
                          <p className="text-xs text-primary">
                            <strong>Float Justification:</strong> {c.floatJustification}
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>
          )}
      </div>

      <ArchiveConfirmDialog
        open={archiveOpen}
        onOpenChange={setArchiveOpen}
        entityType="Project"
        entityName={`${project.name} (CN ${project.contractNo})`}
        onConfirm={handleArchiveProject}
      />
    </div>
  );
}

export default function ProjectDetailPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading project...</div>}>
      <ProjectDetailContent />
    </Suspense>
  );
}
