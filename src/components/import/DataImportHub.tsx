"use client";
import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Trash2 } from "lucide-react";
import { useRole } from "@/context/RoleContext";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CollapsibleSection } from "@/components/ui/CollapsibleSection";
import { StatusPill } from "@/components/ui/Badges";
import { cn } from "@/lib/utils";
import { fmtPct, fmtSAR } from "@/lib/evm";
import type { ParsedUploadResult } from "@/lib/p6-parser";
import type { ProgramDto, ProjectDto, SyncRunDto } from "@/types/pms";

interface QueueItem {
  id: string;
  channel: "P6" | "EXCEL";
  fileName: string;
  status: "PARSING" | "READY" | "ERROR" | "COMMITTED";
  error?: string;
  errorTitle?: string;
  errorHint?: string;
  parsed?: ParsedUploadResult;
  matchedProject?: {
    id: string;
    name: string;
    contractNo: string;
    dataDate: string;
    overallProgressPct: number;
  } | null;
  delta?: {
    previousDataDate: string;
    previousProgressPct: number;
    progressDeltaPct: number;
  } | null;
  isDuplicateSha?: boolean;
  targetProgramId: string;
  targetProjectId: string;
  attachBaselineOnly: boolean;
  committedProjectId?: string;
}

interface ConnectorResult {
  ok: boolean;
  message?: string;
  nextStep?: string;
  error?: string;
  latencyMs?: number;
}

interface FriendlyApiError {
  title: string;
  error: string;
  hint?: string;
}

async function parseApiError(
  res: Response,
  fallbackTitle: string,
  fallbackMessage: string
): Promise<FriendlyApiError> {
  let payload: { title?: string; error?: string; hint?: string } = {};
  try {
    payload = await res.json();
  } catch {
    payload = {};
  }

  if (payload.title && payload.error) {
    return {
      title: payload.title,
      error: payload.error,
      hint: payload.hint,
    };
  }

  if (res.status === 401) {
    return {
      title: "Your session has expired",
      error: "You were signed out for security.",
      hint: "Refresh the page and sign in again before uploading.",
    };
  }
  if (res.status === 403) {
    return {
      title: "Upload permission required",
      error: "Your current role only has view access and cannot upload or import files.",
      hint: "Switch to an Admin or Project Director account to upload updates.",
    };
  }
  if (res.status === 413) {
    return {
      title: "File is too large to upload",
      error: "This file exceeds the 25 MB upload limit.",
      hint: "Zip your .xer or .xml file first to reduce its size, then upload the .zip file.",
    };
  }

  return {
    title: payload.title || fallbackTitle,
    error: payload.error || fallbackMessage,
    hint: payload.hint,
  };
}

