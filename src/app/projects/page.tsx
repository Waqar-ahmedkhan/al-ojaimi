"use client";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArchiveRestore, ArrowUpRight, Plus, Search, Trash2 } from "lucide-react";
import { useRole } from "@/context/RoleContext";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { ArchivedBadge, ProgramBadge, RagBadge } from "@/components/ui/Badges";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { ArchiveConfirmDialog } from "@/components/ui/ArchiveConfirmDialog";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fmtPct, fmtSAR } from "@/lib/evm";
import type { ProgramDto, ProjectDto } from "@/types/pms";

const FRIENDLY_NAMES: Record<string, string> = {
  "4400022064": "13.8kV Circuit Breakers",
  "4400022580": "Khaldiyah 3 Substation",
  "4400022640": "Jubail 08 Substation",
  "400044092": "Avenue R-5 Substation",
  "4400021356": "GOSP Underground Cable",
  "4400021719": "Uthmaniyah OHTL Link",
};

export default function ProjectsDirectoryPage() {
  const router = useRouter();
  const { actorHeaders, canManageEntities, canArchive, setActiveProjectId, refreshKey } = useRole();
  const [projects, setProjects] = useState<ProjectDto[]>([]);
  const [programs, setPrograms] = useState<ProgramDto[]>([]);
  const [search, setSearch] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [openCreate, setOpenCreate] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<ProjectDto | null>(null);
  const [form, setForm] = useState({
    contractNo: "",
    name: "",
    programId: "PRG-SS",
    pmName: "Eng. Mohammed Salah",
    peName: "Eng. Tariq Al-Harbi",
    budgetBac: "120000000",
    projectValue: "135000000",
    baselineFinish: "2027-12-31",
    summary: "",
  });

  const load = useCallback(async () => {
    const [pRes, prgRes] = await Promise.all([
      fetch(`/api/projects?includeArchived=${showArchived}`),
      fetch("/api/programs"),
    ]);
    if (pRes.ok) setProjects(await pRes.json());
    if (prgRes.ok) setPrograms(await prgRes.json());
  }, [showArchived]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter(
      (p) => !q || p.name.toLowerCase().includes(q) || p.contractNo.toLowerCase().includes(q) || p.pmName.toLowerCase().includes(q)
    );
  }, [projects, search]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...actorHeaders() },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      setOpenCreate(false);
      await load();
    }
  };

  const handleArchive = async () => {
    if (!archiveTarget) return;
    await fetch(`/api/projects/${archiveTarget.id}`, { method: "DELETE", headers: actorHeaders() });
    await load();
  };

  const handleRestore = async (id: string) => {
    await fetch(`/api/projects/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...actorHeaders() },
      body: JSON.stringify({ restore: true }),
    });
    await load();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:max-w-xs">
            <Search className="absolute left-2.5 top-2 h-4 w-4 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by CN, name, or PM..." className="h-8 pl-8 text-xs" />
          </div>
          <Badge variant="outline" className="font-mono text-[11px] tabular-nums">
            {projects.length} contracts
          </Badge>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <Switch id="arch-projects" checked={showArchived} onCheckedChange={setShowArchived} />
            <Label htmlFor="arch-projects" className="cursor-pointer text-xs text-muted-foreground">Show Archived</Label>
          </div>
          {canManageEntities && (
            <Dialog open={openCreate} onOpenChange={setOpenCreate}>
              <DialogTrigger asChild>
                <Button size="sm">
                  <Plus className="h-4 w-4" />
                  Create Project
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Create New Project</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleCreate} className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>Contract No. (CN)</Label>
                      <Input required value={form.contractNo} onChange={(e) => setForm({ ...form, contractNo: e.target.value })} placeholder="4400023100" />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Program</Label>
                      <Select value={form.programId} onValueChange={(v) => setForm({ ...form, programId: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {programs.map((prg) => (
                            <SelectItem key={prg.id} value={prg.id}>{prg.code} — {prg.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Project Name</Label>
                    <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Dammam North 115/13.8kV S/S" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>Project Manager</Label>
                      <Input value={form.pmName} onChange={(e) => setForm({ ...form, pmName: e.target.value })} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Project Engineer</Label>
                      <Input value={form.peName} onChange={(e) => setForm({ ...form, peName: e.target.value })} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>Contract Value (SAR)</Label>
                      <Input type="number" value={form.projectValue} onChange={(e) => setForm({ ...form, projectValue: e.target.value })} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Budget BAC (SAR)</Label>
                      <Input type="number" value={form.budgetBac} onChange={(e) => setForm({ ...form, budgetBac: e.target.value })} />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Scope Summary</Label>
                    <Textarea value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} />
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setOpenCreate(false)}>Cancel</Button>
                    <Button type="submit">Create Project</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            No matching contracts found.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((p) => {
            const title = FRIENDLY_NAMES[p.contractNo] || p.name;
            return (
              <Card
                key={p.id}
                onClick={() => {
                  setActiveProjectId(p.id);
                  router.push("/");
                }}
                className={`group cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-700 hover:bg-zinc-900/60 ${
                  p.archivedAt ? "opacity-65" : ""
                }`}
              >
                <CardContent className="p-4 space-y-4">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] font-mono text-xs font-semibold text-zinc-200">
                        {p.program?.code || "S/S"}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-semibold text-foreground">{title}</span>
                          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground" />
                        </div>
                        <div className="font-mono text-xs text-muted-foreground">CN {p.contractNo}</div>
                      </div>
                    </div>
                    <RagBadge status={p.statusRag} />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <ProgramBadge code={p.program?.code || "S/S"} />
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {p.hasP6Schedule ? `P6 • ${p.totalActivities.toLocaleString("en-US")}` : "Excel Only"}
                    </Badge>
                    {p.archivedAt && <ArchivedBadge />}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">Progress</span>
                      <span className="font-mono font-semibold tabular-nums">{fmtPct(p.overallProgressPct, 1)}</span>
                    </div>
                    <Progress
                      value={p.overallProgressPct}
                      indicatorClassName={
                        p.statusRag === "RED" ? "bg-red-500" : p.statusRag === "AMBER" ? "bg-amber-500" : "bg-emerald-500"
                      }
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2 border-t border-border pt-3 text-xs">
                    <div>
                      <div className="text-muted-foreground">Budget</div>
                      <div className="mt-0.5 font-mono font-semibold tabular-nums">{fmtSAR(p.budgetBac, true)}</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">SPI</div>
                      <div className="mt-0.5 font-mono font-semibold tabular-nums">{p.spi.toFixed(2)}</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Float</div>
                      <div className={`mt-0.5 font-mono font-semibold tabular-nums ${p.floatTotal < 0 ? "text-red-400" : "text-emerald-400"}`}>
                        {p.floatTotal}d
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground" onClick={(e) => e.stopPropagation()}>
                    <span className="flex min-w-0 items-center gap-2">
                      <UserAvatar name={p.pmName} size="xs" />
                      <span className="truncate">{p.pmName}</span>
                    </span>
                    {p.archivedAt ? (
                      <Button variant="outline" size="sm" className="h-7 px-2 text-xs" onClick={() => handleRestore(p.id)}>
                        <ArchiveRestore className="h-3.5 w-3.5" />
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
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <ArchiveConfirmDialog
        open={Boolean(archiveTarget)}
        onOpenChange={(o) => !o && setArchiveTarget(null)}
        entityType="Project"
        entityName={archiveTarget?.name || ""}
        onConfirm={handleArchive}
      />
    </div>
  );
}
