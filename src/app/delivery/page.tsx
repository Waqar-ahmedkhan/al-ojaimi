"use client";
import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowDown, ArrowUp, Search } from "lucide-react";
import { useRole } from "@/context/RoleContext";
import { Badge } from "@/components/ui/badge";
import { CollapsibleSection } from "@/components/ui/CollapsibleSection";
import { KpiTile } from "@/components/ui/KpiTile";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatusPill } from "@/components/ui/Badges";
import { StaffDirectoryList } from "@/components/staff/StaffDirectoryList";
import { DottedPhaseBars } from "@/components/charts/IngotVisuals";
import { DeliveryReadinessCard } from "@/components/charts/DeliveryVisuals";
import { getStaffForProject } from "@/lib/staff";
import { cn } from "@/lib/utils";
import { fmtPct, fmtSAR } from "@/lib/evm";
import { fetchProjectDetail, getCachedProject } from "@/lib/projectCache";
import type { ProjectDetailDto } from "@/types/pms";

type DeliveryTab = "engineering" | "materials" | "outage" | "wbs";
type WbsSortField = "budget" | "progress" | "variance" | "critical";

function isDeliveryTab(v: string | null): v is DeliveryTab {
  return v === "engineering" || v === "materials" || v === "outage" || v === "wbs";
}

function formatWbsName(raw: string): string {
  const s = (raw || "").trim();
  if (s.length > 3 && s === s.toUpperCase() && /[A-Z]/.test(s)) {
    return s
      .toLowerCase()
      .replace(/\b([a-z])/g, (m) => m.toUpperCase());
  }
  return s;
}

function SortIcon({ active, dir }: { active: boolean; dir: "asc" | "desc" }) {
  if (!active) return null;
  return dir === "asc" ? (
    <ArrowUp className="inline h-3 w-3 ml-1 text-zinc-300" />
  ) : (
    <ArrowDown className="inline h-3 w-3 ml-1 text-zinc-300" />
  );
}

