"use client";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useRole } from "@/context/RoleContext";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type CommandScope = "ALL" | "PROJECTS" | "ROOMS" | "ACTIONS";

type CommandGroup =
  | "P6 Tasks & Delays"
  | "Milestones (TCC / PAC / FAC)"
  | "Materials & FAT"
  | "Risks & Alerts"
  | "Switch Project"
  | "Project Rooms"
  | "Direct Sections"
  | "Quick Actions";

interface ProjectMeta {
  contractNo: string;
  pmName: string;
  statusRag: string;
  overallProgressPct: number;
  floatTotal?: number;
  hasP6Schedule?: boolean;
  isActive?: boolean;
}

interface CommandItem {
  id: string;
  group: CommandGroup;
  label: string;
  hint: string;
  dotColor?: string;
  tone?: "danger" | "amber" | "emerald";
  projectMeta?: ProjectMeta;
  onSelect: () => void;
}

interface SearchApiPayload {
  projects: Array<{
    id: string;
    contractNo: string;
    name: string;
    pmName: string;
    statusRag: string;
    overallProgressPct: number;
  }>;
  activities: Array<{
    id: string;
    projectId: string;
    taskCode: string;
    taskName: string;
    wbsName: string;
    totalFloatDays: number;
    physCompletePct: number;
    isCritical: boolean;
  }>;
  milestones: Array<{
    id: string;
    projectId: string;
    taskCode: string;
    taskName: string;
    milestoneCategory: string;
    plannedFinish: string;
    statusCode: string;
  }>;
  procurement: Array<{
    id: string;
    projectId: string;
    itemCode: string;
    name: string;
    vendor: string;
    status: string;
  }>;
  risks: Array<{
    id: string;
    projectId: string;
    title: string;
    severity: string;
    status: string;
  }>;
}

const FRIENDLY_NAMES: Record<string, string> = {
  "4400022064": "13.8kV Circuit Breakers",
  "4400022580": "Khaldiyah 3 Substation",
  "4400022640": "Jubail 08 Substation",
  "400044092": "Avenue R-5 Substation",
  "4400021356": "GOSP Underground Cable",
  "4400021719": "Uthmaniyah OHTL Link",
};

const SCOPES: Array<{ id: CommandScope; label: string }> = [
  { id: "ALL", label: "All" },
  { id: "PROJECTS", label: "Projects" },
  { id: "ROOMS", label: "Rooms" },
  { id: "ACTIONS", label: "Actions" },
];

const EMPTY_SUGGESTIONS = ["Materials", "Critical", "TCC", "4400022064"];

function getRagDotClass(rag?: string): string {
  if (rag === "GREEN") return "bg-[#34d399]";
  if (rag === "AMBER") return "bg-[#fbbf24]";
  return "bg-[#fb7185]";
}

function getRagBarClass(rag?: string): string {
  if (rag === "GREEN") return "bg-[#34d399]";
  if (rag === "AMBER") return "bg-[#fbbf24]";
  return "bg-[#fb7185]";
}

function shortName(raw: string): string {
  return raw.replace(/^(Eng\.?|Dr\.?|Mr\.?)\s+/i, "").trim();
}

