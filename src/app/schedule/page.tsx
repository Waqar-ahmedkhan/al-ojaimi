"use client";
import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowDown, ArrowUp, Search } from "lucide-react";
import { useRole } from "@/context/RoleContext";
import { CollapsibleSection } from "@/components/ui/CollapsibleSection";
import { KpiTile } from "@/components/ui/KpiTile";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatusPill } from "@/components/ui/Badges";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { FloatDistributionChart } from "@/components/charts/ProjectDetailCharts";
import {
  ContractualGateTrack,
  LookaheadWbsRail,
  LookaheadWorkloadChart,
  MilestoneBurnupChart,
  MilestoneWatchlist,
  ScheduleHealthCard,
  classifyLookaheadHorizon,
  matchLeadForWbs,
  type EnrichedMilestone,
  type LookaheadHorizonKey,
} from "@/components/charts/ScheduleVisuals";
import { cn } from "@/lib/utils";
import { daysDiff, fmtPct } from "@/lib/evm";
import { getStaffForProject } from "@/lib/staff";
import { fetchProjectDetail, getCachedProject } from "@/lib/projectCache";
import type { P6ActivityDto, ProjectDetailDto } from "@/types/pms";

const MILESTONE_FILTERS: Array<{
  value: "ALL" | "COMPLETED" | "UPCOMING" | "OVERDUE";
  label: string;
}> = [
  { value: "ALL", label: "All" },
  { value: "COMPLETED", label: "Completed" },
  { value: "UPCOMING", label: "Upcoming" },
  { value: "OVERDUE", label: "Overdue" },
];

const BUCKET_ORDER = [
  "<-150d",
  "-150 to -60d",
  "-60 to 0d",
  "1 to 30d",
  ">30d",
  "Completed",
];

const BUCKET_LABELS: Record<string, string> = {
  "<-150d": ">5m Late",
  "-150 to -60d": "2–5m Late",
  "-60 to 0d": "0–2m Late",
  "1 to 30d": "On Time",
  ">30d": "Ahead",
  Completed: "Done",
};

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function shortPeriod(raw: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(raw);
  return m ? `${MONTHS_SHORT[Number(m[2]) - 1] ?? m[2]} ${m[1].slice(2)}` : raw;
}

function floatSeverityBar(days: number): string {
  if (days >= 0) return "bg-[#34d399]";
  if (days < -150) return "bg-[#e07a88]";
  if (days < -60) return "bg-[#fbbf24]";
  return "bg-zinc-400/60";
}

function floatSeverityText(days: number): string {
  if (days >= 0) return "text-[#34d399]";
  if (days < -150) return "text-[#f0a3ad]";
  if (days < -60) return "text-amber-300/90";
  return "text-zinc-200";
}

type SortField = "float" | "progress" | "finish";
type TabKey = "delays" | "lookahead" | "milestones";

function SortIndicator({
  active,
  dir,
}: {
  active: boolean;
  dir: "asc" | "desc";
}) {
  if (!active) return null;
  return dir === "asc" ? (
    <ArrowUp className="inline h-3 w-3 ml-1 text-zinc-300" />
  ) : (
    <ArrowDown className="inline h-3 w-3 ml-1 text-zinc-300" />
  );
}