function DeliveryContent() {
  const searchParams = useSearchParams();
  const { actorHeaders, canManageEntities, activeProjectId, refreshKey } = useRole();
  const targetId = activeProjectId || "4400022064";
  const projectKey = `${targetId}:${refreshKey}`;

  const [projectState, setProjectState] = useState<{
    key: string;
    data: ProjectDetailDto | null;
  }>(() => ({
    key: projectKey,
    data: getCachedProject(targetId, refreshKey),
  }));

  const [tabState, setTabState] = useState<{ param: string | null; value: DeliveryTab }>(() => {
    const t = searchParams.get("tab");
    return { param: t, value: isDeliveryTab(t) ? t : "engineering" };
  });

  const urlTabParam = searchParams.get("tab");
  const tab: DeliveryTab =
    urlTabParam === tabState.param
      ? tabState.value
      : isDeliveryTab(urlTabParam)
        ? urlTabParam
        : tabState.value;

  // Filters
  const [engSearch, setEngSearch] = useState("");
  const [engFilter, setEngFilter] = useState<"ALL" | "APPROVED" | "IN_REVIEW" | "OVERDUE">("ALL");
  const [matSearch, setMatSearch] = useState("");
  const [matFilter, setMatFilter] = useState<"ALL" | "READY" | "ACTIVE" | "DELAYED">("ALL");
  const [outageSearch, setOutageSearch] = useState("");
  const [outageFilter, setOutageFilter] = useState<"ALL" | "PASSED" | "IN_PROGRESS" | "PENDING">("ALL");
  const [wbsSearch, setWbsSearch] = useState("");
  const [wbsSortField, setWbsSortField] = useState<WbsSortField>("budget");
  const [wbsSortDir, setWbsSortDir] = useState<"asc" | "desc">("desc");

  const project =
    projectState.key === projectKey
      ? projectState.data
      : getCachedProject(targetId, refreshKey);
  const loading = !project;

  useEffect(() => {
    let cancelled = false;
    fetchProjectDetail(targetId, refreshKey, true)
      .then((p) => {
        if (!cancelled && p) {
          setProjectState({ key: `${targetId}:${refreshKey}`, data: p });
        }
      })
      .catch(() => {
        // Retain cached data on transient error
      });
    return () => {
      cancelled = true;
    };
  }, [targetId, refreshKey]);

  // Always bring selected tab content into view when switching from laptop sidebar
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [urlTabParam]);

  const changeTab = (next: string) => {
    if (isDeliveryTab(next)) {
      setTabState({ param: next, value: next });
      const url = new URL(window.location.href);
      url.searchParams.set("tab", next);
      window.history.replaceState(null, "", url.pathname + url.search);
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  };

  const handleSelectWbsArea = (areaName: string) => {
    setWbsSearch(areaName);
    changeTab("wbs");
  };

  const scrollToId = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  const toggleWbsSort = (field: WbsSortField) => {
    if (wbsSortField === field) {
      setWbsSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setWbsSortField(field);
      setWbsSortDir(field === "variance" ? "asc" : "desc");
    }
  };

  const updateStatus = async (
    endpoint: "engineering" | "procurement" | "commissioning",
    id: string,
    status: string
  ) => {
    const res = await fetch(`/api/${endpoint}/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...actorHeaders() },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      const updated = await fetchProjectDetail(targetId, refreshKey, true);
      if (updated) {
        setProjectState({ key: projectKey, data: updated });
      }
    }
  };

  const engDocs = useMemo(() => project?.engineeringDocs ?? [], [project?.engineeringDocs]);
  const procItems = useMemo(() => project?.procurementItems ?? [], [project?.procurementItems]);
  const commTests = useMemo(() => project?.commissioningTests ?? [], [project?.commissioningTests]);
  const wbsNodes = useMemo(() => project?.wbsNodes ?? [], [project?.wbsNodes]);

  const filteredEng = useMemo(() => {
    const q = engSearch.trim().toLowerCase();
    return engDocs.filter((d) => {
      if (engFilter !== "ALL" && d.status !== engFilter) return false;
      if (
        q &&
        !d.docCode.toLowerCase().includes(q) &&
        !d.title.toLowerCase().includes(q) &&
        !(d.owner || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [engDocs, engFilter, engSearch]);

  const filteredProc = useMemo(() => {
    const q = matSearch.trim().toLowerCase();
    return procItems.filter((m) => {
      if (matFilter === "READY" && m.status !== "FAT_PASSED" && m.status !== "DELIVERED") return false;
      if (matFilter === "ACTIVE" && (m.status !== "PO_ISSUED" && m.status !== "MANUFACTURING" || m.varianceDays < 0)) return false;
      if (matFilter === "DELAYED" && m.status !== "DELAYED" && m.varianceDays >= 0) return false;
      if (
        q &&
        !m.itemCode.toLowerCase().includes(q) &&
        !m.name.toLowerCase().includes(q) &&
        !(m.vendor || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [procItems, matFilter, matSearch]);

  const filteredComm = useMemo(() => {
    const q = outageSearch.trim().toLowerCase();
    return commTests.filter((t) => {
      if (outageFilter !== "ALL" && t.status !== outageFilter) return false;
      if (
        q &&
        !t.testCode.toLowerCase().includes(q) &&
        !t.title.toLowerCase().includes(q) &&
        !(t.engineer || "").toLowerCase().includes(q) &&
        !(t.milestoneTag || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [commTests, outageFilter, outageSearch]);

  const filteredWbs = useMemo(() => {
    const q = wbsSearch.trim().toLowerCase();
    const list = !q
      ? wbsNodes
      : wbsNodes.filter(
          (w) =>
            w.code.toLowerCase().includes(q) ||
            w.name.toLowerCase().includes(q)
        );
    const dir = wbsSortDir === "asc" ? 1 : -1;
    return [...list].sort((a, b) => {
      if (wbsSortField === "progress") return (a.actualPct - b.actualPct) * dir;
      if (wbsSortField === "variance") {
        return ((a.actualPct - a.plannedPct) - (b.actualPct - b.plannedPct)) * dir;
      }
      if (wbsSortField === "critical") return (a.criticalCount - b.criticalCount) * dir;
      return (a.budget - b.budget) * dir;
    });
  }, [wbsNodes, wbsSearch, wbsSortField, wbsSortDir]);

  const wbsTotals = useMemo(() => {
    const tasks = filteredWbs.reduce((s, w) => s + w.activityCount, 0);
    const critical = filteredWbs.reduce((s, w) => s + w.criticalCount, 0);
    const budget = filteredWbs.reduce((s, w) => s + w.budget, 0);
    const earned = filteredWbs.reduce((s, w) => s + w.earned, 0);
    const plannedWeighted = budget > 0
      ? filteredWbs.reduce((s, w) => s + w.plannedPct * w.budget, 0) / budget
      : filteredWbs.length > 0
        ? filteredWbs.reduce((s, w) => s + w.plannedPct, 0) / filteredWbs.length
        : 0;
    const actualWeighted = budget > 0
      ? (earned / budget) * 100
      : filteredWbs.length > 0
        ? filteredWbs.reduce((s, w) => s + w.actualPct, 0) / filteredWbs.length
        : 0;
    return { tasks, critical, budget, earned, plannedWeighted, actualWeighted };
  }, [filteredWbs]);

  if (loading || !project) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-80 rounded-md" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[118px] rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    );
  }

  const engApproved = engDocs.filter((d) => d.status === "APPROVED").length;
  const engInReview = engDocs.filter((d) => d.status === "IN_REVIEW").length;
  const engOverdue = engDocs.filter((d) => d.status === "OVERDUE").length;

  const procReady = procItems.filter((m) => m.status === "FAT_PASSED" || m.status === "DELIVERED").length;
  const procDelayed = procItems.filter((m) => m.status === "DELAYED" || m.varianceDays < 0).length;
  const totalPoSar = procItems.reduce((s, m) => s + (m.costSar || 0), 0);
  const filteredPoSar = filteredProc.reduce((s, m) => s + (m.costSar || 0), 0);

  const commPassed = commTests.filter((t) => t.status === "PASSED").length;
  const commInProg = commTests.filter((t) => t.status === "IN_PROGRESS").length;
  const commPending = commTests.filter((t) => t.status === "PENDING").length;

  const wbsVariance = project.overallProgressPct - project.plannedProgressPct;
  const team = getStaffForProject(project.contractNo);

  return (
    <div className="space-y-4">
      <Tabs value={tab} onValueChange={changeTab} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/[0.07]">
          <TabsList className="w-auto max-w-full overflow-x-auto border-b-0">
            <TabsTrigger value="engineering" className="gap-1.5 shrink-0">
              <span>Engineering</span>
              <span className="hidden sm:inline font-mono text-[10.5px] text-zinc-500 tabular-nums">
                {engDocs.length}
              </span>
            </TabsTrigger>
            <TabsTrigger value="materials" className="gap-1.5 shrink-0">
              <span>Materials &amp; FAT</span>
              <span className="hidden sm:inline font-mono text-[10.5px] text-zinc-500 tabular-nums">
                {procItems.length}
              </span>
            </TabsTrigger>
            <TabsTrigger value="outage" className="gap-1.5 shrink-0">
              <span>Outage &amp; Testing</span>
              <span className="hidden sm:inline font-mono text-[10.5px] text-zinc-500 tabular-nums">
                {commTests.length}
              </span>
            </TabsTrigger>
            <TabsTrigger value="wbs" className="gap-1.5 shrink-0">
              <span>WBS Breakdown</span>
              <span className="hidden sm:inline font-mono text-[10.5px] text-zinc-500 tabular-nums">
                {wbsNodes.length}
              </span>
            </TabsTrigger>
          </TabsList>
        </div>

        {/* ─────────────── TAB 1: ENGINEERING ─────────────── */}
        <TabsContent value="engineering" className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <button
              type="button"
              onClick={() => {
                setEngFilter("ALL");
                setEngSearch("");
                scrollToId("delivery-eng-table");
              }}
              className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <KpiTile
                interactive
                active={engFilter === "ALL" && !engSearch.trim()}
                label="Engineering"
                value={fmtPct(project.engPct, 1)}
                subValue={`${engDocs.length} deliverables`}
                tone={project.engPct >= 55 ? "success" : project.engPct >= 10 ? "warning" : "default"}
                className="h-full"
              />
            </button>
            <button
              type="button"
              onClick={() => {
                setEngFilter((f) => (f === "APPROVED" ? "ALL" : "APPROVED"));
                scrollToId("delivery-eng-table");
              }}
              className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <KpiTile
                interactive
                active={engFilter === "APPROVED"}
                label="Approved"
                value={String(engApproved)}
                subValue={engDocs.length ? `${Math.round((engApproved / engDocs.length) * 100)}% cleared` : "—"}
                tone="success"
                className="h-full"
              />
            </button>
            <button
              type="button"
              onClick={() => {
                setEngFilter((f) => (f === "IN_REVIEW" ? "ALL" : "IN_REVIEW"));
                scrollToId("delivery-eng-table");
              }}
              className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <KpiTile
                interactive
                active={engFilter === "IN_REVIEW"}
                label="In Review"
                value={String(engInReview)}
                subValue="Pending sign-off"
                tone="warning"
                className="h-full"
              />
            </button>
            <button
              type="button"
              onClick={() => {
                setEngFilter((f) => (f === "OVERDUE" ? "ALL" : "OVERDUE"));
                scrollToId("delivery-eng-table");
              }}
              className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <KpiTile
                interactive
                active={engFilter === "OVERDUE"}
                label="Overdue"
                value={String(engOverdue)}
                subValue={engOverdue > 0 ? "Needs action" : "On track"}
                tone={engOverdue > 0 ? "danger" : "success"}
                className="h-full"
              />
            </button>
          </div>

          <div id="delivery-eng-table" className="scroll-mt-20">
            <CollapsibleSection
              storageKey="delivery-engineering"
              title="Engineering Drawings & Studies"
              summary={`${filteredEng.length} deliverables`}
            headerRight={
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-0.5 rounded-lg border border-white/[0.08] bg-[#0c0c0e] p-0.5">
                  {([
                    { value: "ALL", label: "All" },
                    { value: "APPROVED", label: "Approved" },
                    { value: "IN_REVIEW", label: "In Review" },
                    { value: "OVERDUE", label: "Overdue" },
                  ] as const).map((f) => (
                    <button
                      key={f.value}
                      type="button"
                      aria-pressed={engFilter === f.value}
                      onClick={() => setEngFilter(f.value)}
                      className={cn(
                        "h-7 rounded-[6px] px-2.5 text-xs font-medium transition-all duration-150 cursor-pointer whitespace-nowrap",
                        engFilter === f.value
                          ? "bg-[#1e1e22] text-[#fafafa] shadow-[0_1px_2px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.09)]"
                          : "text-[#8e8e96] hover:text-zinc-200"
                      )}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <div className="relative w-full sm:w-44">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-400" />
                  <Input
                    value={engSearch}
                    onChange={(e) => setEngSearch(e.target.value)}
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
                    <TableHead className="w-[120px]">Code</TableHead>
                    <TableHead>Deliverable</TableHead>
                    <TableHead className="w-[160px]">Owner</TableHead>
                    <TableHead className="w-[110px]">Planned</TableHead>
                    <TableHead className="w-[148px]">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredEng.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-8 text-center text-sm text-muted-foreground">
                        {engDocs.length === 0
                          ? "No engineering deliverables logged."
                          : "No deliverables match this filter."}
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredEng.map((d) => (
                      <TableRow key={d.id}>
                        <TableCell className="font-mono text-xs text-zinc-300 whitespace-nowrap">
                          {d.docCode}
                        </TableCell>
                        <TableCell className="font-medium text-[#fafafa]">{d.title}</TableCell>
                        <TableCell className="text-xs text-[#a1a1aa]">{d.owner}</TableCell>
                        <TableCell className="font-mono text-xs tabular-nums text-zinc-200 whitespace-nowrap">
                          {d.plannedDate || "—"}
                        </TableCell>
                        <TableCell>
                          {canManageEntities ? (
                            <Select value={d.status} onValueChange={(v) => updateStatus("engineering", d.id, v)}>
                              <SelectTrigger className="h-7 w-[132px] text-xs"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="APPROVED">Approved</SelectItem>
                                <SelectItem value="IN_REVIEW">In Review</SelectItem>
                                <SelectItem value="OVERDUE">Overdue</SelectItem>
                              </SelectContent>
                            </Select>
                          ) : (
                            <StatusPill status={d.status} />
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </CollapsibleSection>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <div className="xl:col-span-8 min-w-0">
              <DottedPhaseBars project={project} onSelectArea={handleSelectWbsArea} />
            </div>
            <div className="xl:col-span-4 min-w-0 flex flex-col">
              <DeliveryReadinessCard project={project} onSelectDiscipline={changeTab} />
            </div>
          </div>
        </TabsContent>

        {/* ─────────────── TAB 2: MATERIALS & FAT ─────────────── */}
        <TabsContent value="materials" className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <button
              type="button"
              onClick={() => {
                setMatFilter("ALL");
                setMatSearch("");
                scrollToId("delivery-mat-table");
              }}
              className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <KpiTile
                interactive
                active={matFilter === "ALL" && !matSearch.trim()}
                label="Materials & FAT"
                value={fmtPct(project.procPct, 1)}
                subValue="P6 procurement"
                tone={project.procPct >= 55 ? "success" : project.procPct >= 10 ? "warning" : "default"}
                className="h-full"
              />
            </button>
            <button
              type="button"
              onClick={() => {
                setMatFilter((f) => (f === "READY" ? "ALL" : "READY"));
                scrollToId("delivery-mat-table");
              }}
              className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <KpiTile
                interactive
                active={matFilter === "READY"}
                label="FAT / Ready"
                value={String(procReady)}
                subValue={procItems.length ? `${Math.round((procReady / procItems.length) * 100)}% cleared` : "—"}
                tone="success"
                className="h-full"
              />
            </button>
            <button
              type="button"
              onClick={() => {
                setMatFilter((f) => (f === "DELAYED" ? "ALL" : "DELAYED"));
                scrollToId("delivery-mat-table");
              }}
              className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <KpiTile
                interactive
                active={matFilter === "DELAYED"}
                label="Delayed"
                value={String(procDelayed)}
                subValue={procDelayed > 0 ? "Slipping" : "On schedule"}
                tone={procDelayed > 0 ? "danger" : "success"}
                className="h-full"
              />
            </button>
            <Link
              href="/finance"
              className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <KpiTile
                interactive
                label="Committed Value"
                value={fmtSAR(totalPoSar, true)}
                subValue={`${procItems.length} POs`}
                tone="primary"
                className="h-full"
              />
            </Link>
          </div>

          <div id="delivery-mat-table" className="scroll-mt-20">
            <CollapsibleSection
              storageKey="delivery-materials"
              title="Materials & Factory Acceptance Testing (FAT)"
              summary={`${filteredProc.length} packages`}
            headerRight={
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-0.5 rounded-lg border border-white/[0.08] bg-[#0c0c0e] p-0.5">
                  {([
                    { value: "ALL", label: "All" },
                    { value: "READY", label: "Ready" },
                    { value: "ACTIVE", label: "Active" },
                    { value: "DELAYED", label: "Delayed" },
                  ] as const).map((f) => (
                    <button
                      key={f.value}
                      type="button"
                      aria-pressed={matFilter === f.value}
                      onClick={() => setMatFilter(f.value)}
                      className={cn(
                        "h-7 rounded-[6px] px-2.5 text-xs font-medium transition-all duration-150 cursor-pointer whitespace-nowrap",
                        matFilter === f.value
                          ? "bg-[#1e1e22] text-[#fafafa] shadow-[0_1px_2px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.09)]"
                          : "text-[#8e8e96] hover:text-zinc-200"
                      )}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <div className="relative w-full sm:w-44">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-400" />
                  <Input
                    value={matSearch}
                    onChange={(e) => setMatSearch(e.target.value)}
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
                    <TableHead className="w-[132px]">PO Code</TableHead>
                    <TableHead>Package</TableHead>
                    <TableHead className="w-[150px]">Vendor</TableHead>
                    <TableHead className="w-[176px]">Delivery</TableHead>
                    <TableHead className="w-[72px] text-right">Var.</TableHead>
                    <TableHead className="w-[104px] text-right">Value</TableHead>
                    <TableHead className="w-[154px]">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredProc.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="py-8 text-center text-sm text-muted-foreground">
                        {procItems.length === 0
                          ? "No material or FAT packages logged."
                          : "No packages match this filter."}
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredProc.map((m) => (
                      <TableRow key={m.id}>
                        <TableCell className="font-mono text-xs text-zinc-300 whitespace-nowrap">
                          {m.itemCode}
                        </TableCell>
                        <TableCell className="font-medium text-[#fafafa]">{m.name}</TableCell>
                        <TableCell className="text-xs text-[#a1a1aa]">{m.vendor}</TableCell>
                        <TableCell className="font-mono text-xs tabular-nums text-zinc-200 whitespace-nowrap">
                          {m.deliveryDate || "—"} → {m.forecastDate || "—"}
                        </TableCell>
                        <TableCell
                          className={cn(
                            "text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap",
                            m.varianceDays < 0 ? "text-[#f0a3ad]" : "text-[#34d399]"
                          )}
                        >
                          {m.varianceDays > 0 ? `+${m.varianceDays}d` : `${m.varianceDays}d`}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums text-zinc-200 whitespace-nowrap">
                          {fmtSAR(m.costSar, true)}
                        </TableCell>
                        <TableCell>
                          {canManageEntities ? (
                            <Select value={m.status} onValueChange={(v) => updateStatus("procurement", m.id, v)}>
                              <SelectTrigger className="h-7 w-[140px] text-xs"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="PO_ISSUED">PO Issued</SelectItem>
                                <SelectItem value="MANUFACTURING">Manufacturing</SelectItem>
                                <SelectItem value="FAT_PASSED">FAT Passed</SelectItem>
                                <SelectItem value="DELIVERED">Delivered</SelectItem>
                                <SelectItem value="DELAYED">Delayed</SelectItem>
                              </SelectContent>
                            </Select>
                          ) : (
                            <StatusPill status={m.status} />
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
                {filteredProc.length > 0 && (
                  <TableFooter>
                    <TableRow>
                      <TableCell colSpan={5} className="text-xs text-[#a1a1aa]">
                        Total Committed ({filteredProc.length})
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-semibold tabular-nums text-[#fafafa]">
                        {fmtSAR(filteredPoSar, true)}
                      </TableCell>
                      <TableCell />
                    </TableRow>
                  </TableFooter>
                )}
              </Table>
            </div>
          </CollapsibleSection>
          </div>
        </TabsContent>

        {/* ─────────────── TAB 3: OUTAGE & TESTING ─────────────── */}
        <TabsContent value="outage" className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <button
              type="button"
              onClick={() => {
                setOutageFilter("ALL");
                setOutageSearch("");
                scrollToId("delivery-outage-table");
              }}
              className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <KpiTile
                interactive
                active={outageFilter === "ALL" && !outageSearch.trim()}
                label="Testing & Comm."
                value={fmtPct(project.commPct, 1)}
                subValue={`${commTests.length} tests`}
                tone={project.commPct >= 55 ? "success" : project.commPct >= 10 ? "warning" : "default"}
                className="h-full"
              />
            </button>
            <button
              type="button"
              onClick={() => {
                setOutageFilter((f) => (f === "PASSED" ? "ALL" : "PASSED"));
                scrollToId("delivery-outage-table");
              }}
              className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <KpiTile
                interactive
                active={outageFilter === "PASSED"}
                label="Passed"
                value={String(commPassed)}
                subValue={commTests.length ? `${Math.round((commPassed / commTests.length) * 100)}% verified` : "—"}
                tone="success"
                className="h-full"
              />
            </button>
            <button
              type="button"
              onClick={() => {
                setOutageFilter((f) => (f === "IN_PROGRESS" ? "ALL" : "IN_PROGRESS"));
                scrollToId("delivery-outage-table");
              }}
              className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <KpiTile
                interactive
                active={outageFilter === "IN_PROGRESS"}
                label="In Progress"
                value={String(commInProg)}
                subValue="Active checks"
                tone="warning"
                className="h-full"
              />
            </button>
            <button
              type="button"
              onClick={() => {
                setOutageFilter((f) => (f === "PENDING" ? "ALL" : "PENDING"));
                scrollToId("delivery-outage-table");
              }}
              className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <KpiTile
                interactive
                active={outageFilter === "PENDING"}
                label="Pending"
                value={String(commPending)}
                subValue="Awaiting outage"
                tone="default"
                className="h-full"
              />
            </button>
          </div>

          <div id="delivery-outage-table" className="scroll-mt-20">
            <CollapsibleSection
              storageKey="delivery-outage"
              title="Substation Outages & Commissioning (SAT / TCC)"
              summary={`${filteredComm.length} test packages`}
            headerRight={
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-0.5 rounded-lg border border-white/[0.08] bg-[#0c0c0e] p-0.5">
                  {([
                    { value: "ALL", label: "All" },
                    { value: "PASSED", label: "Passed" },
                    { value: "IN_PROGRESS", label: "Active" },
                    { value: "PENDING", label: "Pending" },
                  ] as const).map((f) => (
                    <button
                      key={f.value}
                      type="button"
                      aria-pressed={outageFilter === f.value}
                      onClick={() => setOutageFilter(f.value)}
                      className={cn(
                        "h-7 rounded-[6px] px-2.5 text-xs font-medium transition-all duration-150 cursor-pointer whitespace-nowrap",
                        outageFilter === f.value
                          ? "bg-[#1e1e22] text-[#fafafa] shadow-[0_1px_2px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.09)]"
                          : "text-[#8e8e96] hover:text-zinc-200"
                      )}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <div className="relative w-full sm:w-44">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-400" />
                  <Input
                    value={outageSearch}
                    onChange={(e) => setOutageSearch(e.target.value)}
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
                    <TableHead className="w-[128px]">Test Code</TableHead>
                    <TableHead>Test / Outage Package</TableHead>
                    <TableHead className="w-[84px]">Gate</TableHead>
                    <TableHead className="w-[110px]">Planned</TableHead>
                    <TableHead className="w-[156px]">Engineer</TableHead>
                    <TableHead className="w-[144px]">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredComm.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                        {commTests.length === 0
                          ? "No commissioning or outage tests logged."
                          : "No test packages match this filter."}
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredComm.map((t) => (
                      <TableRow key={t.id}>
                        <TableCell className="font-mono text-xs text-zinc-300 whitespace-nowrap">
                          {t.testCode}
                        </TableCell>
                        <TableCell className="font-medium text-[#fafafa]">{t.title}</TableCell>
                        <TableCell>
                          <Badge variant="outline">{t.milestoneTag}</Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs tabular-nums text-zinc-200 whitespace-nowrap">
                          {t.plannedDate || "—"}
                        </TableCell>
                        <TableCell className="text-xs text-[#a1a1aa]">{t.engineer}</TableCell>
                        <TableCell>
                          {canManageEntities ? (
                            <Select value={t.status} onValueChange={(v) => updateStatus("commissioning", t.id, v)}>
                              <SelectTrigger className="h-7 w-[132px] text-xs"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="PENDING">Pending</SelectItem>
                                <SelectItem value="IN_PROGRESS">In Progress</SelectItem>
                                <SelectItem value="PASSED">Passed</SelectItem>
                              </SelectContent>
                            </Select>
                          ) : (
                            <StatusPill status={t.status} />
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </CollapsibleSection>
          </div>
        </TabsContent>

        {/* ─────────────── TAB 4: WBS BREAKDOWN ─────────────── */}
        <TabsContent value="wbs" className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <button
              type="button"
              onClick={() => {
                setWbsSearch("");
                setWbsSortField("budget");
                setWbsSortDir("desc");
                scrollToId("delivery-wbs-table");
              }}
              className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <KpiTile
                interactive
                active={wbsSortField === "budget" && !wbsSearch.trim()}
                label="Work Areas"
                value={String(wbsNodes.length)}
                subValue={`${project.totalActivities.toLocaleString("en-US")} tasks`}
                tone="primary"
                className="h-full"
              />
            </button>
            <button
              type="button"
              onClick={() => {
                setWbsSortField("progress");
                setWbsSortDir("asc");
                scrollToId("delivery-wbs-table");
              }}
              className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <KpiTile
                interactive
                active={wbsSortField === "progress"}
                label="Completed"
                value={fmtPct(project.overallProgressPct, 1)}
                subValue={`Target ${fmtPct(project.plannedProgressPct, 1)}`}
                tone={project.overallProgressPct >= 55 ? "success" : "warning"}
                className="h-full"
              />
            </button>
            <button
              type="button"
              onClick={() => {
                setWbsSortField("variance");
                setWbsSortDir("asc");
                scrollToId("delivery-wbs-table");
              }}
              className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <KpiTile
                interactive
                active={wbsSortField === "variance"}
                label="Plan Variance"
                value={`${wbsVariance >= 0 ? "+" : ""}${wbsVariance.toFixed(1)}%`}
                subValue={wbsVariance < 0 ? "Behind baseline" : "Ahead of plan"}
                tone={wbsVariance < 0 ? "danger" : "success"}
                className="h-full"
              />
            </button>
            <button
              type="button"
              onClick={() => {
                setWbsSortField("critical");
                setWbsSortDir("desc");
                scrollToId("delivery-wbs-table");
              }}
              className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <KpiTile
                interactive
                active={wbsSortField === "critical"}
                label="Critical Tasks"
                value={project.criticalActivities.toLocaleString("en-US")}
                subValue="Across all areas"
                tone={project.criticalActivities > 0 ? "danger" : "success"}
                className="h-full"
              />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <div className="xl:col-span-8 min-w-0">
              <DottedPhaseBars project={project} onSelectArea={handleSelectWbsArea} />
            </div>
            <div className="xl:col-span-4 min-w-0 flex flex-col">
              <DeliveryReadinessCard project={project} onSelectDiscipline={changeTab} />
            </div>
          </div>

          <div id="delivery-wbs-table" className="scroll-mt-20">
            <CollapsibleSection
              storageKey="delivery-wbs"
              title="WBS Phase Summary"
              summary={`${filteredWbs.length} areas`}
            headerRight={
              <div className="flex flex-wrap items-center gap-2">
                {wbsSearch.trim() && (
                  <button
                    type="button"
                    onClick={() => setWbsSearch("")}
                    className="inline-flex h-8 items-center rounded-lg px-2.5 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/[0.06] hover:text-[#fafafa] cursor-pointer"
                  >
                    Clear ×
                  </button>
                )}
                <div className="relative w-full sm:w-48">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-400" />
                  <Input
                    value={wbsSearch}
                    onChange={(e) => setWbsSearch(e.target.value)}
                    placeholder="Search area..."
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
                    <TableHead className="w-[100px]">Code</TableHead>
                    <TableHead>Work Area</TableHead>
                    <TableHead className="w-[74px] text-right">Tasks</TableHead>
                    <TableHead className="w-[82px] text-right">
                      <button
                        type="button"
                        onClick={() => toggleWbsSort("critical")}
                        className="inline-flex items-center justify-end hover:text-zinc-200 cursor-pointer"
                      >
                        Critical
                        <SortIcon active={wbsSortField === "critical"} dir={wbsSortDir} />
                      </button>
                    </TableHead>
                    <TableHead className="w-[120px] text-right">
                      <button
                        type="button"
                        onClick={() => toggleWbsSort("budget")}
                        className="inline-flex items-center justify-end hover:text-zinc-200 cursor-pointer"
                      >
                        Earned / Budget
                        <SortIcon active={wbsSortField === "budget"} dir={wbsSortDir} />
                      </button>
                    </TableHead>
                    <TableHead className="w-[152px]">
                      <button
                        type="button"
                        onClick={() => toggleWbsSort("progress")}
                        className="inline-flex items-center hover:text-zinc-200 cursor-pointer"
                      >
                        Actual vs Plan
                        <SortIcon active={wbsSortField === "progress"} dir={wbsSortDir} />
                      </button>
                    </TableHead>
                    <TableHead className="w-[84px] text-right">
                      <button
                        type="button"
                        onClick={() => toggleWbsSort("variance")}
                        className="inline-flex items-center justify-end hover:text-zinc-200 cursor-pointer"
                      >
                        Var.
                        <SortIcon active={wbsSortField === "variance"} dir={wbsSortDir} />
                      </button>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredWbs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="py-8 text-center text-sm text-muted-foreground">
                        {wbsNodes.length === 0
                          ? "Upload a Primavera P6 file to populate WBS."
                          : "No areas match this search."}
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredWbs.map((w) => {
                      const delta = w.actualPct - w.plannedPct;
                      const actualClamped = Math.max(0, Math.min(100, w.actualPct));
                      const plannedClamped = Math.max(0, Math.min(100, w.plannedPct));
                      const indentPx = w.depth > 1 ? Math.min(28, (w.depth - 1) * 14) : 0;
                      return (
                        <TableRow key={w.id}>
                          <TableCell className="font-mono text-xs text-zinc-400 whitespace-nowrap">
                            {w.code}
                          </TableCell>
                          <TableCell className="font-medium text-[#fafafa]">
                            <span style={{ paddingLeft: `${indentPx}px` }} className="inline-block">
                              {formatWbsName(w.name)}
                            </span>
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs tabular-nums text-zinc-300">
                            {w.activityCount.toLocaleString("en-US")}
                          </TableCell>
                          <TableCell
                            className={cn(
                              "text-right font-mono text-xs tabular-nums",
                              w.criticalCount > 0 ? "text-[#f0a3ad] font-medium" : "text-zinc-500"
                            )}
                          >
                            {w.criticalCount.toLocaleString("en-US")}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs tabular-nums whitespace-nowrap">
                            {w.budget === 0 && w.earned === 0 ? (
                              <span className="text-zinc-500">—</span>
                            ) : (
                              <>
                                <span className="text-zinc-200">{fmtSAR(w.earned, true)}</span>
                                <span className="text-zinc-500"> / {fmtSAR(w.budget, true)}</span>
                              </>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <div className="relative h-1.5 w-[64px] shrink-0 overflow-hidden rounded-full bg-white/[0.06]">
                                <div
                                  className={cn(
                                    "h-full rounded-full",
                                    actualClamped >= 55
                                      ? "bg-[#34d399]"
                                      : actualClamped >= 10
                                        ? "bg-[#fbbf24]"
                                        : "bg-zinc-400/75"
                                  )}
                                  style={{ width: `${actualClamped > 0 ? Math.max(4, actualClamped) : 0}%` }}
                                />
                                {plannedClamped > 0 && (
                                  <span
                                    aria-hidden="true"
                                    style={{ left: `${Math.min(98, Math.max(2, plannedClamped))}%` }}
                                    className="pointer-events-none absolute top-0 bottom-0 w-[2px] -translate-x-1/2 bg-amber-300/70"
                                  />
                                )}
                              </div>
                              <span className="font-mono text-[11px] font-medium text-[#fafafa] tabular-nums w-11 text-right">
                                {fmtPct(w.actualPct, 1)}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell
                            className={cn(
                              "text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap",
                              delta < 0 ? "text-[#f0a3ad]" : "text-[#34d399]"
                            )}
                          >
                            {delta >= 0 ? "+" : ""}
                            {delta.toFixed(1)}%
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
                {filteredWbs.length > 0 && (
                  <TableFooter>
                    <TableRow>
                      <TableCell colSpan={2} className="text-xs text-[#a1a1aa]">
                        Total ({filteredWbs.length} areas)
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-semibold tabular-nums text-[#fafafa]">
                        {wbsTotals.tasks.toLocaleString("en-US")}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-semibold tabular-nums text-[#f0a3ad]">
                        {wbsTotals.critical.toLocaleString("en-US")}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                        <span className="text-[#fafafa]">{fmtSAR(wbsTotals.earned, true)}</span>
                        <span className="text-zinc-500"> / {fmtSAR(wbsTotals.budget, true)}</span>
                      </TableCell>
                      <TableCell className="font-mono text-xs font-semibold tabular-nums text-[#fafafa]">
                        {fmtPct(wbsTotals.actualWeighted, 1)}
                        <span className="ml-1.5 text-[10.5px] font-normal text-zinc-500">
                          / {fmtPct(wbsTotals.plannedWeighted, 1)}
                        </span>
                      </TableCell>
                      <TableCell
                        className={cn(
                          "text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap",
                          wbsTotals.actualWeighted - wbsTotals.plannedWeighted < 0
                            ? "text-[#f0a3ad]"
                            : "text-[#34d399]"
                        )}
                      >
                        {wbsTotals.actualWeighted - wbsTotals.plannedWeighted >= 0 ? "+" : ""}
                        {(wbsTotals.actualWeighted - wbsTotals.plannedWeighted).toFixed(1)}%
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                )}
              </Table>
            </div>
          </CollapsibleSection>
          </div>
        </TabsContent>
      </Tabs>

      {/* Collapsed by default so it never pushes tab content below the laptop fold */}
      <CollapsibleSection
        storageKey="delivery-team"
        title="Assigned Project Team"
        summary={`${team.length} leads · CN ${project.contractNo}`}
        defaultOpen={false}
      >
        <StaffDirectoryList members={team} activeContractNo={project.contractNo} />
      </CollapsibleSection>
    </div>
  );
}

export default function DeliveryPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading...</div>}>
      <DeliveryContent />
    </Suspense>
  );
}