function HighlightMatch({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const lower = text.toLowerCase();
  const qLower = q.toLowerCase();
  const idx = lower.indexOf(qLower);
  if (idx === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <span className="font-semibold text-[#fbbf24]">{text.slice(idx, idx + q.length)}</span>
      {text.slice(idx + q.length)}
    </>
  );
}

export function CommandPalette({
  open,
  onOpenChange,
  onSyncNow,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onSyncNow: () => void;
}) {
  const router = useRouter();
  const { projectsList, activeProjectId, activeProject, setActiveProjectId } = useRole();
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<CommandScope>("ALL");
  const [activeIndex, setActiveIndex] = useState(0);
  const [searching, setSearching] = useState(false);
  const [liveResults, setLiveResults] = useState<SearchApiPayload | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const itemRefs = useRef<Map<number, HTMLButtonElement>>(new Map());

  const staticItems: CommandItem[] = useMemo(() => {
    const go = (href: string) => {
      onOpenChange(false);
      router.push(href);
    };

    const sortedProjects = [...projectsList].sort((a, b) => {
      const aActive = a.id === activeProjectId ? 0 : 1;
      const bActive = b.id === activeProjectId ? 0 : 1;
      if (aActive !== bActive) return aActive - bActive;
      if (a.hasP6Schedule !== b.hasP6Schedule) return a.hasP6Schedule ? -1 : 1;
      return a.contractNo.localeCompare(b.contractNo);
    });

    const projectSwitchItems: CommandItem[] = sortedProjects.map((p) => ({
      id: `prj-${p.id}`,
      group: "Switch Project",
      label: FRIENDLY_NAMES[p.contractNo] || p.name,
      hint: `CN ${p.contractNo} · ${shortName(p.pmName)}`,
      projectMeta: {
        contractNo: p.contractNo,
        pmName: shortName(p.pmName),
        statusRag: p.statusRag,
        overallProgressPct: p.overallProgressPct,
        floatTotal: p.floatTotal,
        hasP6Schedule: p.hasP6Schedule,
        isActive: p.id === activeProjectId,
      },
      onSelect: () => {
        setActiveProjectId(p.id);
        onOpenChange(false);
      },
    }));

    return [
      ...projectSwitchItems,
      { id: "room-home", group: "Project Rooms", label: "Overview", hint: "Home & Pipeline", onSelect: () => go("/") },
      { id: "room-sched", group: "Project Rooms", label: "Schedule & Delays", hint: "Float, Lookahead & Milestones", onSelect: () => go("/schedule") },
      { id: "room-deliv", group: "Project Rooms", label: "Site & Delivery", hint: "Drawings, FAT & Outages", onSelect: () => go("/delivery") },
      { id: "room-fin", group: "Project Rooms", label: "Budget & Cash", hint: "Budget, Spend & Forecast", onSelect: () => go("/finance") },
      { id: "room-upd", group: "Project Rooms", label: "Updates & Reports", hint: "Upload P6, Notes & PDF", onSelect: () => go("/updates") },
      { id: "room-set", group: "Project Rooms", label: "Settings & Users", hint: "Team & Audit Log", onSelect: () => go("/settings") },

      { id: "sec-delays", group: "Direct Sections", label: "Delayed Tasks & Float Breakdown", hint: "Critical Path", dotColor: "bg-[#fb7185]", tone: "danger", onSelect: () => go("/schedule?tab=delays") },
      { id: "sec-look", group: "Direct Sections", label: "2-Week / 4-Week Site Lookahead", hint: "Critical Tasks", dotColor: "bg-[#fbbf24]", onSelect: () => go("/schedule?tab=lookahead") },
      { id: "sec-miles", group: "Direct Sections", label: "Key Milestones (TCC / PAC / FAC)", hint: "Tracker", dotColor: "bg-[#fbbf24]", onSelect: () => go("/schedule?tab=milestones") },
      { id: "sec-eng", group: "Direct Sections", label: "Engineering Drawings", hint: "Approve / Review", onSelect: () => go("/delivery?tab=engineering") },
      { id: "sec-mat", group: "Direct Sections", label: "Materials & FAT Packages", hint: "ABB / Siemens POs", onSelect: () => go("/delivery?tab=materials") },
      { id: "sec-out", group: "Direct Sections", label: "Outage & Commissioning Tests", hint: "SAT Readiness", onSelect: () => go("/delivery?tab=outage") },
      { id: "sec-up", group: "Direct Sections", label: "Upload P6 (.XER / .XML) or Excel", hint: "Refresh", onSelect: () => go("/updates?tab=upload") },
      { id: "sec-notes", group: "Direct Sections", label: "Manager Notes & Risk Register", hint: "Recovery Plan", dotColor: "bg-[#fb7185]", onSelect: () => go("/updates?tab=notes") },
      { id: "sec-rep", group: "Direct Sections", label: "Export Executive PDF / Excel", hint: "Reports", onSelect: () => go("/updates?tab=reports") },

      {
        id: "act-sync",
        group: "Quick Actions",
        label: "Sync Primavera P6 Now",
        hint: "Re-evaluate alerts",
        dotColor: "bg-[#fbbf24]",
        onSelect: () => {
          onSyncNow();
          onOpenChange(false);
        },
      },
      {
        id: "act-export",
        group: "Quick Actions",
        label: "Download Activities Excel (.XLSX)",
        hint: `CN ${activeProject?.contractNo || activeProjectId}`,
        dotColor: "bg-[#34d399]",
        onSelect: () => {
          onOpenChange(false);
          window.location.href = `/api/export?type=activities&format=xlsx&projectId=${encodeURIComponent(activeProjectId)}`;
        },
      },
    ];
  }, [router, onOpenChange, onSyncNow, projectsList, activeProjectId, activeProject?.contractNo, setActiveProjectId]);

  const quickLaunchTiles = useMemo(
    () => [
      {
        id: "ql-sync",
        label: "Sync P6",
        dot: "bg-[#fbbf24]",
        onClick: () => {
          onSyncNow();
          onOpenChange(false);
        },
      },
      {
        id: "ql-upload",
        label: "Upload Update",
        dot: "bg-[#34d399]",
        onClick: () => {
          onOpenChange(false);
          router.push("/updates?tab=upload");
        },
      },
      {
        id: "ql-export",
        label: "Export Excel",
        dot: "bg-[#fafafa]",
        onClick: () => {
          onOpenChange(false);
          window.location.href = `/api/export?type=activities&format=xlsx&projectId=${encodeURIComponent(activeProjectId)}`;
        },
      },
      {
        id: "ql-delays",
        label: "View Delays",
        dot: "bg-[#fb7185]",
        onClick: () => {
          onOpenChange(false);
          router.push("/schedule?tab=delays");
        },
      },
    ],
    [onSyncNow, onOpenChange, router, activeProjectId]
  );

  const resetState = () => {
    setQuery("");
    setScope("ALL");
    setActiveIndex(0);
    setLiveResults(null);
    setSearching(false);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) resetState();
    onOpenChange(nextOpen);
  };

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) return;

    const controller = new AbortController();
    let cancelled = false;
    const timer = setTimeout(async () => {
      if (!cancelled) setSearching(true);
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(trimmed)}&projectId=${encodeURIComponent(activeProjectId)}`,
          { signal: controller.signal }
        );
        if (res.ok && !cancelled) {
          const data: SearchApiPayload = await res.json();
          setLiveResults(data);
        }
      } catch {
        // Ignore aborts
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 160);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, open, activeProjectId]);

  const effectiveLiveResults = query.trim().length >= 2 ? liveResults : null;
  const effectiveSearching = query.trim().length >= 2 && searching;

  const filtered = useMemo(() => {
    const go = (href: string) => {
      onOpenChange(false);
      router.push(href);
    };

    const matchesScope = (group: CommandGroup) => {
      if (scope === "ALL") return true;
      if (scope === "PROJECTS") return group === "Switch Project";
      if (scope === "ROOMS") return group === "Project Rooms" || group === "Direct Sections";
      return group === "Quick Actions" || group === "Direct Sections";
    };

    const q = query.trim().toLowerCase();
    const staticFiltered = staticItems.filter((i) => {
      if (!matchesScope(i.group)) return false;
      if (!q) return true;
      return (
        i.label.toLowerCase().includes(q) ||
        i.hint.toLowerCase().includes(q) ||
        i.group.toLowerCase().includes(q)
      );
    });

    if (!effectiveLiveResults || q.length < 2) {
      return staticFiltered;
    }

    const liveItems: CommandItem[] = [];
    const seenIds = new Set(staticFiltered.map((i) => i.id));

    if (scope === "ALL" || scope === "PROJECTS") {
      for (const p of effectiveLiveResults.projects || []) {
        const pid = `prj-${p.id}`;
        if (!seenIds.has(pid)) {
          seenIds.add(pid);
          const fullProj = projectsList.find((item) => item.id === p.id);
          liveItems.push({
            id: pid,
            group: "Switch Project",
            label: FRIENDLY_NAMES[p.contractNo] || p.name,
            hint: `CN ${p.contractNo} · ${shortName(p.pmName)}`,
            projectMeta: {
              contractNo: p.contractNo,
              pmName: shortName(p.pmName),
              statusRag: p.statusRag,
              overallProgressPct: p.overallProgressPct,
              floatTotal: fullProj?.floatTotal,
              hasP6Schedule: fullProj?.hasP6Schedule,
              isActive: p.id === activeProjectId,
            },
            onSelect: () => {
              setActiveProjectId(p.id);
              onOpenChange(false);
            },
          });
        }
      }
    }

    if (scope === "ALL") {
      for (const a of effectiveLiveResults.activities || []) {
        const floatBadge = a.totalFloatDays < 0 ? `${a.totalFloatDays}d` : `${Math.round(a.physCompletePct)}%`;
        liveItems.push({
          id: `act-${a.id}`,
          group: "P6 Tasks & Delays",
          label: `${a.taskCode} — ${a.taskName}`,
          hint: floatBadge,
          dotColor: a.totalFloatDays < 0 ? "bg-[#fb7185]" : "bg-[#34d399]",
          tone: a.totalFloatDays < 0 ? "danger" : "emerald",
          onSelect: () => go(a.isCritical || a.totalFloatDays < 0 ? "/schedule?tab=delays" : "/schedule?tab=lookahead"),
        });
      }

      for (const m of effectiveLiveResults.milestones || []) {
        liveItems.push({
          id: `mil-${m.id}`,
          group: "Milestones (TCC / PAC / FAC)",
          label: `${m.taskCode} — ${m.taskName}`,
          hint: `${m.milestoneCategory || "Milestone"}${m.plannedFinish ? ` · ${m.plannedFinish}` : ""}`,
          dotColor: "bg-[#fbbf24]",
          onSelect: () => go("/schedule?tab=milestones"),
        });
      }

      for (const pr of effectiveLiveResults.procurement || []) {
        liveItems.push({
          id: `proc-${pr.id}`,
          group: "Materials & FAT",
          label: `${pr.itemCode} — ${pr.name}`,
          hint: `${pr.vendor} · ${pr.status.replace(/_/g, " ")}`,
          dotColor: "bg-[#fafafa]",
          onSelect: () => go("/delivery?tab=materials"),
        });
      }

      for (const r of effectiveLiveResults.risks || []) {
        liveItems.push({
          id: `rsk-${r.id}`,
          group: "Risks & Alerts",
          label: r.title,
          hint: `${r.severity} · ${r.status}`,
          dotColor: r.severity === "CRITICAL" ? "bg-[#fb7185]" : "bg-[#fbbf24]",
          tone: r.severity === "CRITICAL" ? "danger" : "amber",
          onSelect: () => go("/updates?tab=notes"),
        });
      }
    }

    return [...liveItems, ...staticFiltered];
  }, [staticItems, effectiveLiveResults, query, scope, router, onOpenChange, setActiveProjectId, projectsList, activeProjectId]);

  const safeActiveIndex = filtered.length ? Math.min(activeIndex, filtered.length - 1) : 0;

  useEffect(() => {
    const el = itemRefs.current.get(safeActiveIndex);
    if (el) el.scrollIntoView({ block: "nearest" });
  }, [safeActiveIndex, filtered.length]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => (filtered.length ? (i + 1) % filtered.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0));
    } else if (e.key === "Tab") {
      e.preventDefault();
      setActiveIndex(0);
      setScope((prev) => {
        const idx = SCOPES.findIndex((s) => s.id === prev);
        const dir = e.shiftKey ? -1 : 1;
        return SCOPES[(idx + dir + SCOPES.length) % SCOPES.length].id;
      });
    } else if (e.key === "Enter" && filtered[safeActiveIndex]) {
      e.preventDefault();
      filtered[safeActiveIndex].onSelect();
    }
  };

  const groups = Array.from(new Set(filtered.map((i) => i.group)));
  const activeCnDisplay = activeProject?.contractNo || activeProjectId;
  const showQuickLaunch = !query.trim() && scope === "ALL";

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        hideCloseButton
        className="p-0 gap-0 overflow-hidden max-w-2xl rounded-2xl border border-white/[0.1] bg-[#111113]/96 backdrop-blur-2xl shadow-[0_32px_96px_-18px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.08)]"
        aria-label="Command Palette"
      >
        <DialogTitle className="sr-only">Command Palette</DialogTitle>

        {/* Clean icon-free search bar */}
        <div className="flex items-center gap-3 border-b border-white/[0.06] px-5 py-4">
          <input
            ref={inputRef}
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search CN, tasks, milestones, or jump..."
            className="min-w-0 flex-1 bg-transparent text-[15px] text-[#fafafa] placeholder:text-[#8e8e96]/80 focus:outline-none"
          />
          <div className="flex items-center gap-1.5 shrink-0">
            {effectiveSearching && (
              <span className="h-2 w-2 rounded-full bg-[#fbbf24] animate-status-pulse mr-1" />
            )}
            {query.length > 0 && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setQuery("");
                  setLiveResults(null);
                  setActiveIndex(0);
                  inputRef.current?.focus();
                }}
                className="rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-1 text-[10.5px] font-medium text-zinc-400 transition-colors hover:bg-white/[0.09] hover:text-white cursor-pointer"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={() => handleOpenChange(false)}
              className="rounded-md border border-white/[0.1] bg-white/[0.04] px-2 py-1 font-mono text-[10px] font-medium text-zinc-400 transition-colors hover:bg-white/[0.09] hover:text-white cursor-pointer"
            >
              ESC
            </button>
          </div>
        </div>

        {/* Capsule scope strip */}
        <div className="flex items-center justify-between gap-2 border-b border-white/[0.05] px-5 py-2.5">
          <div className="flex items-center gap-1 overflow-x-auto">
            {SCOPES.map((s) => {
              const selected = scope === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setScope(s.id);
                    setActiveIndex(0);
                    inputRef.current?.focus();
                  }}
                  className={cn(
                    "shrink-0 rounded-md px-2.5 py-1 text-[11.5px] font-medium transition-all duration-150 cursor-pointer",
                    selected
                      ? "bg-[#1e1e22] text-[#fafafa] shadow-[0_1px_2px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.09)]"
                      : "text-[#8e8e96] hover:bg-white/[0.05] hover:text-zinc-200"
                  )}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
          {activeCnDisplay && (
            <div className="hidden sm:flex items-center gap-1.5 rounded-md border border-white/[0.07] bg-white/[0.03] px-2 py-1 text-[11px] text-[#8e8e96] shrink-0">
              <span className={cn("h-1.5 w-1.5 rounded-full", getRagDotClass(activeProject?.statusRag))} />
              <span className="font-mono tabular-nums text-zinc-300">CN {activeCnDisplay}</span>
            </div>
          )}
        </div>

        {/* Results */}
        <div className="palette-scroll max-h-[min(410px,60vh)] overflow-y-auto p-3 space-y-3">
          {showQuickLaunch && (
            <div className="flex flex-wrap items-center gap-2 px-2 pb-1">
              {quickLaunchTiles.map((tile) => (
                <button
                  key={tile.id}
                  type="button"
                  onClick={tile.onClick}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.035] px-3 py-1.5 text-xs font-medium text-zinc-200 transition-all duration-150 hover:border-white/[0.16] hover:bg-white/[0.08] hover:text-white active:scale-[0.98] cursor-pointer"
                >
                  <span className={cn("h-1.5 w-1.5 rounded-full", tile.dot)} />
                  <span>{tile.label}</span>
                </button>
              ))}
            </div>
          )}

          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 py-10 px-4 text-center">
              <p className="text-sm font-medium text-zinc-200">
                {effectiveSearching ? "Searching P6 schedule…" : `No matches for "${query}"`}
              </p>
              {!effectiveSearching && (
                <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                  {EMPTY_SUGGESTIONS.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => {
                        setScope("ALL");
                        setQuery(term);
                        inputRef.current?.focus();
                      }}
                      className="rounded-md border border-white/[0.09] bg-white/[0.04] px-2.5 py-1 font-mono text-[11px] text-zinc-300 transition-colors hover:border-white/[0.2] hover:bg-white/[0.08] cursor-pointer"
                    >
                      {term}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {groups.map((grp) => (
                <div key={grp}>
                  <div className="flex items-center justify-between px-3 pb-1 text-[11px] font-medium text-[#8e8e96]">
                    <span>{grp}</span>
                    {grp === "Switch Project" && (
                      <span className="font-mono text-[10px] text-zinc-500 tabular-nums">
                        {filtered.filter((f) => f.group === grp).length} contracts
                      </span>
                    )}
                  </div>
                  <div className="space-y-0.5">
                    {filtered
                      .filter((i) => i.group === grp)
                      .map((item) => {
                        const idx = filtered.findIndex((f) => f.id === item.id);
                        const isActive = idx === safeActiveIndex;

                        if (item.projectMeta) {
                          const pm = item.projectMeta;
                          const pct = Math.min(100, Math.max(0, pm.overallProgressPct));
                          const hasNegFloat = typeof pm.floatTotal === "number" && pm.floatTotal < 0;
                          return (
                            <button
                              key={item.id}
                              ref={(el) => {
                                if (el) itemRefs.current.set(idx, el);
                                else itemRefs.current.delete(idx);
                              }}
                              type="button"
                              onMouseEnter={() => setActiveIndex(idx)}
                              onClick={item.onSelect}
                              className={cn(
                                "flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-all duration-100 cursor-pointer",
                                isActive ? "bg-white/[0.075] text-white" : "text-zinc-200 hover:bg-white/[0.04]"
                              )}
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <span className={cn("h-2 w-2 shrink-0 rounded-full", getRagDotClass(pm.statusRag))} />
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="truncate text-[13.5px] font-medium">
                                      <HighlightMatch text={item.label} query={query} />
                                    </span>
                                    {pm.isActive && (
                                      <span className="rounded-md bg-emerald-400/12 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                                        Active
                                      </span>
                                    )}
                                    <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 font-mono text-[9px] text-zinc-400">
                                      {pm.hasP6Schedule ? "P6" : "XLS"}
                                    </span>
                                  </div>
                                  <div className="truncate text-xs text-[#8e8e96]">
                                    <span className="font-mono tabular-nums">
                                      CN <HighlightMatch text={pm.contractNo} query={query} />
                                    </span>
                                    <span> · </span>
                                    <HighlightMatch text={pm.pmName} query={query} />
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-3 shrink-0">
                                <div className="hidden sm:flex items-center gap-2">
                                  {hasNegFloat && (
                                    <span className="font-mono text-[11px] text-[#fb7185] tabular-nums">
                                      {pm.floatTotal}d
                                    </span>
                                  )}
                                  <div className="h-1 w-12 overflow-hidden rounded-full bg-white/[0.08]">
                                    <div
                                      className={cn("h-full rounded-full", getRagBarClass(pm.statusRag))}
                                      style={{ width: `${Math.max(4, pct)}%` }}
                                    />
                                  </div>
                                  <span className="w-8 text-right font-mono text-[11px] text-zinc-300 tabular-nums">
                                    {pct.toFixed(0)}%
                                  </span>
                                </div>
                                {isActive && (
                                  <span className="font-mono text-[11px] text-zinc-400">↵</span>
                                )}
                              </div>
                            </button>
                          );
                        }

                        return (
                          <button
                            key={item.id}
                            ref={(el) => {
                              if (el) itemRefs.current.set(idx, el);
                              else itemRefs.current.delete(idx);
                            }}
                            type="button"
                            onMouseEnter={() => setActiveIndex(idx)}
                            onClick={item.onSelect}
                            className={cn(
                              "flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-[13.5px] transition-all duration-100 cursor-pointer",
                              isActive ? "bg-white/[0.075] text-white" : "text-zinc-300 hover:bg-white/[0.04]"
                            )}
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              {item.dotColor && (
                                <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", item.dotColor)} />
                              )}
                              <span className="truncate font-medium">
                                <HighlightMatch text={item.label} query={query} />
                              </span>
                            </span>
                            <span className="flex items-center gap-2.5 shrink-0">
                              <span
                                className={cn(
                                  "font-mono text-[11.5px] tabular-nums",
                                  item.tone === "danger"
                                    ? "text-[#fb7185]"
                                    : item.tone === "amber"
                                      ? "text-[#fbbf24]"
                                      : item.tone === "emerald"
                                        ? "text-[#34d399]"
                                        : "text-[#8e8e96]"
                                )}
                              >
                                {item.hint}
                              </span>
                              {isActive && (
                                <span className="hidden sm:inline font-mono text-[11px] text-zinc-400">↵</span>
                              )}
                            </span>
                          </button>
                        );
                      })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Minimal footer */}
        <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] bg-white/[0.015] px-5 py-2.5 text-[11px] text-[#8e8e96]">
          <span>↑↓ Navigate · Tab Filter · ↵ Open · ESC Close</span>
          <span className="hidden sm:inline font-mono tabular-nums">
            {query.trim().length >= 2 ? "Live P6 Search" : `${filtered.length} items`}
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
