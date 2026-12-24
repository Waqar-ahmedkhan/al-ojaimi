"use client";
import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArchiveRestore, Plus, Search, Trash2 } from "lucide-react";
import { useRole } from "@/context/RoleContext";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CollapsibleSection } from "@/components/ui/CollapsibleSection";
import { KpiTile } from "@/components/ui/KpiTile";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ArchivedBadge, SeverityBadge, StatusPill } from "@/components/ui/Badges";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { ArchiveConfirmDialog } from "@/components/ui/ArchiveConfirmDialog";
import { DataImportHub } from "@/components/import/DataImportHub";
import { cn } from "@/lib/utils";
import { fmtPct, fmtSAR } from "@/lib/evm";
import type { ProjectDetailDto, RiskItemDto } from "@/types/pms";

type UpdatesTab = "upload" | "notes" | "reports";

function isUpdatesTab(v: string | null): v is UpdatesTab {
  return v === "upload" || v === "notes" || v === "reports";
}

function UpdatesContent() {
  const searchParams = useSearchParams();
  const {
    profile,
    actorHeaders,
    canEditCommentary,
    canManageEntities,
    canArchive,
    activeProjectId,
    refreshKey,
  } = useRole();

  const target = activeProjectId || "4400022064";
  const [tabState, setTabState] = useState<{ param: string | null; value: UpdatesTab }>(() => {
    const t = searchParams.get("tab");
    return { param: t, value: isUpdatesTab(t) ? t : "upload" };
  });

  const urlTabParam = searchParams.get("tab");
  const tab: UpdatesTab =
    urlTabParam === tabState.param
      ? tabState.value
      : isUpdatesTab(urlTabParam)
        ? urlTabParam
        : tabState.value;

  const [project, setProject] = useState<ProjectDetailDto | null>(null);
  const [risks, setRisks] = useState<RiskItemDto[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [riskFilter, setRiskFilter] = useState<"ALL" | "CRITICAL" | "HIGH" | "OPEN">("ALL");
  const [riskSearch, setRiskSearch] = useState("");

  // PM Commentary state
  const [delayNotes, setDelayNotes] = useState("");
  const [recoveryPlan, setRecoveryPlan] = useState("");
  const [floatJustification, setFloatJustification] = useState("");
  const [savingNote, setSavingNote] = useState(false);

  // Risk dialog state
  const [openCreateRisk, setOpenCreateRisk] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<RiskItemDto | null>(null);
  const [riskForm, setRiskForm] = useState({
    title: "",
    category: "Schedule",
    severity: "HIGH",
    mitigation: "",
  });

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch(`/api/projects/${encodeURIComponent(target)}`),
      fetch(`/api/risks?projectId=${encodeURIComponent(target)}&includeArchived=${showArchived}`),
    ])
      .then(async ([pRes, rRes]) => {
        if (cancelled) return;
        if (pRes.ok) {
          const pData = await pRes.json();
          if (!cancelled) setProject(pData);
        }
        if (rRes.ok) {
          const rData = await rRes.json();
          if (!cancelled) setRisks(rData);
        }
      })
      .catch(() => {
        // Ignore transient network errors
      });
    return () => {
      cancelled = true;
    };
  }, [target, showArchived, refreshKey]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [urlTabParam]);

  const reloadData = async () => {
    const [pRes, rRes] = await Promise.all([
      fetch(`/api/projects/${encodeURIComponent(target)}`),
      fetch(`/api/risks?projectId=${encodeURIComponent(target)}&includeArchived=${showArchived}`),
    ]);
    if (pRes.ok) setProject(await pRes.json());
    if (rRes.ok) setRisks(await rRes.json());
  };

  const changeTab = (next: string) => {
    if (isUpdatesTab(next)) {
      setTabState({ param: next, value: next });
      const url = new URL(window.location.href);
      url.searchParams.set("tab", next);
      window.history.replaceState(null, "", url.pathname + url.search);
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  };

  const handleSaveCommentary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!delayNotes.trim()) return;
    const pid = project?.id || target;
    setSavingNote(true);
    try {
      const res = await fetch(`/api/projects/${pid}/commentary`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...actorHeaders() },
        body: JSON.stringify({
          authorName: profile.actorName,
          authorRole: profile.role,
          dataDate: project?.dataDate || "",
          delayNotes,
          recoveryPlan,
          floatJustification,
        }),
      });
      if (res.ok) {
        setDelayNotes("");
        setRecoveryPlan("");
        setFloatJustification("");
        await reloadData();
      }
    } finally {
      setSavingNote(false);
    }
  };

  const handleCreateRisk = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/risks", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...actorHeaders() },
      body: JSON.stringify({
        projectId: project?.id || target,
        ...riskForm,
      }),
    });
    if (res.ok) {
      setOpenCreateRisk(false);
      setRiskForm({ title: "", category: "Schedule", severity: "HIGH", mitigation: "" });
      await reloadData();
    }
  };

  const handleUpdateRiskStatus = async (id: string, status: string) => {
    const res = await fetch(`/api/risks/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...actorHeaders() },
      body: JSON.stringify({ status }),
    });
    if (res.ok) await reloadData();
  };

  const handleArchiveRisk = async () => {
    if (!archiveTarget) return;
    await fetch(`/api/risks/${archiveTarget.id}`, { method: "DELETE", headers: actorHeaders() });
    await reloadData();
  };

  const handleRestoreRisk = async (id: string) => {
    await fetch(`/api/risks/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...actorHeaders() },
      body: JSON.stringify({ restore: true }),
    });
    await reloadData();
  };

  const targetId = project?.id || target;
  const commentaries = useMemo(() => project?.commentaries ?? [], [project?.commentaries]);
  const activeRisks = useMemo(() => risks.filter((r) => !r.archivedAt), [risks]);
  const openRisksCount = activeRisks.filter((r) => r.status !== "CLOSED").length;
  const critHighCount = activeRisks.filter(
    (r) => (r.severity === "CRITICAL" || r.severity === "HIGH") && r.status !== "CLOSED"
  ).length;
  const hasCriticalRisk = activeRisks.some((r) => r.severity === "CRITICAL" && r.status !== "CLOSED");

  const scrollToId = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  const filteredRisks = useMemo(() => {
    const q = riskSearch.trim().toLowerCase();
    return risks.filter((r) => {
      if (riskFilter === "CRITICAL" && r.severity !== "CRITICAL") return false;
      if (riskFilter === "HIGH" && r.severity !== "HIGH") return false;
      if (riskFilter === "OPEN" && r.status === "CLOSED") return false;
      if (
        q &&
        !r.title.toLowerCase().includes(q) &&
        !(r.category || "").toLowerCase().includes(q) &&
        !(r.mitigation || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [risks, riskFilter, riskSearch]);

  return (
    <div className="space-y-4">
      <Tabs value={tab} onValueChange={changeTab} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/[0.07]">
          <TabsList className="w-auto max-w-full overflow-x-auto border-b-0">
            <TabsTrigger value="upload" className="shrink-0">Upload P6 / Excel</TabsTrigger>
            <TabsTrigger value="notes" className="gap-1.5 shrink-0">
              <span>Manager Notes &amp; Risks</span>
              <span className="hidden sm:inline font-mono text-[10.5px] text-zinc-500 tabular-nums">
                {activeRisks.length}
              </span>
            </TabsTrigger>
            <TabsTrigger value="reports" className="shrink-0">Reports &amp; PDF</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="upload">
          <DataImportHub embedded />
        </TabsContent>

        <TabsContent value="notes" className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <button
              type="button"
              onClick={() => {
                setRiskFilter((f) => (f === "OPEN" ? "ALL" : "OPEN"));
                scrollToId("updates-risks-table");
              }}
              className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <KpiTile
                interactive
                active={riskFilter === "OPEN"}
                label="Open Risks"
                value={String(openRisksCount)}
                subValue={`${activeRisks.length} total tracked`}
                tone={openRisksCount > 0 ? "warning" : "success"}
                className="h-full"
              />
            </button>
            <button
              type="button"
              onClick={() => {
                const targetFilter = hasCriticalRisk ? "CRITICAL" : "HIGH";
                setRiskFilter((f) => (f === targetFilter ? "ALL" : targetFilter));
                scrollToId("updates-risks-table");
              }}
              className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <KpiTile
                interactive
                active={riskFilter === "CRITICAL" || riskFilter === "HIGH"}
                label="Critical / High"
                value={String(critHighCount)}
                subValue={critHighCount > 0 ? "Active escalations" : "Clear"}
                tone={critHighCount > 0 ? "danger" : "success"}
                className="h-full"
              />
            </button>
            <button
              type="button"
              onClick={() => scrollToId("updates-notes-list")}
              className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <KpiTile
                interactive
                label="Manager Notes"
                value={String(commentaries.length)}
                subValue="Logged updates"
                tone="primary"
                className="h-full"
              />
            </button>
            <button
              type="button"
              onClick={() => changeTab("upload")}
              className="block w-full rounded-2xl text-left focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <KpiTile
                interactive
                label="Cut-Off Date"
                value={project?.dataDate || "Live"}
                subValue={`CN ${project?.contractNo || target}`}
                tone="default"
                className="h-full"
              />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <div className="xl:col-span-5 flex flex-col">
              <CollapsibleSection
                storageKey="updates-add-note"
                title="Add Delay Note"
                summary="Root cause & recovery plan"
                className="flex h-full flex-col"
                bodyClassName="flex flex-1 flex-col"
                badge={!canEditCommentary ? <Badge variant="secondary">Read-Only</Badge> : undefined}
              >
                <div className="p-5 flex-1">
                  <form onSubmit={handleSaveCommentary} className="space-y-3">
                    <div className="space-y-1.5">
                      <Label>Root Cause</Label>
                      <Textarea
                        rows={2}
                        className="min-h-[68px]"
                        required
                        disabled={!canEditCommentary}
                        value={delayNotes}
                        onChange={(e) => setDelayNotes(e.target.value)}
                        placeholder="Explain critical path slip or client/vendor bottleneck..."
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Recovery</Label>
                      <Textarea
                        rows={2}
                        className="min-h-[68px]"
                        disabled={!canEditCommentary}
                        value={recoveryPlan}
                        onChange={(e) => setRecoveryPlan(e.target.value)}
                        placeholder="Mitigation steps or sequencing..."
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>EOT / Float</Label>
                      <Input
                        disabled={!canEditCommentary}
                        value={floatJustification}
                        onChange={(e) => setFloatJustification(e.target.value)}
                        placeholder="e.g., 62d outage rescheduling"
                      />
                    </div>
                    <Button type="submit" disabled={!canEditCommentary || savingNote}>
                      {savingNote ? "Saving..." : "Save Commentary"}
                    </Button>
                  </form>
                </div>
              </CollapsibleSection>
            </div>

            <div id="updates-notes-list" className="xl:col-span-7 flex flex-col scroll-mt-20">
              <CollapsibleSection
                storageKey="updates-notes"
                title="Manager Notes"
                summary={`${commentaries.length} entries`}
                className="flex h-full flex-col"
                bodyClassName="flex flex-1 flex-col"
              >
                <div className="divide-y divide-white/[0.06]">
                  {!commentaries.length ? (
                    <p className="p-5 text-sm text-muted-foreground">No commentary logged yet.</p>
                  ) : (
                    commentaries.map((c) => (
                      <div
                        key={c.id}
                        className="space-y-2 px-5 py-4 transition-colors hover:bg-white/[0.02]"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="flex items-center gap-2 font-medium text-[#fafafa]">
                            <UserAvatar name={c.authorName} size="xs" />
                            <span>{c.authorName}</span>
                          </span>
                          <span className="font-mono text-[11px] text-[#8e8e96] tabular-nums">
                            {c.dataDate || "—"}
                          </span>
                        </div>
                        <p className="text-sm leading-relaxed text-zinc-200">{c.delayNotes}</p>
                        {(c.recoveryPlan || c.floatJustification) && (
                          <div className="space-y-1 pt-1 text-xs text-[#a1a1aa]">
                            {c.recoveryPlan && (
                              <div>
                                <span className="text-zinc-300 font-medium">Recovery:</span> {c.recoveryPlan}
                              </div>
                            )}
                            {c.floatJustification && (
                              <div>
                                <span className="text-amber-300/90 font-medium">EOT:</span> {c.floatJustification}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </CollapsibleSection>
            </div>
          </div>

          <div id="updates-risks-table" className="scroll-mt-20">
          <CollapsibleSection
            storageKey="updates-risks"
            title="Risks & Alerts"
            summary={`${filteredRisks.length} tracked`}
            headerRight={
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-0.5 rounded-lg border border-white/[0.08] bg-[#0c0c0e] p-0.5">
                  {([
                    { value: "ALL", label: "All" },
                    { value: "CRITICAL", label: "Critical" },
                    { value: "HIGH", label: "High" },
                    { value: "OPEN", label: "Open" },
                  ] as const).map((f) => (
                    <button
                      key={f.value}
                      type="button"
                      aria-pressed={riskFilter === f.value}
                      onClick={() => setRiskFilter(f.value)}
                      className={cn(
                        "h-7 rounded-[6px] px-2.5 text-xs font-medium transition-all duration-150 cursor-pointer whitespace-nowrap",
                        riskFilter === f.value
                          ? "bg-[#1e1e22] text-[#fafafa] shadow-[0_1px_2px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.09)]"
                          : "text-[#8e8e96] hover:text-zinc-200"
                      )}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <div className="relative w-full sm:w-40">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-400" />
                  <Input
                    value={riskSearch}
                    onChange={(e) => setRiskSearch(e.target.value)}
                    placeholder="Search..."
                    className="h-8 pl-8 text-xs"
                  />
                </div>
                <div className="flex items-center gap-2 pl-1">
                  <Switch id="arch-updates-risks" checked={showArchived} onCheckedChange={setShowArchived} />
                  <Label htmlFor="arch-updates-risks" className="cursor-pointer text-xs text-muted-foreground whitespace-nowrap">
                    Show Archived
                  </Label>
                </div>
                {canManageEntities && (
                  <Dialog open={openCreateRisk} onOpenChange={setOpenCreateRisk}>
                    <DialogTrigger asChild>
                      <Button size="sm" className="h-8 rounded-lg px-3 text-xs">
                        <Plus className="h-3.5 w-3.5" /> Add Risk
                      </Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>Log Risk or Issue</DialogTitle>
                      </DialogHeader>
                      <form onSubmit={handleCreateRisk} className="space-y-3">
                        <div className="space-y-1.5">
                          <Label>Risk / Issue Title</Label>
                          <Input
                            required
                            value={riskForm.title}
                            onChange={(e) => setRiskForm({ ...riskForm, title: e.target.value })}
                            placeholder="SEC outage approval delay"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1.5">
                            <Label>Category</Label>
                            <Select value={riskForm.category} onValueChange={(v) => setRiskForm({ ...riskForm, category: v })}>
                              <SelectTrigger><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="Schedule">Schedule</SelectItem>
                                <SelectItem value="Procurement">Procurement</SelectItem>
                                <SelectItem value="Commercial">Commercial</SelectItem>
                                <SelectItem value="Site">Site</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-1.5">
                            <Label>Severity</Label>
                            <Select value={riskForm.severity} onValueChange={(v) => setRiskForm({ ...riskForm, severity: v })}>
                              <SelectTrigger><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="CRITICAL">Critical</SelectItem>
                                <SelectItem value="HIGH">High</SelectItem>
                                <SelectItem value="MEDIUM">Medium</SelectItem>
                                <SelectItem value="LOW">Low</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                        <div className="space-y-1.5">
                          <Label>Mitigation Plan</Label>
                          <Textarea
                            value={riskForm.mitigation}
                            onChange={(e) => setRiskForm({ ...riskForm, mitigation: e.target.value })}
                            placeholder="Action plan and owner..."
                          />
                        </div>
                        <DialogFooter>
                          <Button type="button" variant="outline" onClick={() => setOpenCreateRisk(false)}>
                            Cancel
                          </Button>
                          <Button type="submit">Save Risk</Button>
                        </DialogFooter>
                      </form>
                    </DialogContent>
                  </Dialog>
                )}
              </div>
            }
          >
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Title</TableHead>
                    <TableHead className="w-[108px]">Category</TableHead>
                    <TableHead className="w-[100px]">Severity</TableHead>
                    <TableHead className="w-[140px]">Status</TableHead>
                    <TableHead>Mitigation</TableHead>
                    <TableHead className="w-[88px] text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRisks.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-8 text-center text-xs text-muted-foreground">
                        {risks.length === 0
                          ? "No open risks or delay alerts."
                          : "No risks match this filter."}
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredRisks.map((r) => (
                      <TableRow key={r.id} className={r.archivedAt ? "opacity-60" : ""}>
                        <TableCell className="font-medium text-[#fafafa]">
                          <div className="flex items-center gap-2">
                            <span>{r.title}</span>
                            {r.archivedAt && <ArchivedBadge />}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-[#a1a1aa]">{r.category}</TableCell>
                        <TableCell><SeverityBadge severity={r.severity} /></TableCell>
                        <TableCell>
                          {canManageEntities && !r.archivedAt ? (
                            <Select value={r.status} onValueChange={(v) => handleUpdateRiskStatus(r.id, v)}>
                              <SelectTrigger className="h-7 w-[124px] text-xs"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="OPEN">Open</SelectItem>
                                <SelectItem value="MITIGATING">Mitigating</SelectItem>
                                <SelectItem value="CLOSED">Closed</SelectItem>
                              </SelectContent>
                            </Select>
                          ) : (
                            <StatusPill status={r.status} />
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-[#a1a1aa] max-w-[340px] leading-snug">
                          {r.mitigation || r.impact}
                        </TableCell>
                        <TableCell className="text-right">
                          {r.archivedAt ? (
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 px-2 text-xs"
                              onClick={() => handleRestoreRisk(r.id)}
                            >
                              <ArchiveRestore className="h-3.5 w-3.5" /> Restore
                            </Button>
                          ) : (
                            canArchive && (
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={`Delete ${r.title}`}
                                className="h-7 px-2 text-muted-foreground hover:text-destructive"
                                onClick={() => setArchiveTarget(r)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            )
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

        <TabsContent value="reports" className="space-y-4">
          {project && (
            <CollapsibleSection
              storageKey="updates-brief-preview"
              title="Executive Brief"
              summary={`CN ${project.contractNo} · Cut-Off ${project.dataDate || "Live"}`}
            >
              <div className="grid grid-cols-2 divide-y divide-white/[0.06] md:grid-cols-4 md:divide-y-0 md:divide-x">
                <Link href="/" className="block p-5 transition-colors hover:bg-white/[0.025]">
                  <div className="text-[11.5px] text-[#a1a1aa]">Contract</div>
                  <div className="mt-1.5 font-mono text-base font-semibold text-[#fafafa] tabular-nums">
                    CN {project.contractNo}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-[#8e8e96] tabular-nums">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#34d399] animate-status-pulse" />
                    <span>{project.dataDate || "Live"}</span>
                  </div>
                </Link>
                <Link href="/delivery?tab=wbs" className="block p-5 transition-colors hover:bg-white/[0.025]">
                  <div className="text-[11.5px] text-[#a1a1aa]">Progress</div>
                  <div className="mt-1.5 font-mono text-base font-semibold text-[#fafafa] tabular-nums">
                    {fmtPct(project.overallProgressPct, 1)}
                    <span className="ml-1.5 text-xs font-normal text-zinc-500">
                      / {fmtPct(project.plannedProgressPct, 1)}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-[#8e8e96]">
                    SPI {project.spi.toFixed(2)}
                  </div>
                </Link>
                <Link href="/schedule?tab=delays" className="block p-5 transition-colors hover:bg-white/[0.025]">
                  <div className="text-[11.5px] text-[#a1a1aa]">Schedule</div>
                  <div
                    className={cn(
                      "mt-1.5 font-mono text-base font-semibold tabular-nums",
                      project.floatTotal < 0 ? "text-[#f0a3ad]" : "text-[#34d399]"
                    )}
                  >
                    {project.floatTotal < 0 ? `${Math.abs(project.floatTotal)} Days` : "On Track"}
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-[#8e8e96] tabular-nums">
                    {Math.abs(project.floatJustified)}d EOT · {Math.abs(Math.min(0, project.floatNotJustified))}d net
                  </div>
                </Link>
                <Link href="/finance" className="block p-5 transition-colors hover:bg-white/[0.025]">
                  <div className="text-[11.5px] text-[#a1a1aa]">Budget</div>
                  <div className="mt-1.5 font-mono text-base font-semibold text-[#fafafa] tabular-nums">
                    {fmtSAR(project.budgetBac, true)}
                  </div>
                  <div className="mt-1 text-[11px] text-[#8e8e96]">
                    Spent {fmtSAR(project.actualCost, true)}
                  </div>
                </Link>
              </div>
              <div className="grid grid-cols-2 divide-y divide-white/[0.06] border-t border-white/[0.06] md:grid-cols-4 md:divide-y-0 md:divide-x">
                {[
                  { label: "Engineering", pct: project.engPct, href: "/delivery?tab=engineering" },
                  { label: "Materials & FAT", pct: project.procPct, href: "/delivery?tab=materials" },
                  { label: "Construction", pct: project.constPct, href: "/delivery?tab=wbs" },
                  { label: "Testing & Comm.", pct: project.commPct, href: "/delivery?tab=outage" },
                ].map((stage) => {
                  const pct = Math.max(0, Math.min(100, stage.pct || 0));
                  const barTone =
                    pct >= 55 ? "bg-[#34d399]" : pct >= 10 ? "bg-[#fbbf24]" : "bg-zinc-400/75";
                  return (
                    <Link
                      key={stage.label}
                      href={stage.href}
                      className="block space-y-2 px-5 py-3.5 transition-colors hover:bg-white/[0.025]"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#a1a1aa]">{stage.label}</span>
                        <span className="font-mono font-semibold text-[#fafafa] tabular-nums">
                          {fmtPct(pct, 1)}
                        </span>
                      </div>
                      <div className="h-[3px] w-full overflow-hidden rounded-full bg-white/[0.06]">
                        <div
                          className={cn("h-full rounded-full transition-[width] duration-500", barTone)}
                          style={{ width: `${pct > 0 ? Math.max(4, pct) : 0}%` }}
                        />
                      </div>
                    </Link>
                  );
                })}
              </div>
            </CollapsibleSection>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            <Card className="flex h-full flex-col justify-between transition-colors hover:border-white/[0.13]">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[#e4e4e7]" />
                  <CardTitle className="text-base">Executive PDF Report</CardTitle>
                </div>
                <CardDescription>Print-ready summary for CN {project?.contractNo || targetId}</CardDescription>
              </CardHeader>
              <CardContent>
                <Button size="sm" onClick={() => window.print()}>
                  Print / Save Executive PDF
                </Button>
              </CardContent>
            </Card>
            <Card className="flex h-full flex-col justify-between transition-colors hover:border-white/[0.13]">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[#34d399]" />
                  <CardTitle className="text-base">All P6 Activities (Excel)</CardTitle>
                </div>
                <CardDescription>Schedule, WBS &amp; portfolio workbooks</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" asChild>
                  <a href={`/api/export?type=activities&format=xlsx&projectId=${targetId}`}>
                    Download .XLSX
                  </a>
                </Button>
                <Button variant="outline" size="sm" asChild>
                  <a href="/api/export?type=portfolio&format=xlsx">
                    Portfolio .XLSX
                  </a>
                </Button>
              </CardContent>
            </Card>
            <Card className="flex h-full flex-col justify-between transition-colors hover:border-white/[0.13]">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[#e07a88]" />
                  <CardTitle className="text-base">Critical Path &amp; Milestones</CardTitle>
                </div>
                <CardDescription>Negative float &amp; gate dates</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" asChild>
                  <a href={`/api/export?type=critical&format=csv&projectId=${targetId}`}>
                    Critical CSV
                  </a>
                </Button>
                <Button variant="outline" size="sm" asChild>
                  <a href={`/api/export?type=milestones&format=csv&projectId=${targetId}`}>
                    Milestones CSV
                  </a>
                </Button>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      <ArchiveConfirmDialog
        open={Boolean(archiveTarget)}
        onOpenChange={(o) => !o && setArchiveTarget(null)}
        entityType="Risk Item"
        entityName={archiveTarget?.title || ""}
        onConfirm={handleArchiveRisk}
      />
    </div>
  );
}

export default function UpdatesPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading...</div>}>
      <UpdatesContent />
    </Suspense>
  );
}