function ScheduleContent() {
  const searchParams = useSearchParams();
  const { activeProjectId, refreshKey, actorHeaders, canManageEntities, triggerRefresh } =
    useRole();
  const targetId = activeProjectId || "4400022064";
  const [projectState, setProjectState] = useState<{
    key: string;
    data: ProjectDetailDto | null;
  }>(() => ({
    key: `${targetId}:${refreshKey}`,
    data: getCachedProject(targetId, refreshKey),
  }));
  const [tabState, setTabState] = useState<{ param: string | null; value: TabKey }>(() => {
    const t = searchParams.get("tab");
    const initial: TabKey =
      t === "delays" || t === "lookahead" || t === "milestones" ? t : "delays";
    return { param: t, value: initial };
  });

  const urlTabParam = searchParams.get("tab");
  const tab: TabKey =
    urlTabParam === tabState.param
      ? tabState.value
      : urlTabParam === "delays" ||
          urlTabParam === "lookahead" ||
          urlTabParam === "milestones"
        ? urlTabParam
        : tabState.value;

  const projectKey = `${targetId}:${refreshKey}`;
  const cachedProject = getCachedProject(targetId, refreshKey);
  const project =
    projectState.key === projectKey ? projectState.data : cachedProject;
  const loading = !project;

  // Delays & Float state
  const [delaySearch, setDelaySearch] = useState("");
  const [delayWbsFilter, setDelayWbsFilter] = useState("ALL");
  const [selectedBucket, setSelectedBucket] = useState<string | null>(null);
  const [sortField, setSortField] = useState<SortField>("float");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [delayLimitState, setDelayLimitState] = useState<{
    key: string;
    limit: number;
  }>({ key: "", limit: 15 });

  // Lookahead & Tasks state
  const [activityMode, setActivityMode] = useState<"CRITICAL" | "2W" | "4W" | "ALL">(
    "CRITICAL"
  );
  const [wbsFilter, setWbsFilter] = useState("ALL");
  const [lookaheadSearch, setLookaheadSearch] = useState("");
  const [lookaheadHorizon, setLookaheadHorizon] =
    useState<LookaheadHorizonKey | null>(null);
  const [lookaheadView, setLookaheadView] = useState<"TABLE" | "TIMELINE">("TABLE");
  const [lookaheadLimitState, setLookaheadLimitState] = useState<{
    key: string;
    limit: number;
  }>({ key: "", limit: 15 });

  // Milestones state
  const [milestoneFilter, setMilestoneFilter] = useState<
    "ALL" | "COMPLETED" | "UPCOMING" | "OVERDUE"
  >("ALL");
  const [milestoneCategory, setMilestoneCategory] = useState("ALL");
  const [milestoneSearch, setMilestoneSearch] = useState("");

  // Shared Inspector Dialog state
  const [selectedTask, setSelectedTask] = useState<P6ActivityDto | null>(null);
  const [mitigationNote, setMitigationNote] = useState("");
  const [loggingRisk, setLoggingRisk] = useState(false);
  const [riskSuccess, setRiskSuccess] = useState(false);
  const [riskError, setRiskError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchProjectDetail(targetId, refreshKey, true)
      .then((p) => {
        if (!cancelled && p) {
          setProjectState({ key: `${targetId}:${refreshKey}`, data: p });
        }
      })
      .catch(() => {
        // Keep existing cached data if fetch fails
      });
    return () => {
      cancelled = true;
    };
  }, [targetId, refreshKey]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [urlTabParam]);

  const changeTab = (next: string) => {
    if (next === "delays" || next === "lookahead" || next === "milestones") {
      setTabState({ param: next, value: next });
      const url = new URL(window.location.href);
      url.searchParams.set("tab", next);
      window.history.replaceState(null, "", url.pathname + url.search);
    }
  };

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir(field === "progress" ? "desc" : "asc");
    }
  };

  const wbsOptions = useMemo(() => {
    if (!project) return [];
    return Array.from(
      new Set(project.activities.map((a) => a.wbsName).filter(Boolean))
    ).sort();
  }, [project]);

  const delayedActivities = useMemo(() => {
    if (!project) return [];
    return [...project.activities]
      .filter((a) => a.totalFloatDays < 0 || a.isCritical)
      .sort((a, b) => a.totalFloatDays - b.totalFloatDays);
  }, [project]);

  const topDelayedAreas = useMemo(() => {
    const map = new Map<string, { wbsName: string; count: number; worstFloat: number }>();
    for (const a of delayedActivities) {
      const key = a.wbsName || "General";
      const cur = map.get(key) || { wbsName: key, count: 0, worstFloat: 0 };
      cur.count += 1;
      cur.worstFloat = Math.min(cur.worstFloat, a.totalFloatDays);
      map.set(key, cur);
    }
    return Array.from(map.values())
      .sort((a, b) => {
        if (a.worstFloat !== b.worstFloat) return a.worstFloat - b.worstFloat;
        return b.count - a.count;
      })
      .slice(0, 6);
  }, [delayedActivities]);

  const visibleDelayed = useMemo(() => {
    const base = selectedBucket
      ? [...(project?.activities ?? [])].filter((a) => {
          if (selectedBucket === "<-150d") return a.totalFloatDays < -150;
          if (selectedBucket === "-150 to -60d")
            return a.totalFloatDays >= -150 && a.totalFloatDays < -60;
          if (selectedBucket === "-60 to 0d")
            return a.totalFloatDays >= -60 && a.totalFloatDays <= 0;
          if (selectedBucket === "1 to 30d")
            return a.totalFloatDays >= 1 && a.totalFloatDays <= 30;
          if (selectedBucket === ">30d") return a.totalFloatDays > 30;
          if (selectedBucket === "Completed")
            return a.statusCode === "TK_Complete";
          return true;
        })
      : delayedActivities;

    const byWbs =
      delayWbsFilter === "ALL"
        ? base
        : base.filter((a) => a.wbsName === delayWbsFilter);
    const q = delaySearch.trim().toLowerCase();
    const searched = !q
      ? byWbs
      : byWbs.filter(
          (a) =>
            a.taskCode.toLowerCase().includes(q) ||
            a.taskName.toLowerCase().includes(q) ||
            a.wbsName.toLowerCase().includes(q)
        );

    const dir = sortDir === "asc" ? 1 : -1;
    return [...searched].sort((a, b) => {
      if (sortField === "progress") {
        return ((a.physCompletePct || 0) - (b.physCompletePct || 0)) * dir;
      }
      if (sortField === "finish") {
        return (a.plannedFinish || "9999").localeCompare(b.plannedFinish || "9999") * dir;
      }
      return (a.totalFloatDays - b.totalFloatDays) * dir;
    });
  }, [delayedActivities, delaySearch, delayWbsFilter, selectedBucket, project, sortField, sortDir]);

  const delayFilterKey = `${targetId}|${selectedBucket ?? ""}|${delayWbsFilter}|${delaySearch}|${sortField}|${sortDir}`;
  const visibleLimit =
    delayLimitState.key === delayFilterKey ? delayLimitState.limit : 15;

  // Lookahead calculations
  const lookaheadWindowBase = useMemo(() => {
    if (!project) return [];
    const ddStr = project.dataDate || new Date().toISOString().slice(0, 10);
    const dd = new Date(`${ddStr}T00:00:00Z`);
    const w2 = new Date(dd.getTime() + 14 * 86400000);
    const w4 = new Date(dd.getTime() + 28 * 86400000);

    return project.activities.filter((a) => {
      if (activityMode === "CRITICAL") return a.isCritical || a.totalFloatDays <= 0;
      if (activityMode === "2W" || activityMode === "4W") {
        const cap = activityMode === "2W" ? w2 : w4;
        const ps = a.plannedStart ? new Date(`${a.plannedStart}T00:00:00Z`) : null;
        const pf = a.plannedFinish ? new Date(`${a.plannedFinish}T00:00:00Z`) : null;
        const inWin =
          (ps && ps >= dd && ps <= cap) || (pf && pf >= dd && pf <= cap);
        return inWin || a.statusCode === "TK_Active";
      }
      return true;
    });
  }, [project, activityMode]);

  const filteredActivities = useMemo(() => {
    if (!project) return [];
    const ddStr = project.dataDate || new Date().toISOString().slice(0, 10);
    const q = lookaheadSearch.trim().toLowerCase();
    return lookaheadWindowBase.filter((a) => {
      if (wbsFilter !== "ALL" && a.wbsName !== wbsFilter) return false;
      if (lookaheadHorizon && classifyLookaheadHorizon(a, ddStr) !== lookaheadHorizon) {
        return false;
      }
      if (
        q &&
        !a.taskCode.toLowerCase().includes(q) &&
        !a.taskName.toLowerCase().includes(q) &&
        !a.wbsName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [project, lookaheadWindowBase, wbsFilter, lookaheadHorizon, lookaheadSearch]);

  const lookaheadFilterKey = `${targetId}|${activityMode}|${wbsFilter}|${lookaheadHorizon ?? ""}|${lookaheadSearch}`;
  const lookaheadLimit =
    lookaheadLimitState.key === lookaheadFilterKey
      ? lookaheadLimitState.limit
      : 15;

  const lookaheadStats = useMemo(() => {
    if (!project) {
      return {
        next2w: 0,
        next2wCrit: 0,
        next4w: 0,
        next4wAreas: 0,
        inProgCount: 0,
        inProgAvgPct: 0,
      };
    }
    const ddStr = project.dataDate || new Date().toISOString().slice(0, 10);
    const dd = new Date(`${ddStr}T00:00:00Z`);
    const w2 = new Date(dd.getTime() + 14 * 86400000);
    const w4 = new Date(dd.getTime() + 28 * 86400000);

    let next2w = 0;
    let next2wCrit = 0;
    let next4w = 0;
    const w4Areas = new Set<string>();
    let inProgCount = 0;
    let inProgPctSum = 0;

    for (const a of project.activities) {
      const ps = a.plannedStart ? new Date(`${a.plannedStart}T00:00:00Z`) : null;
      const pf = a.plannedFinish ? new Date(`${a.plannedFinish}T00:00:00Z`) : null;
      const in2 = (ps && ps >= dd && ps <= w2) || (pf && pf >= dd && pf <= w2) || a.statusCode === "TK_Active";
      const in4 = (ps && ps >= dd && ps <= w4) || (pf && pf >= dd && pf <= w4) || a.statusCode === "TK_Active";
      if (in2) {
        next2w += 1;
        if (a.totalFloatDays <= 0 || a.isCritical) next2wCrit += 1;
      }
      if (in4) {
        next4w += 1;
        if (a.wbsName) w4Areas.add(a.wbsName);
      }
      if (a.statusCode === "TK_Active") {
        inProgCount += 1;
        inProgPctSum += a.physCompletePct || 0;
      }
    }

    return {
      next2w,
      next2wCrit,
      next4w,
      next4wAreas: w4Areas.size,
      inProgCount,
      inProgAvgPct: inProgCount > 0 ? Math.round(inProgPctSum / inProgCount) : 0,
    };
  }, [project]);

  const timelineBounds = useMemo(() => {
    const visible = filteredActivities.slice(0, lookaheadLimit);
    const ddStr = project?.dataDate || new Date().toISOString().slice(0, 10);
    const ddTime = new Date(`${ddStr}T00:00:00Z`).getTime();
    let minT = ddTime - 14 * 86400000;
    let maxT = ddTime + 42 * 86400000;
    for (const a of visible) {
      if (a.plannedStart) {
        const t = new Date(`${a.plannedStart}T00:00:00Z`).getTime();
        if (Number.isFinite(t) && t < minT) minT = t;
      }
      if (a.plannedFinish) {
        const t = new Date(`${a.plannedFinish}T00:00:00Z`).getTime();
        if (Number.isFinite(t) && t > maxT) maxT = t;
      }
    }
    minT = Math.max(minT, ddTime - 180 * 86400000);
    maxT = Math.min(maxT, ddTime + 240 * 86400000);
    if (maxT <= minT) maxT = minT + 56 * 86400000;
    const span = maxT - minT;
    const cutOffPct = Math.max(0, Math.min(100, ((ddTime - minT) / span) * 100));
    return { minT, maxT, span, cutOffPct };
  }, [filteredActivities, lookaheadLimit, project?.dataDate]);

  // Milestone calculations
  const allMilestones = useMemo<EnrichedMilestone[]>(() => {
    if (!project) return [];
    const dd = project.dataDate || new Date().toISOString().slice(0, 10);
    return project.activities
      .filter((a) => a.isMilestone)
      .map((m) => {
        const isDone = m.statusCode === "TK_Complete" || Boolean(m.actualFinish);
        const isOverdue = !isDone && Boolean(m.plannedFinish) && m.plannedFinish < dd;
        const msStatus: EnrichedMilestone["msStatus"] = isDone
          ? "COMPLETED"
          : isOverdue
            ? "OVERDUE"
            : "UPCOMING";
        const varDays =
          m.actualFinish && m.plannedFinish
            ? daysDiff(m.actualFinish, m.plannedFinish)
            : m.totalFloatDays;
        const daysFromCutOff = m.plannedFinish ? daysDiff(dd, m.plannedFinish) : null;
        return { ...m, msStatus, varDays, daysFromCutOff };
      })
      .sort((a, b) =>
        (a.plannedFinish || "9999").localeCompare(b.plannedFinish || "9999")
      );
  }, [project]);

  const milestoneCategories = useMemo(() => {
    return Array.from(
      new Set(allMilestones.map((m) => m.milestoneCategory).filter(Boolean))
    ).sort();
  }, [allMilestones]);

  const milestones = useMemo(() => {
    const q = milestoneSearch.trim().toLowerCase();
    return allMilestones.filter((m) => {
      if (milestoneFilter !== "ALL" && m.msStatus !== milestoneFilter) return false;
      if (milestoneCategory !== "ALL" && m.milestoneCategory !== milestoneCategory) {
        return false;
      }
      if (
        q &&
        !m.taskCode.toLowerCase().includes(q) &&
        !m.taskName.toLowerCase().includes(q) &&
        !(m.wbsName || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allMilestones, milestoneFilter, milestoneCategory, milestoneSearch]);

  if (loading || !project) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-80 rounded-md" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[118px] rounded-2xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <Skeleton className="xl:col-span-8 h-[332px] rounded-2xl" />
          <Skeleton className="xl:col-span-4 h-[332px] rounded-2xl" />
        </div>
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    );
  }

  const totalDelay = Math.abs(Math.min(0, project.floatTotal));
  const eotDays = Math.abs(project.floatJustified);
  const recoveryDays = Math.abs(Math.min(0, project.floatNotJustified));
  const eotSharePct = totalDelay > 0 ? Math.round((eotDays / totalDelay) * 100) : 0;
  const recoverySharePct = totalDelay > 0 ? Math.max(0, 100 - eotSharePct) : 0;
  const worstFloatAbs = Math.max(
    1,
    delayedActivities.reduce(
      (m, a) => Math.max(m, Math.abs(Math.min(0, a.totalFloatDays))),
      0
    )
  );

  // Sparklines
  const primaryBaseline =
    project.baselines?.find((b) => b.isPrimary)?.label ||
    project.baselines?.[0]?.label ||
    project.sCurvePoints[0]?.baselineLabel;
  const pastCurve = project.sCurvePoints
    .filter((s) => s.baselineLabel === primaryBaseline && s.ev !== null)
    .slice(-8);
  const delaySpark = pastCurve.map((p) => Math.max(0, p.pv - (p.ev ?? 0)));
  const delaySparkLabels = pastCurve.map((p) => shortPeriod(p.period));

  const bucketMap = new Map(
    (project.floatBuckets ?? []).map((b) => [b.bucket, b.count])
  );
  const bucketSpark = BUCKET_ORDER.map((k) => bucketMap.get(k) ?? 0);
  const bucketSparkLabels = BUCKET_ORDER.map((k) => BUCKET_LABELS[k] ?? k);

  const p6DelayedTotal = project.criticalActivities || delayedActivities.length;
  const delayedPct =
    project.totalActivities > 0
      ? Math.round((p6DelayedTotal / project.totalActivities) * 100)
      : 0;
  const selectedBucketTotal = selectedBucket
    ? project.floatBuckets?.find((b) => b.bucket === selectedBucket)?.count ??
      visibleDelayed.length
    : p6DelayedTotal;
  const tableTitle =
    selectedBucket === "Completed"
      ? "Completed Tasks"
      : selectedBucket === "1 to 30d" || selectedBucket === ">30d"
        ? "On-Track Tasks"
        : "Worst Delayed Tasks";

  // Milestone KPIs
  const msDone = allMilestones.filter((m) => m.msStatus === "COMPLETED").length;
  const msUpcoming = allMilestones.filter((m) => m.msStatus === "UPCOMING");
  const msOverdue = allMilestones.filter((m) => m.msStatus === "OVERDUE");
  const msDonePct =
    allMilestones.length > 0 ? Math.round((msDone / allMilestones.length) * 100) : 0;
  const nextMilestone = msUpcoming[0];
  const worstMsSlip = msOverdue.reduce(
    (min, m) => Math.min(min, m.varDays ?? 0),
    0
  );
  const msTagSummary = milestoneCategories.length
    ? milestoneCategories.slice(0, 4).join(" · ")
    : "Project gates";

  const team = getStaffForProject(project.contractNo);
  const matchedLead = selectedTask
    ? matchLeadForWbs(team, selectedTask.wbsName)
    : null;

  const openTaskModal = (task: P6ActivityDto) => {
    setSelectedTask(task);
    setMitigationNote("");
    setRiskSuccess(false);
    setRiskError(null);
  };

  const handleLogRisk = async () => {
    if (!selectedTask || !matchedLead) return;
    setLoggingRisk(true);
    setRiskError(null);
    try {
      const res = await fetch("/api/risks", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...actorHeaders() },
        body: JSON.stringify({
          projectId: project.id,
          title: `[${selectedTask.taskCode}] ${selectedTask.taskName.slice(0, 80)}`,
          category: "Schedule",
          severity: selectedTask.totalFloatDays < -150 ? "CRITICAL" : "HIGH",
          owner: matchedLead.name,
          mitigation:
            mitigationNote.trim() ||
            `Review constraint float (${selectedTask.totalFloatDays}d) and accelerate critical chain.`,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => null);
        setRiskError(d?.error || "Could not log note.");
        return;
      }
      setRiskSuccess(true);
      setMitigationNote("");
      triggerRefresh();
    } catch {
      setRiskError("Network error while logging risk.");
    } finally {
      setLoggingRisk(false);
    }
  };

  const hasLookaheadFilters =
    wbsFilter !== "ALL" ||
    lookaheadHorizon !== null ||
    lookaheadSearch.trim().length > 0;

  const scrollToId = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  return (
    <div className="space-y-4">
      <Tabs value={tab} onValueChange={changeTab} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/[0.07]">
          <TabsList className="w-auto max-w-full overflow-x-auto border-b-0">
            <TabsTrigger value="delays" className="gap-1.5 shrink-0">
              <span>Delays &amp; Float</span>
              <span className="hidden sm:inline font-mono text-[10.5px] text-zinc-500 tabular-nums">
                {p6DelayedTotal.toLocaleString("en-US")}
              </span>
            </TabsTrigger>
            <TabsTrigger value="lookahead" className="gap-1.5 shrink-0">
              <span>Lookahead &amp; Tasks</span>
              <span className="hidden sm:inline font-mono text-[10.5px] text-zinc-500 tabular-nums">
                {project.totalActivities.toLocaleString("en-US")}
              </span>
            </TabsTrigger>
            <TabsTrigger value="milestones" className="gap-1.5 shrink-0">
              <span>Milestones</span>
              <span className="hidden sm:inline font-mono text-[10.5px] text-zinc-500 tabular-nums">
                {allMilestones.length}
              </span>
            </TabsTrigger>
          </TabsList>

          <Button
            variant="outline"
            size="sm"
            asChild
            className="mb-1.5 h-8 shrink-0 rounded-lg px-3 text-xs"
          >
            <a href={`/api/export?type=critical&format=csv&projectId=${project.id}`}>
              Export CSV
            </a>
          </Button>
        </div>

        {/* ─────────────── TAB 1: DELAYS & FLOAT ─────────────── */}
        <TabsContent value="delays" className="space-y-4">
          <div
            style={{ "--stagger": 0 } as React.CSSProperties}
            className="stagger-item grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <button
              type="button"
              onClick={() => {
                setSortField("float");
                setSortDir("asc");
                if (selectedBucket === "1 to 30d" || selectedBucket === ">30d" || selectedBucket === "Completed") {
                  setSelectedBucket(null);
                }
                scrollToId("schedule-delays-table");
              }}
              className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <KpiTile
                interactive
                label="Schedule Delay"
                value={totalDelay > 0 ? `${totalDelay} Days` : "On Track"}
                subValue={totalDelay > 0 ? `Deepest -${worstFloatAbs}d` : "No slip"}
                sparkline={delaySpark.length >= 2 ? delaySpark : undefined}
                sparklineLabels={delaySparkLabels}
                tone={totalDelay > 0 ? "danger" : "success"}
                className="h-full"
              />
            </button>
            <Link
              href="/updates?tab=notes"
              className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <KpiTile
                interactive
                label="Approved EOT"
                value={`${eotDays} Days`}
                subValue={`${eotSharePct}% of slip`}
                tone="warning"
                className="h-full"
              />
            </Link>
            <button
              type="button"
              onClick={() => {
                setSelectedBucket((b) => (b === "<-150d" ? null : "<-150d"));
                scrollToId("schedule-delays-table");
              }}
              className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <KpiTile
                interactive
                active={selectedBucket === "<-150d"}
                label="Recovery Target"
                value={`${recoveryDays} Days`}
                subValue={`${recoverySharePct}% net`}
                tone={recoveryDays > 0 ? "danger" : "success"}
                className="h-full"
              />
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedBucket(null);
                setDelayWbsFilter("ALL");
                scrollToId("schedule-delays-table");
              }}
              className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <KpiTile
                interactive
                active={!selectedBucket && delayWbsFilter === "ALL"}
                label="Delayed Tasks"
                value={p6DelayedTotal.toLocaleString("en-US")}
                subValue={`${delayedPct}% of plan`}
                sparkline={bucketSpark.some((v) => v > 0) ? bucketSpark : undefined}
                sparklineLabels={bucketSparkLabels}
                sparklineFormatter={(v) => `${v.toLocaleString("en-US")} tasks`}
                tone="default"
                className="h-full"
              />
            </button>
          </div>

          <div
            style={{ "--stagger": 1 } as React.CSSProperties}
            className="stagger-item grid grid-cols-1 gap-4 xl:grid-cols-12"
          >
            <div className="xl:col-span-8 min-w-0">
              <FloatDistributionChart
                project={project}
                selectedBucket={selectedBucket}
                onSelectBucket={setSelectedBucket}
              />
            </div>
            <div className="xl:col-span-4 min-w-0 flex flex-col">
              <ScheduleHealthCard project={project} />
            </div>
          </div>

          <div style={{ "--stagger": 2 } as React.CSSProperties} className="stagger-item">
            <CollapsibleSection
              storageKey="schedule-top-wbs"
              title="Delayed Areas"
              summary={`${topDelayedAreas.length} areas`}
              headerRight={
                delayWbsFilter !== "ALL" ? (
                  <button
                    type="button"
                    onClick={() => setDelayWbsFilter("ALL")}
                    className="inline-flex h-7 items-center rounded-md px-2 text-xs font-medium text-zinc-300 hover:bg-white/[0.06] hover:text-[#fafafa] cursor-pointer"
                  >
                    Clear ×
                  </button>
                ) : undefined
              }
            >
              {topDelayedAreas.length === 0 ? (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  No delayed areas.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-px bg-white/[0.06] sm:grid-cols-2 xl:grid-cols-3">
                  {topDelayedAreas.map((area) => {
                    const active = delayWbsFilter === area.wbsName;
                    const barPct = Math.max(
                      8,
                      Math.min(
                        100,
                        (Math.abs(Math.min(0, area.worstFloat)) / worstFloatAbs) * 100
                      )
                    );
                    return (
                      <button
                        key={area.wbsName}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          setDelayWbsFilter(active ? "ALL" : area.wbsName)
                        }
                        className={cn(
                          "flex flex-col justify-between gap-2.5 p-4 text-left transition-colors duration-150 cursor-pointer",
                          active
                            ? "bg-white/[0.07]"
                            : "bg-[#111113] hover:bg-[#151518]"
                        )}
                      >
                        <div className="flex items-center justify-between gap-3 text-xs">
                          <span className="min-w-0 truncate font-medium text-[#fafafa]">
                            {area.wbsName}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] tabular-nums">
                            <span className="text-zinc-500">{area.count} · </span>
                            <span
                              className={cn(
                                "font-semibold",
                                floatSeverityText(area.worstFloat)
                              )}
                            >
                              {area.worstFloat}d
                            </span>
                          </span>
                        </div>
                        <div
                          className="h-[3px] w-full overflow-hidden rounded-full bg-white/[0.06]"
                          aria-hidden="true"
                        >
                          <div
                            className={cn(
                              "h-full rounded-full transition-[width] duration-300",
                              floatSeverityBar(area.worstFloat)
                            )}
                            style={{ width: `${barPct}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </CollapsibleSection>
          </div>

          <div id="schedule-delays-table" style={{ "--stagger": 3 } as React.CSSProperties} className="stagger-item scroll-mt-20">
            <CollapsibleSection
              storageKey="schedule-worst-tasks"
              title={tableTitle}
              summary={`${visibleDelayed.length} / ${selectedBucketTotal.toLocaleString("en-US")}`}
              badge={
                <span className="hidden sm:inline font-mono text-xs font-normal text-[#8e8e96] tabular-nums">
                  {visibleDelayed.length.toLocaleString("en-US")} / {selectedBucketTotal.toLocaleString("en-US")}
                </span>
              }
              headerRight={
                <div className="flex flex-wrap items-center gap-2">
                  {(selectedBucket || delayWbsFilter !== "ALL" || delaySearch.trim()) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedBucket(null);
                        setDelayWbsFilter("ALL");
                        setDelaySearch("");
                      }}
                      className="inline-flex h-8 items-center rounded-lg px-2.5 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/[0.06] hover:text-[#fafafa] cursor-pointer"
                    >
                      Clear ×
                    </button>
                  )}
                  <Select value={delayWbsFilter} onValueChange={setDelayWbsFilter}>
                    <SelectTrigger
                      className="h-8 w-[156px] text-xs"
                      aria-label="Filter delayed tasks by area"
                    >
                      <SelectValue placeholder="All Areas" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All Areas</SelectItem>
                      {wbsOptions.map((w) => (
                        <SelectItem key={w} value={w}>
                          {w}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <div className="relative w-full sm:w-44">
                    <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-400" />
                    <Input
                      value={delaySearch}
                      onChange={(e) => setDelaySearch(e.target.value)}
                      placeholder="Search..."
                      className="h-8 pl-8 text-xs"
                    />
                  </div>
                </div>
              }
            >
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[116px]">ID</TableHead>
                      <TableHead>Task</TableHead>
                      <TableHead className="w-[116px]">
                        <button
                          type="button"
                          onClick={() => toggleSort("progress")}
                          className="inline-flex items-center hover:text-zinc-200 cursor-pointer"
                        >
                          Progress
                          <SortIndicator active={sortField === "progress"} dir={sortDir} />
                        </button>
                      </TableHead>
                      <TableHead className="w-[116px]">
                        <button
                          type="button"
                          onClick={() => toggleSort("finish")}
                          className="inline-flex items-center hover:text-zinc-200 cursor-pointer"
                        >
                          Finish
                          <SortIndicator active={sortField === "finish"} dir={sortDir} />
                        </button>
                      </TableHead>
                      <TableHead className="w-[128px] text-right">
                        <button
                          type="button"
                          onClick={() => toggleSort("float")}
                          className="inline-flex items-center justify-end hover:text-zinc-200 cursor-pointer"
                        >
                          Float
                          <SortIndicator active={sortField === "float"} dir={sortDir} />
                        </button>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visibleDelayed.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={5}
                          className="py-8 text-center text-sm text-muted-foreground"
                        >
                          No tasks match.
                        </TableCell>
                      </TableRow>
                    ) : (
                      visibleDelayed.slice(0, visibleLimit).map((a) => {
                        const pct = Math.max(0, Math.min(100, a.physCompletePct || 0));
                        const sevRatio =
                          a.totalFloatDays < 0
                            ? Math.min(
                                100,
                                Math.max(
                                  8,
                                  (Math.abs(a.totalFloatDays) / worstFloatAbs) * 100
                                )
                              )
                            : 0;
                        return (
                          <TableRow
                            key={a.id}
                            tabIndex={0}
                            role="button"
                            onClick={() => openTaskModal(a)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                openTaskModal(a);
                              }
                            }}
                            className="group cursor-pointer transition-colors hover:bg-white/[0.03] focus:outline-none focus:bg-white/[0.04]"
                          >
                            <TableCell className="font-mono text-xs whitespace-nowrap text-zinc-300">
                              {a.taskCode}
                            </TableCell>
                            <TableCell className="max-w-[480px]">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="truncate font-medium text-[#fafafa]">
                                  {a.taskName}
                                </span>
                                <span
                                  aria-hidden="true"
                                  className="text-[11px] text-zinc-500 opacity-0 transition-opacity group-hover:opacity-100 shrink-0"
                                >
                                  ↗
                                </span>
                              </div>
                              <div className="truncate text-[11px] text-zinc-500">
                                {a.wbsName || "General"}
                              </div>
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-2">
                                <div
                                  className="h-1.5 w-[48px] shrink-0 overflow-hidden rounded-full bg-white/[0.06]"
                                  aria-hidden="true"
                                >
                                  <div
                                    className={cn(
                                      "h-full rounded-full",
                                      pct >= 100
                                        ? "bg-[#34d399]"
                                        : pct > 0
                                          ? "bg-[#fbbf24]"
                                          : "bg-zinc-600"
                                    )}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <span className="font-mono text-[11px] text-zinc-400 tabular-nums w-8">
                                  {fmtPct(pct, 0)}
                                </span>
                              </div>
                            </TableCell>
                            <TableCell className="font-mono text-xs tabular-nums text-zinc-200 whitespace-nowrap">
                              {a.plannedFinish || "—"}
                            </TableCell>
                            <TableCell className="text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-2.5">
                                {a.totalFloatDays < 0 && (
                                  <div
                                    className="hidden sm:block h-1 w-12 overflow-hidden rounded-full bg-white/[0.06]"
                                    aria-hidden="true"
                                  >
                                    <div
                                      className={cn(
                                        "h-full rounded-full",
                                        floatSeverityBar(a.totalFloatDays)
                                      )}
                                      style={{ width: `${sevRatio}%` }}
                                    />
                                  </div>
                                )}
                                <span
                                  className={cn(
                                    "w-12 text-right font-mono text-xs font-semibold tabular-nums",
                                    floatSeverityText(a.totalFloatDays)
                                  )}
                                >
                                  {a.totalFloatDays > 0 ? `+${a.totalFloatDays}d` : `${a.totalFloatDays}d`}
                                </span>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
              {visibleDelayed.length > visibleLimit && (
                <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] px-5 py-3 text-xs text-[#a1a1aa]">
                  <span className="font-mono tabular-nums">
                    {Math.min(visibleLimit, visibleDelayed.length).toLocaleString("en-US")} of{" "}
                    {visibleDelayed.length.toLocaleString("en-US")}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setDelayLimitState({
                        key: delayFilterKey,
                        limit: visibleLimit + 20,
                      })
                    }
                    className="h-7 rounded-lg px-3 text-xs"
                  >
                    Show more
                  </Button>
                </div>
              )}
            </CollapsibleSection>
          </div>
        </TabsContent>

        {/* ─────────────── TAB 2: LOOKAHEAD & TASKS ─────────────── */}
        <TabsContent value="lookahead" className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <button
              type="button"
              onClick={() => {
                setActivityMode("2W");
                setLookaheadHorizon(null);
                scrollToId("schedule-lookahead-table");
              }}
              className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <KpiTile
                interactive
                active={activityMode === "2W" && !lookaheadHorizon}
                label="Next 2 Weeks"
                value={lookaheadStats.next2w.toLocaleString("en-US")}
                subValue={`${lookaheadStats.next2wCrit.toLocaleString("en-US")} critical`}
                tone={lookaheadStats.next2wCrit > 0 ? "danger" : "success"}
                className="h-full"
              />
            </button>
            <button
              type="button"
              onClick={() => {
                setActivityMode("4W");
                setLookaheadHorizon(null);
                scrollToId("schedule-lookahead-table");
              }}
              className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <KpiTile
                interactive
                active={activityMode === "4W" && !lookaheadHorizon}
                label="Next 4 Weeks"
                value={lookaheadStats.next4w.toLocaleString("en-US")}
                subValue={`${lookaheadStats.next4wAreas} areas`}
                tone="warning"
                className="h-full"
              />
            </button>
            <button
              type="button"
              onClick={() => {
                setActivityMode("ALL");
                setLookaheadHorizon((h) => (h === "active" ? null : "active"));
                scrollToId("schedule-lookahead-table");
              }}
              className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <KpiTile
                interactive
                active={lookaheadHorizon === "active"}
                label="In Progress"
                value={lookaheadStats.inProgCount.toLocaleString("en-US")}
                subValue={`${lookaheadStats.inProgAvgPct}% avg`}
                tone="primary"
                className="h-full"
              />
            </button>
            <button
              type="button"
              onClick={() => {
                setActivityMode("CRITICAL");
                setLookaheadHorizon(null);
                scrollToId("schedule-lookahead-table");
              }}
              className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <KpiTile
                interactive
                active={activityMode === "CRITICAL" && !lookaheadHorizon}
                label="Critical Path"
                value={p6DelayedTotal.toLocaleString("en-US")}
                subValue={`${delayedPct}% of plan`}
                tone="danger"
                className="h-full"
              />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <div className="xl:col-span-8 min-w-0">
              <LookaheadWorkloadChart
                activities={lookaheadWindowBase}
                dataDate={project.dataDate}
                selectedHorizon={lookaheadHorizon}
                onSelectHorizon={setLookaheadHorizon}
              />
            </div>
            <div className="xl:col-span-4 min-w-0">
              <LookaheadWbsRail
                activities={lookaheadWindowBase}
                selectedWbs={wbsFilter}
                onSelectWbs={setWbsFilter}
              />
            </div>
          </div>

          <div id="schedule-lookahead-table" className="scroll-mt-20">
          <CollapsibleSection
            storageKey="schedule-lookahead"
            title="Lookahead Tasks"
            summary={`${filteredActivities.length} tasks`}
            headerRight={
              <div className="flex h-[28px] items-center gap-0.5 rounded-lg border border-white/[0.08] bg-[#0c0c0e] p-[3px] shrink-0">
                {(["TABLE", "TIMELINE"] as const).map((view) => (
                  <button
                    key={view}
                    type="button"
                    aria-pressed={lookaheadView === view}
                    onClick={() => setLookaheadView(view)}
                    className={cn(
                      "h-full rounded-[5px] px-2.5 text-[11px] font-medium transition-all duration-150 cursor-pointer",
                      lookaheadView === view
                        ? "bg-[#1e1e22] text-[#fafafa] shadow-[0_1px_2px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.09)]"
                        : "text-[#8e8e96] hover:text-zinc-200"
                    )}
                  >
                    {view === "TABLE" ? "Table" : "Timeline"}
                  </button>
                ))}
              </div>
            }
          >
            <div className="border-b border-white/[0.06] px-5 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex flex-wrap items-center gap-0.5 rounded-lg border border-white/[0.08] bg-[#0c0c0e] p-0.5">
                    {[
                      { value: "CRITICAL" as const, label: "Critical Path (≤ 0d)" },
                      { value: "2W" as const, label: "2-Week Lookahead" },
                      { value: "4W" as const, label: "4-Week Lookahead" },
                      { value: "ALL" as const, label: "All Extracted" },
                    ].map((mode) => (
                      <button
                        key={mode.value}
                        type="button"
                        aria-pressed={activityMode === mode.value}
                        onClick={() => setActivityMode(mode.value)}
                        className={cn(
                          "h-7 rounded-[6px] px-3 text-xs font-medium transition-all duration-150 cursor-pointer whitespace-nowrap",
                          activityMode === mode.value
                            ? "bg-[#1e1e22] text-[#fafafa] shadow-[0_1px_2px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.09)]"
                            : "text-[#8e8e96] hover:text-zinc-200"
                        )}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>
                  <Select value={wbsFilter} onValueChange={setWbsFilter}>
                    <SelectTrigger className="h-8 w-[168px] text-xs">
                      <SelectValue placeholder="All Areas" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All Areas</SelectItem>
                      {wbsOptions.map((w) => (
                        <SelectItem key={w} value={w}>
                          {w}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {hasLookaheadFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        setWbsFilter("ALL");
                        setLookaheadHorizon(null);
                        setLookaheadSearch("");
                      }}
                      className="inline-flex h-8 items-center rounded-lg px-2.5 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/[0.06] hover:text-[#fafafa] cursor-pointer"
                    >
                      Clear ×
                    </button>
                  )}
                  <div className="relative w-full sm:w-44">
                    <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-400" />
                    <Input
                      value={lookaheadSearch}
                      onChange={(e) => setLookaheadSearch(e.target.value)}
                      placeholder="Search..."
                      className="h-8 pl-8 text-xs"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              {lookaheadView === "TABLE" ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[112px]">ID</TableHead>
                      <TableHead>Task</TableHead>
                      <TableHead className="w-[116px]">Status</TableHead>
                      <TableHead className="w-[104px]">Start</TableHead>
                      <TableHead className="w-[104px]">Finish</TableHead>
                      <TableHead className="w-[104px]">Progress</TableHead>
                      <TableHead className="w-[82px] text-right">Float</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredActivities.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                          No tasks match.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredActivities.slice(0, lookaheadLimit).map((a) => {
                        const pct = Math.max(0, Math.min(100, a.physCompletePct || 0));
                        return (
                          <TableRow
                            key={a.id}
                            tabIndex={0}
                            role="button"
                            onClick={() => openTaskModal(a)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                openTaskModal(a);
                              }
                            }}
                            className="group cursor-pointer transition-colors hover:bg-white/[0.03] focus:outline-none focus:bg-white/[0.04]"
                          >
                            <TableCell className="font-mono text-xs text-zinc-300 whitespace-nowrap">
                              {a.taskCode}
                            </TableCell>
                            <TableCell className="max-w-[320px]">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="truncate font-medium text-[#fafafa]">
                                  {a.taskName}
                                </span>
                                <span
                                  aria-hidden="true"
                                  className="text-[11px] text-zinc-500 opacity-0 transition-opacity group-hover:opacity-100 shrink-0"
                                >
                                  ↗
                                </span>
                              </div>
                              <div className="truncate text-[11px] text-zinc-500">
                                {a.wbsName || "General"}
                              </div>
                            </TableCell>
                            <TableCell>
                              <StatusPill status={a.statusCode} />
                            </TableCell>
                            <TableCell className="font-mono text-xs tabular-nums text-zinc-300 whitespace-nowrap">
                              {a.plannedStart || "—"}
                            </TableCell>
                            <TableCell className="font-mono text-xs tabular-nums text-zinc-200 whitespace-nowrap">
                              {a.plannedFinish || "—"}
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-2">
                                <div className="h-1.5 w-[44px] shrink-0 overflow-hidden rounded-full bg-white/[0.06]">
                                  <div
                                    className={cn(
                                      "h-full rounded-full",
                                      pct >= 100
                                        ? "bg-[#34d399]"
                                        : pct > 0
                                          ? "bg-[#fbbf24]"
                                          : "bg-zinc-600"
                                    )}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <span className="font-mono text-[11px] text-zinc-400 tabular-nums w-8">
                                  {fmtPct(pct, 0)}
                                </span>
                              </div>
                            </TableCell>
                            <TableCell
                              className={cn(
                                "text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap",
                                floatSeverityText(a.totalFloatDays)
                              )}
                            >
                              {a.totalFloatDays > 0 ? `+${a.totalFloatDays}d` : `${a.totalFloatDays}d`}
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[260px]">Task</TableHead>
                      <TableHead className="w-[100px]">Dates</TableHead>
                      <TableHead className="min-w-[260px]">Span</TableHead>
                      <TableHead className="w-[82px] text-right">Float</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredActivities.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                          No tasks match.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredActivities.slice(0, lookaheadLimit).map((a) => {
                        const sRaw = a.plannedStart
                          ? new Date(`${a.plannedStart}T00:00:00Z`).getTime()
                          : timelineBounds.minT;
                        const eRaw = a.plannedFinish
                          ? new Date(`${a.plannedFinish}T00:00:00Z`).getTime()
                          : sRaw + 5 * 86400000;
                        const sClamped = Math.max(timelineBounds.minT, Math.min(timelineBounds.maxT, sRaw));
                        const eClamped = Math.max(sClamped, Math.min(timelineBounds.maxT, eRaw));
                        const leftPct = ((sClamped - timelineBounds.minT) / timelineBounds.span) * 100;
                        const widthPct = Math.max(
                          2.2,
                          ((eClamped - sClamped) / timelineBounds.span) * 100
                        );
                        const isCrit = a.totalFloatDays <= 0 || a.isCritical;
                        return (
                          <TableRow
                            key={a.id}
                            tabIndex={0}
                            role="button"
                            onClick={() => openTaskModal(a)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                openTaskModal(a);
                              }
                            }}
                            className="group cursor-pointer transition-colors hover:bg-white/[0.03] focus:outline-none focus:bg-white/[0.04]"
                          >
                            <TableCell className="max-w-[260px]">
                              <div className="truncate text-xs font-medium text-[#fafafa]">
                                {a.taskName}
                              </div>
                              <div className="truncate font-mono text-[10.5px] text-zinc-500">
                                {a.taskCode}
                              </div>
                            </TableCell>
                            <TableCell className="whitespace-nowrap font-mono text-[10.5px] text-zinc-400 tabular-nums">
                              <div>{a.plannedStart || "—"}</div>
                              <div className="text-zinc-500">{a.plannedFinish || "—"}</div>
                            </TableCell>
                            <TableCell>
                              <div className="relative h-5 w-full rounded-md bg-white/[0.03]">
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute top-0 bottom-0 w-px bg-white/30"
                                  style={{ left: `${timelineBounds.cutOffPct}%` }}
                                />
                                <div
                                  className={cn(
                                    "absolute top-1.5 h-2 rounded-full transition-opacity group-hover:opacity-100",
                                    isCrit ? "bg-[#e07a88]/85" : "bg-[#34d399]/80"
                                  )}
                                  style={{
                                    left: `${leftPct}%`,
                                    width: `${Math.min(100 - leftPct, widthPct)}%`,
                                  }}
                                />
                              </div>
                            </TableCell>
                            <TableCell
                              className={cn(
                                "text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap",
                                floatSeverityText(a.totalFloatDays)
                              )}
                            >
                              {a.totalFloatDays > 0 ? `+${a.totalFloatDays}d` : `${a.totalFloatDays}d`}
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              )}
            </div>

            {filteredActivities.length > lookaheadLimit && (
              <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] px-5 py-3 text-xs text-[#a1a1aa]">
                <span className="font-mono tabular-nums">
                  {Math.min(lookaheadLimit, filteredActivities.length).toLocaleString("en-US")} of{" "}
                  {filteredActivities.length.toLocaleString("en-US")}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setLookaheadLimitState({
                      key: lookaheadFilterKey,
                      limit: lookaheadLimit + 20,
                    })
                  }
                  className="h-7 rounded-lg px-3 text-xs"
                >
                  Show more
                </Button>
              </div>
            )}
          </CollapsibleSection>
          </div>
        </TabsContent>

        {/* ─────────────── TAB 3: MILESTONES ─────────────── */}
        <TabsContent value="milestones" className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <button
              type="button"
              onClick={() => {
                setMilestoneFilter("ALL");
                setMilestoneCategory("ALL");
                setMilestoneSearch("");
                scrollToId("schedule-milestones-table");
              }}
              className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <KpiTile
                interactive
                active={milestoneFilter === "ALL" && milestoneCategory === "ALL" && !milestoneSearch.trim()}
                label="Milestones"
                value={String(allMilestones.length)}
                subValue={msTagSummary}
                tone="primary"
                className="h-full"
              />
            </button>
            <button
              type="button"
              onClick={() => {
                setMilestoneFilter((f) => (f === "COMPLETED" ? "ALL" : "COMPLETED"));
                scrollToId("schedule-milestones-table");
              }}
              className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <KpiTile
                interactive
                active={milestoneFilter === "COMPLETED"}
                label="Completed"
                value={String(msDone)}
                subValue={`${msDonePct}% done`}
                tone="success"
                className="h-full"
              />
            </button>
            <button
              type="button"
              onClick={() => {
                setMilestoneFilter((f) => (f === "UPCOMING" ? "ALL" : "UPCOMING"));
                scrollToId("schedule-milestones-table");
              }}
              className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <KpiTile
                interactive
                active={milestoneFilter === "UPCOMING"}
                label="Upcoming"
                value={String(msUpcoming.length)}
                subValue={nextMilestone ? `Next ${nextMilestone.plannedFinish}` : "None"}
                tone="warning"
                className="h-full"
              />
            </button>
            <button
              type="button"
              onClick={() => {
                setMilestoneFilter((f) => (f === "OVERDUE" ? "ALL" : "OVERDUE"));
                scrollToId("schedule-milestones-table");
              }}
              className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <KpiTile
                interactive
                active={milestoneFilter === "OVERDUE"}
                label="Overdue"
                value={String(msOverdue.length)}
                subValue={msOverdue.length > 0 ? `${worstMsSlip}d worst` : "On track"}
                tone={msOverdue.length > 0 ? "danger" : "success"}
                className="h-full"
              />
            </button>
          </div>

          <ContractualGateTrack project={project} milestones={allMilestones} />

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <div className="xl:col-span-8 min-w-0">
              <MilestoneBurnupChart
                milestones={allMilestones}
                dataDate={project.dataDate}
              />
            </div>
            <div className="xl:col-span-4 min-w-0">
              <MilestoneWatchlist
                milestones={allMilestones}
                onSelectMilestone={openTaskModal}
              />
            </div>
          </div>

          <div id="schedule-milestones-table" className="scroll-mt-20">
          <CollapsibleSection
            storageKey="schedule-milestones"
            title="Milestone Tracker"
            summary={`${milestones.length} gates`}
            headerRight={
              <div className="flex flex-wrap items-center gap-2">
                {milestoneCategories.length > 0 && (
                  <Select value={milestoneCategory} onValueChange={setMilestoneCategory}>
                    <SelectTrigger className="h-8 w-[108px] text-xs" aria-label="Filter milestones by tag">
                      <SelectValue placeholder="All Tags" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All Tags</SelectItem>
                      {milestoneCategories.map((cat) => (
                        <SelectItem key={cat} value={cat}>
                          {cat}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                <div className="relative w-full sm:w-40">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-400" />
                  <Input
                    value={milestoneSearch}
                    onChange={(e) => setMilestoneSearch(e.target.value)}
                    placeholder="Search..."
                    className="h-8 pl-8 text-xs"
                  />
                </div>
                <div className="inline-flex flex-wrap items-center gap-0.5 rounded-lg border border-white/[0.08] bg-[#0c0c0e] p-0.5">
                  {MILESTONE_FILTERS.map((st) => (
                    <button
                      key={st.value}
                      type="button"
                      aria-pressed={milestoneFilter === st.value}
                      onClick={() => setMilestoneFilter(st.value)}
                      className={cn(
                        "h-7 rounded-[6px] px-2.5 text-xs font-medium transition-all duration-150 cursor-pointer whitespace-nowrap",
                        milestoneFilter === st.value
                          ? "bg-[#1e1e22] text-[#fafafa] shadow-[0_1px_2px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.09)]"
                          : "text-[#8e8e96] hover:text-zinc-200"
                      )}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>
            }
          >
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[116px]">Code</TableHead>
                    <TableHead>Milestone</TableHead>
                    <TableHead className="w-[90px]">Tag</TableHead>
                    <TableHead className="w-[120px]">Status</TableHead>
                    <TableHead className="w-[108px]">Planned</TableHead>
                    <TableHead className="w-[108px]">Actual</TableHead>
                    <TableHead className="w-[84px] text-right">Var.</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {milestones.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                        No milestones match.
                      </TableCell>
                    </TableRow>
                  ) : (
                    milestones.map((m) => {
                      const varVal = m.varDays;
                      const varLabel =
                        varVal === null
                          ? "—"
                          : varVal > 0
                            ? `+${varVal}d`
                            : `${varVal}d`;
                      const varTone =
                        varVal === null
                          ? "text-zinc-400"
                          : varVal < 0
                            ? "text-[#f0a3ad]"
                            : "text-[#34d399]";
                      return (
                        <TableRow
                          key={m.id}
                          tabIndex={0}
                          role="button"
                          onClick={() => openTaskModal(m)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              openTaskModal(m);
                            }
                          }}
                          className="group cursor-pointer transition-colors hover:bg-white/[0.03] focus:outline-none focus:bg-white/[0.04]"
                        >
                          <TableCell className="font-mono text-xs text-zinc-300 whitespace-nowrap">
                            {m.taskCode}
                          </TableCell>
                          <TableCell className="font-medium text-[#fafafa]">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="truncate">{m.taskName}</span>
                              <span
                                aria-hidden="true"
                                className="text-[11px] text-zinc-500 opacity-0 transition-opacity group-hover:opacity-100 shrink-0"
                              >
                                ↗
                              </span>
                            </div>
                          </TableCell>
                          <TableCell>
                            {m.milestoneCategory ? (
                              <Badge variant="outline">{m.milestoneCategory}</Badge>
                            ) : (
                              "—"
                            )}
                          </TableCell>
                          <TableCell>
                            <StatusPill status={m.msStatus} />
                          </TableCell>
                          <TableCell className="font-mono text-xs tabular-nums text-zinc-200 whitespace-nowrap">
                            {m.plannedFinish || "—"}
                          </TableCell>
                          <TableCell className="font-mono text-xs tabular-nums text-zinc-300 whitespace-nowrap">
                            {m.actualFinish || "—"}
                          </TableCell>
                          <TableCell
                            className={cn(
                              "text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap",
                              varTone
                            )}
                          >
                            {varLabel}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </CollapsibleSection>
          </div>
        </TabsContent>
      </Tabs>

      {/* Shared Activity / Milestone Inspector Dialog */}
      <Dialog
        open={Boolean(selectedTask)}
        onOpenChange={(open) => {
          if (!open) setSelectedTask(null);
        }}
      >
        <DialogContent className="max-w-lg border-white/[0.1] bg-[#121215]">
          {selectedTask && matchedLead && (
            <>
              <DialogHeader className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 pr-6">
                  <span className="rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 font-mono text-[11px] text-zinc-200">
                    {selectedTask.taskCode}
                  </span>
                  {selectedTask.isMilestone && (
                    <Badge variant="outline">
                      {selectedTask.milestoneCategory || "Milestone"}
                    </Badge>
                  )}
                  <StatusPill status={selectedTask.statusCode} />
                </div>
                <DialogTitle className="text-[16px] font-semibold leading-snug text-[#fafafa]">
                  {selectedTask.taskName}
                </DialogTitle>
                <div className="text-xs text-[#a1a1aa]">
                  {selectedTask.wbsName || "General"}
                </div>
              </DialogHeader>

              <div className="space-y-4">
                <div className="grid grid-cols-3 divide-x divide-white/[0.07] rounded-xl border border-white/[0.07] bg-white/[0.02] py-3 text-center">
                  <div className="px-2">
                    <div className="text-[10.5px] font-medium text-[#a1a1aa]">Float</div>
                    <div
                      className={cn(
                        "mt-0.5 font-mono text-base font-semibold tabular-nums",
                        floatSeverityText(selectedTask.totalFloatDays)
                      )}
                    >
                      {selectedTask.totalFloatDays > 0
                        ? `+${selectedTask.totalFloatDays}d`
                        : `${selectedTask.totalFloatDays}d`}
                    </div>
                  </div>
                  <div className="px-2">
                    <div className="text-[10.5px] font-medium text-[#a1a1aa]">Progress</div>
                    <div className="mt-0.5 font-mono text-base font-semibold text-[#fafafa] tabular-nums">
                      {fmtPct(selectedTask.physCompletePct || 0, 0)}
                    </div>
                  </div>
                  <div className="px-2">
                    <div className="text-[10.5px] font-medium text-[#a1a1aa]">
                      {selectedTask.actualFinish ? "Actual" : "Finish"}
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-semibold text-[#fafafa] tabular-nums">
                      {selectedTask.actualFinish || selectedTask.plannedFinish || "—"}
                    </div>
                    {selectedTask.remainDurationDays > 0 && !selectedTask.actualFinish && (
                      <div className="mt-0.5 font-mono text-[10px] text-zinc-500 tabular-nums">
                        {selectedTask.remainDurationDays}d rem
                      </div>
                    )}
                  </div>
                </div>

                {selectedTask.totalFloatDays < 0 &&
                  Math.abs(selectedTask.totalFloatDays) > totalDelay && (
                    <p className="text-xs text-[#a1a1aa]">
                      Intermediate constraint float; contract slip is{" "}
                      <span className="font-mono text-zinc-200">-{totalDelay}d</span>.
                    </p>
                  )}

                <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <UserAvatar name={matchedLead.name} size="sm" />
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-semibold text-[#fafafa]">
                        {matchedLead.name}
                      </div>
                      <div className="truncate text-[11.5px] text-[#a1a1aa]">
                        {matchedLead.title}
                      </div>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    asChild
                    className="h-8 shrink-0 rounded-lg px-3 text-xs"
                  >
                    <a
                      href={`mailto:${matchedLead.email}?subject=${encodeURIComponent(
                        `[CN ${project.contractNo}] ${selectedTask.taskCode} (${selectedTask.totalFloatDays}d float)`
                      )}&body=${encodeURIComponent(
                        `Hi ${matchedLead.name},\n\nFollowing up on P6 ${selectedTask.isMilestone ? "milestone" : "activity"} ${selectedTask.taskCode}: ${selectedTask.taskName}\nWBS: ${selectedTask.wbsName}\nTarget Finish: ${selectedTask.plannedFinish || "TBD"}\nCurrent Float: ${selectedTask.totalFloatDays}d | Progress: ${fmtPct(selectedTask.physCompletePct || 0, 0)}\n\nPlease share the latest recovery plan.\n`
                      )}`}
                    >
                      Email ↗
                    </a>
                  </Button>
                </div>

                {canManageEntities && (
                  <div className="space-y-2 border-t border-white/[0.07] pt-3">
                    <label
                      htmlFor="task-recovery-note"
                      className="block text-xs font-medium text-zinc-200"
                    >
                      Recovery Note
                    </label>
                    <Input
                      id="task-recovery-note"
                      value={mitigationNote}
                      onChange={(e) => setMitigationNote(e.target.value)}
                      placeholder="Add recovery step or EOT note..."
                      className="h-9 text-xs"
                    />
                    {riskError && (
                      <div className="text-xs text-[#f0a3ad]">{riskError}</div>
                    )}
                    {riskSuccess && (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
                        <span>Logged to Risks.</span>
                        <Link
                          href="/updates?tab=notes"
                          className="font-semibold underline underline-offset-2"
                        >
                          View →
                        </Link>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <DialogFooter className="gap-2 sm:gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedTask(null)}
                  className="h-8 rounded-lg px-3 text-xs"
                >
                  Close
                </Button>
                {canManageEntities && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={loggingRisk}
                    onClick={handleLogRisk}
                    className="h-8 rounded-lg px-3.5 text-xs"
                  >
                    {loggingRisk ? "Logging…" : "Log Risk"}
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function SchedulePage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-muted-foreground">
          Loading...
        </div>
      }
    >
      <ScheduleContent />
    </Suspense>
  );
}