export function DataImportHub({ embedded = false }: { embedded?: boolean }) {
  const { actorHeaders, canImportData, triggerRefresh, setActiveProjectId, reloadProjects } = useRole();
  const [programs, setPrograms] = useState<ProgramDto[]>([]);
  const [projects, setProjects] = useState<ProjectDto[]>([]);
  const [syncRuns, setSyncRuns] = useState<SyncRunDto[]>([]);
  const [channelTab, setChannelTab] = useState<"p6" | "excel" | "connectors">("p6");
  const [draggingP6, setDraggingP6] = useState(false);
  const [draggingExcel, setDraggingExcel] = useState(false);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [committingAll, setCommittingAll] = useState(false);

  const [eppmUrl, setEppmUrl] = useState("https://p6-eppm.alojaimi.local/p6restapi");
  const [oracleHost, setOracleHost] = useState("p6-oracle.alojaimi.local:1521/P6EPPM");
  const [oracleEngine, setOracleEngine] = useState("ORACLE_19C");
  const [sharepointUrl, setSharepointUrl] = useState("https://alojaimi-my.sharepoint.com/sites/DMM-Branch/WPR");
  const [connResults, setConnResults] = useState<Record<string, ConnectorResult | null>>({});
  const [testingConn, setTestingConn] = useState<string | null>(null);

  const loadMeta = useCallback(async () => {
    const [prgRes, prjRes, setRes] = await Promise.all([
      fetch("/api/programs"),
      fetch("/api/projects"),
      fetch("/api/settings"),
    ]);
    if (prgRes.ok) setPrograms(await prgRes.json());
    if (prjRes.ok) setProjects(await prjRes.json());
    if (setRes.ok) {
      const s = await setRes.json();
      setSyncRuns(s.syncRuns || []);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch("/api/programs"),
      fetch("/api/projects"),
      fetch("/api/settings"),
    ])
      .then(async ([prgRes, prjRes, setRes]) => {
        if (cancelled) return;
        if (prgRes.ok) {
          const d = await prgRes.json();
          if (!cancelled) setPrograms(d);
        }
        if (prjRes.ok) {
          const d = await prjRes.json();
          if (!cancelled) setProjects(d);
        }
        if (setRes.ok) {
          const s = await setRes.json();
          if (!cancelled) setSyncRuns(s.syncRuns || []);
        }
      })
      .catch(() => {
        // Ignore transient network errors
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleFiles = async (fileList: FileList | null, channel: "P6" | "EXCEL") => {
    if (!fileList || !fileList.length) return;
    const files = Array.from(fileList);

    for (const file of files) {
      const itemId = `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setQueue((prev) => [
        {
          id: itemId,
          channel,
          fileName: file.name,
          status: "PARSING",
          targetProgramId: "PRG-SS",
          targetProjectId: "AUTO",
          attachBaselineOnly: false,
        },
        ...prev,
      ]);

      try {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch("/api/import/parse", { method: "POST", body: fd });
        if (!res.ok) {
          const errInfo = await parseApiError(
            res,
            "Could not read this file",
            "We could not read the uploaded file. Please check the file format and try again."
          );
          setQueue((prev) =>
            prev.map((q) =>
              q.id === itemId
                ? { ...q, status: "ERROR", errorTitle: errInfo.title, error: errInfo.error, errorHint: errInfo.hint }
                : q
            )
          );
          continue;
        }
        const data = await res.json();
        setQueue((prev) =>
          prev.map((q) =>
            q.id === itemId
              ? {
                  ...q,
                  status: "READY",
                  parsed: data.parsed,
                  matchedProject: data.matchedProject,
                  delta: data.delta,
                  isDuplicateSha: data.isDuplicateSha,
                  targetProjectId: data.matchedProject?.id || "AUTO",
                }
              : q
          )
        );
      } catch {
        setQueue((prev) =>
          prev.map((q) =>
            q.id === itemId
              ? {
                  ...q,
                  status: "ERROR",
                  errorTitle: "Connection interrupted",
                  error: "We could not reach the server while uploading this file.",
                  errorHint: "Check your internet connection and try uploading the file again.",
                }
              : q
          )
        );
      }
    }
  };

  const commitItem = async (item: QueueItem) => {
    if (!item.parsed) return;
    try {
      const res = await fetch("/api/import/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...actorHeaders() },
        body: JSON.stringify({
          parsed: item.parsed,
          programId: item.targetProgramId,
          targetProjectId: item.targetProjectId === "AUTO" ? undefined : item.targetProjectId,
          attachAsBaselineOnly: item.attachBaselineOnly,
        }),
      });
      if (!res.ok) {
        const errInfo = await parseApiError(
          res,
          "Could not save your import",
          "Your file was readable, but something went wrong while saving the update."
        );
        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id
              ? { ...q, status: "ERROR", errorTitle: errInfo.title, error: errInfo.error, errorHint: errInfo.hint }
              : q
          )
        );
        return;
      }
      const data = await res.json();
      setQueue((prev) =>
        prev.map((q) =>
          q.id === item.id ? { ...q, status: "COMMITTED", committedProjectId: data.projectId } : q
        )
      );
      await reloadProjects();
      if (data.projectId) {
        setActiveProjectId(data.projectId);
      }
    } catch {
      setQueue((prev) =>
        prev.map((q) =>
          q.id === item.id
            ? {
                ...q,
                status: "ERROR",
                errorTitle: "Connection interrupted",
                error: "We could not reach the server while saving this update.",
                errorHint: "Check your internet connection and click Import again.",
              }
            : q
        )
      );
    }
  };

  const handleCommitAll = async (channel?: "P6" | "EXCEL") => {
    setCommittingAll(true);
    try {
      const ready = queue.filter((q) => q.status === "READY" && (!channel || q.channel === channel));
      for (const item of ready) {
        await commitItem(item);
      }
      triggerRefresh();
      await loadMeta();
    } finally {
      setCommittingAll(false);
    }
  };

  const testConnector = async (connector: "EPPM_API" | "ORACLE_DB" | "SHAREPOINT_GRAPH", target: string) => {
    setTestingConn(connector);
    try {
      const res = await fetch("/api/connectors/test", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...actorHeaders() },
        body: JSON.stringify({ connector, target }),
      });
      const data = await res.json();
      setConnResults((prev) => ({
        ...prev,
        [connector]: res.ok ? data : { ok: false, error: data.error || "Check failed" },
      }));
      await loadMeta();
    } finally {
      setTestingConn(null);
    }
  };

  const p6Queue = queue.filter((q) => q.channel === "P6");
  const excelQueue = queue.filter((q) => q.channel === "EXCEL");
  const readyCount = queue.filter((q) => q.status === "READY").length;

  const FRIENDLY_NAMES: Record<string, string> = {
    "4400022064": "13.8kV Circuit Breakers",
    "4400022580": "Khaldiyah 3 Substation",
    "4400022640": "Jubail 08 Substation",
    "400044092": "Avenue R-5 Substation",
    "4400021356": "GOSP Underground Cable",
    "4400021719": "Uthmaniyah OHTL Link",
  };

  const sortedProjects = [...projects].sort((a, b) => {
    if (a.contractNo === "4400022064") return -1;
    if (b.contractNo === "4400022064") return 1;
    if (a.hasP6Schedule !== b.hasP6Schedule) return a.hasP6Schedule ? -1 : 1;
    return a.contractNo.localeCompare(b.contractNo);
  });

  const p6ProjectCount = projects.filter((p) => p.hasP6Schedule).length;
  const excelOnlyCount = Math.max(0, projects.length - p6ProjectCount);

  const renderCoverageCard = () => (
    <Card className="lg:col-span-4 flex flex-col justify-between">
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
        <CardTitle className="text-base">Project Data Coverage</CardTitle>
        <Badge variant="outline" className="font-mono text-[11px]">
          {p6ProjectCount} P6 • {excelOnlyCount} XLS
        </Badge>
      </CardHeader>
      <CardContent className="space-y-1.5 text-xs">
        {sortedProjects.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setActiveProjectId(p.id)}
            className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left transition-colors hover:bg-zinc-900"
          >
            <div className="flex min-w-0 items-center gap-2">
                <div
                  className={cn(
                    "h-1.5 w-1.5 shrink-0 rounded-full",
                    p.statusRag === "GREEN" ? "bg-[#34d399]" : p.statusRag === "AMBER" ? "bg-[#fbbf24]" : "bg-[#e07a88]"
                  )}
                />
              <div className="min-w-0">
                <div className="truncate font-medium text-foreground">
                  {FRIENDLY_NAMES[p.contractNo] || p.name}
                </div>
                <div className="font-mono text-[10px] text-muted-foreground">CN {p.contractNo}</div>
              </div>
            </div>
            {p.hasP6Schedule ? (
              <span className="shrink-0 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-400">
                P6 • {p.totalActivities.toLocaleString("en-US")}
              </span>
            ) : (
              <span className="shrink-0 rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-amber-300">
                Needs P6
              </span>
            )}
          </button>
        ))}
      </CardContent>
    </Card>
  );

  const renderQueueCards = (items: QueueItem[]) =>
    items.map((item) => (
      <Card key={item.id}>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <CardTitle className="text-base truncate">Validation Preview: {item.fileName}</CardTitle>
              {item.parsed && (
                <CardDescription className="font-mono text-xs">
                  Format: {item.parsed.sourceType} • SHA-256: {item.parsed.fileSha256}
                </CardDescription>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {item.status === "READY" && (
                <Button
                  size="sm"
                  onClick={async () => {
                    await commitItem(item);
                    triggerRefresh();
                    await loadMeta();
                  }}
                  disabled={!canImportData}
                >
                  {item.parsed?.kind === "EXCEL_PORTFOLIO" ? "Commit Excel Update" : "Import & Update Dashboard"}
                </Button>
              )}
              {item.status === "COMMITTED" && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    if (item.committedProjectId) setActiveProjectId(item.committedProjectId);
                  }}
                  asChild
                >
                  <Link href="/">Open Project Overview</Link>
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Remove ${item.fileName}`}
                onClick={() => setQueue((prev) => prev.filter((q) => q.id !== item.id))}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {item.status === "PARSING" && <div className="text-sm text-muted-foreground">Parsing file on server...</div>}
          {item.status === "ERROR" && (
            <div className="space-y-1.5 rounded-xl border border-[#e07a88]/30 bg-[#e07a88]/[0.08] px-4 py-3 text-sm text-[#f0a3ad]">
              <div className="font-semibold text-[#fafafa]">
                {item.errorTitle || "Could not process this file"}
              </div>
              <div className="text-xs leading-relaxed text-[#f0a3ad]">
                {item.error}
              </div>
              {item.errorHint && (
                <div className="pt-1 text-xs leading-relaxed text-zinc-300">
                  <span className="font-medium text-[#fafafa]">How to fix:</span> {item.errorHint}
                </div>
              )}
            </div>
          )}
          {item.status === "COMMITTED" && (
            <div className="flex items-center gap-2 rounded-xl border border-[#34d399]/30 bg-[#34d399]/10 px-3.5 py-2.5 text-xs text-emerald-200">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#34d399]" />
              <span>Committed cleanly and logged in Audit Trail.</span>
            </div>
          )}

          {item.parsed && (
            <>
              {item.isDuplicateSha && (
                <div className="flex items-center gap-2 rounded-xl border border-[#fbbf24]/30 bg-[#fbbf24]/10 px-3.5 py-2.5 text-xs text-amber-200">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#fbbf24]" />
                  <span>Duplicate SHA-256 checksum detected — this exact file was imported previously.</span>
                </div>
              )}
              {item.parsed.warnings.length > 0 && (
                <div className="space-y-1 rounded-xl border border-[#fbbf24]/25 bg-[#fbbf24]/[0.07] p-3.5 text-xs text-amber-200">
                  <div className="font-semibold text-[#fbbf24]">Heads up — missing or adjusted data</div>
                  {item.parsed.warnings.map((w, i) => (
                    <div key={i} className="leading-relaxed">• {w}</div>
                  ))}
                </div>
              )}

              {item.parsed.kind === "P6_PROJECT" ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 text-xs">
                    <div className="rounded-lg border border-border p-3">
                      <div className="text-muted-foreground">Detected CN</div>
                      <div className="mt-1 font-mono font-semibold">{item.parsed.contractNo}</div>
                    </div>
                    <div className="rounded-lg border border-border p-3">
                      <div className="text-muted-foreground">Data Date</div>
                      <div className="mt-1 font-mono font-semibold">{item.parsed.dataDate}</div>
                    </div>
                    <div className="rounded-lg border border-border p-3">
                      <div className="text-muted-foreground">Activities</div>
                      <div className="mt-1 font-mono font-semibold">{item.parsed.totalActivities.toLocaleString("en-US")}</div>
                    </div>
                    <div className="rounded-lg border border-border p-3">
                      <div className="text-muted-foreground">Critical (Float ≤ 0)</div>
                      <div className="mt-1 font-mono font-semibold text-[#f0a3ad]">{item.parsed.criticalActivities.toLocaleString("en-US")}</div>
                    </div>
                    <div className="rounded-lg border border-border p-3">
                      <div className="text-muted-foreground">Schedule-C Value</div>
                      <div className="mt-1 font-mono font-semibold">{fmtSAR(item.parsed.scheduleCValue, true)}</div>
                    </div>
                    <div className="rounded-lg border border-border p-3">
                      <div className="text-muted-foreground">Physical Progress</div>
                      <div className="mt-1 font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        {fmtPct(item.parsed.overallProgressPct, 2)}
                      </div>
                    </div>
                  </div>

                  {item.delta && (
                    <div className="rounded-lg border border-border bg-muted/40 px-3.5 py-2.5 text-xs text-foreground">
                      <strong>Weekly Delta ({item.matchedProject?.name}):</strong>{" "}
                      {item.delta.previousDataDate} ({fmtPct(item.delta.previousProgressPct, 2)}) →{" "}
                      <span className="font-mono font-semibold">
                        {item.delta.progressDeltaPct >= 0 ? "+" : ""}
                        {item.delta.progressDeltaPct}%
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="space-y-1.5">
                      <Label>Target Project</Label>
                      <Select
                        value={item.targetProjectId}
                        onValueChange={(v) =>
                          setQueue((prev) => prev.map((q) => (q.id === item.id ? { ...q, targetProjectId: v } : q)))
                        }
                      >
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="AUTO">
                            {item.matchedProject
                              ? `Auto-Matched: ${item.matchedProject.name}`
                              : `Create New (${item.parsed.contractNo})`}
                          </SelectItem>
                          {projects.map((p) => (
                            <SelectItem key={p.id} value={p.id}>{p.name} ({p.contractNo})</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label>Program (New Project)</Label>
                      <Select
                        value={item.targetProgramId}
                        onValueChange={(v) =>
                          setQueue((prev) => prev.map((q) => (q.id === item.id ? { ...q, targetProgramId: v } : q)))
                        }
                      >
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {programs.map((prg) => (
                            <SelectItem key={prg.id} value={prg.id}>{prg.code} — {prg.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label>Import Mode</Label>
                      <Select
                        value={item.attachBaselineOnly ? "BASELINE" : "UPDATE"}
                        onValueChange={(v) =>
                          setQueue((prev) =>
                            prev.map((q) => (q.id === item.id ? { ...q, attachBaselineOnly: v === "BASELINE" } : q))
                          )
                        }
                      >
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="UPDATE">Update Active Schedule</SelectItem>
                          <SelectItem value="BASELINE">Attach as Secondary Baseline</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="text-sm">
                    Detected <strong>{item.parsed.rows.length}</strong> contract rows in Excel/CSV report:
                  </div>
                  <div className="rounded-lg border border-border overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>CN</TableHead>
                          <TableHead>Name</TableHead>
                          <TableHead className="text-right">Value</TableHead>
                          <TableHead className="text-right">Budget</TableHead>
                          <TableHead className="text-right">Actual Cost</TableHead>
                          <TableHead className="text-right">Invoiced</TableHead>
                          <TableHead className="text-right">Progress %</TableHead>
                          <TableHead className="text-right">Float (J/NJ/T)</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {item.parsed.rows.map((r) => (
                          <TableRow key={r.contractNo}>
                            <TableCell className="font-mono text-xs">{r.contractNo}</TableCell>
                            <TableCell className="font-medium text-xs">{r.name}</TableCell>
                            <TableCell className="text-right font-mono text-xs tabular-nums">{fmtSAR(r.projectValue, true)}</TableCell>
                            <TableCell className="text-right font-mono text-xs tabular-nums">{fmtSAR(r.budgetBac, true)}</TableCell>
                            <TableCell className="text-right font-mono text-xs tabular-nums">{fmtSAR(r.actualCost, true)}</TableCell>
                            <TableCell className="text-right font-mono text-xs tabular-nums">{fmtSAR(r.invoicedAmount, true)}</TableCell>
                            <TableCell className="text-right font-mono text-xs tabular-nums">{fmtPct(r.overallProgressPct, 2)}</TableCell>
                            <TableCell className="text-right font-mono text-xs text-[#f0a3ad] tabular-nums">
                              {r.floatJustified} / {r.floatNotJustified} / {r.floatTotal}d
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    ));

  return (
    <div data-testid="data-import-hub" data-tour="upload-hub" className="space-y-6">
      {!embedded && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Data Ingestion &amp; Live Connectors</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Upload Primavera P6 schedules, commercial Excel reports, or verify live Oracle / EPPM bridges
            </p>
          </div>
          {readyCount > 0 && (
            <Button onClick={() => handleCommitAll()} disabled={committingAll || !canImportData}>
              {committingAll ? "Importing..." : `Import All Ready (${readyCount})`}
            </Button>
          )}
        </div>
      )}

      {embedded && readyCount > 0 && (
        <div className="flex justify-end">
          <Button onClick={() => handleCommitAll()} disabled={committingAll || !canImportData}>
            {committingAll ? "Importing..." : `Import All Ready (${readyCount})`}
          </Button>
        </div>
      )}

      <div
        role="tablist"
        aria-label="Import Channels"
        className="grid grid-cols-1 gap-3 md:grid-cols-3"
      >
        {[
          {
            id: "p6" as const,
            title: "Primavera P6 (.XER / .XML / .ZIP)",
            desc: "Schedules, WBS, S-Curve & float delays",
            dot: "bg-[#fbbf24]",
          },
          {
            id: "excel" as const,
            title: "Excel & CSV (.XLSX / .CSV)",
            desc: "Contract values, invoices & cost actuals",
            dot: "bg-[#34d399]",
          },
          {
            id: "connectors" as const,
            title: "Live Connectors (API / Oracle DB)",
            desc: "EPPM REST, Read-Only SQL & SharePoint",
            dot: "bg-[#fafafa]",
          },
        ].map((ch) => {
          const selected = channelTab === ch.id;
          return (
            <button
              key={ch.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setChannelTab(ch.id)}
              className={cn(
                "flex flex-col gap-1 rounded-2xl border p-4 text-left transition-all duration-150 active:scale-[0.99] cursor-pointer",
                selected
                  ? "border-white/[0.16] bg-[#161619] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                  : "border-white/[0.07] bg-[#111113]/60 hover:border-white/[0.12] hover:bg-[#111113]"
              )}
            >
              <div className="flex items-center gap-2">
                <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", selected ? ch.dot : "bg-white/[0.22]")} />
                <span className="truncate text-sm font-semibold text-[#fafafa]">{ch.title}</span>
              </div>
              <div className="truncate pl-3.5 text-xs text-[#8e8e96]">{ch.desc}</div>
            </button>
          );
        })}
      </div>

      {channelTab === "p6" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <Card className="lg:col-span-8">
              <CardContent className="p-5">
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDraggingP6(true);
                  }}
                  onDragLeave={() => setDraggingP6(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDraggingP6(false);
                    handleFiles(e.dataTransfer.files, "P6");
                  }}
                  className={cn(
                    "relative flex min-h-[250px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-dashed px-6 py-8 text-center transition-colors",
                    draggingP6
                      ? "border-[#fbbf24] bg-[#fbbf24]/10"
                      : "border-white/[0.14] bg-[#09090b]/70 hover:border-white/[0.22]"
                  )}
                >
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    <span className="rounded-md border border-white/[0.1] bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-zinc-300">.XER</span>
                    <span className="rounded-md border border-white/[0.1] bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-zinc-300">.XML (PMXML)</span>
                    <span className="rounded-md border border-white/[0.1] bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-zinc-300">.ZIP (WPR)</span>
                  </div>
                  <div className="mt-4 text-base font-semibold text-[#fafafa]">
                    Drop Primavera P6 schedule files here
                  </div>
                  <p className="mt-1 text-xs text-[#8e8e96]">
                    Validates WBS, S-Curve, and activity deltas
                  </p>
                  <label className="mt-5 cursor-pointer">
                    <input
                      type="file"
                      multiple
                      data-testid="p6-file-input"
                      accept=".xer,.xml,.zip"
                      disabled={!canImportData}
                      className="hidden"
                      onChange={(e) => {
                        handleFiles(e.target.files, "P6");
                        e.target.value = "";
                      }}
                    />
                    <span className="inline-flex h-9 items-center rounded-lg bg-[#fafafa] px-4 text-xs font-semibold text-[#09090b] transition-all hover:bg-white active:scale-[0.98]">
                      {canImportData ? "Browse P6 Files" : "Read-Only Role"}
                    </span>
                  </label>
                </div>
              </CardContent>
            </Card>

            {renderCoverageCard()}
          </div>
          {renderQueueCards(p6Queue)}
        </div>
      )}

      {channelTab === "excel" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <Card className="lg:col-span-8">
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-3">
                <div>
                  <CardTitle className="text-base">Commercial &amp; Finance Excel / CSV Importer</CardTitle>
                  <CardDescription>
                    Updates Project Value, Budget (BAC), Actual Cost, Invoiced Amount, and Float counts
                  </CardDescription>
                </div>
                <Button variant="outline" size="sm" asChild className="shrink-0">
                  <a href="/api/export?type=portfolio&format=xlsx">
                    Download Excel Template
                  </a>
                </Button>
              </CardHeader>
              <CardContent className="pt-0">
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDraggingExcel(true);
                  }}
                  onDragLeave={() => setDraggingExcel(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDraggingExcel(false);
                    handleFiles(e.dataTransfer.files, "EXCEL");
                  }}
                  className={cn(
                    "relative flex min-h-[210px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-dashed px-6 py-8 text-center transition-colors",
                    draggingExcel
                      ? "border-[#34d399] bg-[#34d399]/10"
                      : "border-white/[0.14] bg-[#09090b]/70 hover:border-white/[0.22]"
                  )}
                >
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    <span className="rounded-md border border-white/[0.1] bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-zinc-300">.XLSX</span>
                    <span className="rounded-md border border-white/[0.1] bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-zinc-300">.XLS</span>
                    <span className="rounded-md border border-white/[0.1] bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-zinc-300">.CSV</span>
                  </div>
                  <div className="mt-4 text-base font-semibold text-[#fafafa]">
                    Drop DMM-Branch Excel (.xlsx / .xls) or CSV (.csv)
                  </div>
                  <p className="mt-1 text-xs text-[#8e8e96]">
                    Matches contracts automatically by Contract Number (CN)
                  </p>
                  <label className="mt-5 cursor-pointer">
                    <input
                      type="file"
                      multiple
                      data-testid="excel-file-input"
                      accept=".xlsx,.xls,.csv"
                      disabled={!canImportData}
                      className="hidden"
                      onChange={(e) => {
                        handleFiles(e.target.files, "EXCEL");
                        e.target.value = "";
                      }}
                    />
                    <span className="inline-flex h-9 items-center rounded-lg bg-[#fafafa] px-4 text-xs font-semibold text-[#09090b] transition-all hover:bg-white active:scale-[0.98]">
                      {canImportData ? "Browse Excel / CSV" : "Read-Only Role"}
                    </span>
                  </label>
                </div>
              </CardContent>
            </Card>

            {renderCoverageCard()}
          </div>
          {renderQueueCards(excelQueue)}
        </div>
      )}

      {channelTab === "connectors" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <span className="h-[7px] w-[7px] shrink-0 rounded-full bg-[#fbbf24]" />
                <span>P6 EPPM REST API</span>
              </CardTitle>
              <CardDescription>
                HTTPS read-only sync for web/cloud Oracle Primavera P6 EPPM
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1.5">
                <Label>EPPM Base URL</Label>
                <Input value={eppmUrl} onChange={(e) => setEppmUrl(e.target.value)} />
              </div>
              <Button
                size="sm"
                className="w-full"
                disabled={testingConn === "EPPM_API"}
                onClick={() => testConnector("EPPM_API", eppmUrl)}
              >
                {testingConn === "EPPM_API" ? "Checking..." : "Verify EPPM Connector"}
              </Button>
              {connResults.EPPM_API && (
                <div className={`rounded-xl border px-3 py-2 text-xs ${connResults.EPPM_API.ok ? "border-[#34d399]/30 bg-[#34d399]/10 text-emerald-200" : "border-[#fb7185]/30 bg-[#fb7185]/10 text-rose-200"}`}>
                  <div className="font-medium">{connResults.EPPM_API.message || connResults.EPPM_API.error}</div>
                  {connResults.EPPM_API.nextStep && <div className="mt-1 opacity-85">{connResults.EPPM_API.nextStep}</div>}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <span className="h-[7px] w-[7px] shrink-0 rounded-full bg-[#34d399]" />
                <span>Local Oracle / SQL DB Bridge</span>
              </CardTitle>
              <CardDescription>
                Read-Only SELECT account pushing updates to POST /api/import/commit
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1.5">
                <Label>Database Engine</Label>
                <Select value={oracleEngine} onValueChange={setOracleEngine}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ORACLE_19C">Oracle Database (19c / 21c)</SelectItem>
                    <SelectItem value="MSSQL">Microsoft SQL Server</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Host : Port / Service</Label>
                <Input value={oracleHost} onChange={(e) => setOracleHost(e.target.value)} />
              </div>
              <Button
                size="sm"
                className="w-full"
                disabled={testingConn === "ORACLE_DB"}
                onClick={() => testConnector("ORACLE_DB", oracleHost)}
              >
                {testingConn === "ORACLE_DB" ? "Checking..." : "Verify Oracle DB Bridge"}
              </Button>
              {connResults.ORACLE_DB && (
                <div className={`rounded-xl border px-3 py-2 text-xs ${connResults.ORACLE_DB.ok ? "border-[#34d399]/30 bg-[#34d399]/10 text-emerald-200" : "border-[#fb7185]/30 bg-[#fb7185]/10 text-rose-200"}`}>
                  <div className="font-medium">{connResults.ORACLE_DB.message || connResults.ORACLE_DB.error}</div>
                  {connResults.ORACLE_DB.nextStep && <div className="mt-1 opacity-85">{connResults.ORACLE_DB.nextStep}</div>}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <span className="h-[7px] w-[7px] shrink-0 rounded-full bg-[#fafafa]" />
                <span>SharePoint Watch-Folder Sync</span>
              </CardTitle>
              <CardDescription>
                Microsoft Graph polling of weekly .xer / .xml / .xlsx folders
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1.5">
                <Label>SharePoint Library URL</Label>
                <Input value={sharepointUrl} onChange={(e) => setSharepointUrl(e.target.value)} />
              </div>
              <Button
                size="sm"
                className="w-full"
                disabled={testingConn === "SHAREPOINT_GRAPH"}
                onClick={() => testConnector("SHAREPOINT_GRAPH", sharepointUrl)}
              >
                {testingConn === "SHAREPOINT_GRAPH" ? "Checking..." : "Verify SharePoint Watch"}
              </Button>
              {connResults.SHAREPOINT_GRAPH && (
                <div className={`rounded-xl border px-3 py-2 text-xs ${connResults.SHAREPOINT_GRAPH.ok ? "border-[#34d399]/30 bg-[#34d399]/10 text-emerald-200" : "border-[#fb7185]/30 bg-[#fb7185]/10 text-rose-200"}`}>
                  <div className="font-medium">{connResults.SHAREPOINT_GRAPH.message || connResults.SHAREPOINT_GRAPH.error}</div>
                  {connResults.SHAREPOINT_GRAPH.nextStep && <div className="mt-1 opacity-85">{connResults.SHAREPOINT_GRAPH.nextStep}</div>}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <CollapsibleSection
        storageKey="updates-sync-history"
        title="Ingestion & Sync History"
        summary={`${syncRuns.length} runs`}
      >
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Timestamp</TableHead>
                <TableHead>Source / File</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Records</TableHead>
                <TableHead>Summary</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {syncRuns.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-xs text-muted-foreground">
                    No sync runs recorded yet.
                  </TableCell>
                </TableRow>
              ) : (
                syncRuns.map((run) => (
                  <TableRow key={run.id}>
                    <TableCell className="font-mono text-xs tabular-nums whitespace-nowrap">
                      {new Date(run.createdAt).toLocaleString()}
                    </TableCell>
                    <TableCell className="font-medium text-xs">{run.fileName}</TableCell>
                    <TableCell><Badge variant="outline">{run.sourceType}</Badge></TableCell>
                    <TableCell><StatusPill status={run.status} /></TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">{run.recordsParsed}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{run.summary}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CollapsibleSection>
    </div>
  );
}
