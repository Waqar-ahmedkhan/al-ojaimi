"use client";
import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArchiveRestore, ArrowRight, Plus, Trash2 } from "lucide-react";
import { useRole } from "@/context/RoleContext";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ArchivedBadge, ProgramBadge, RagBadge } from "@/components/ui/Badges";
import { ArchiveConfirmDialog } from "@/components/ui/ArchiveConfirmDialog";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fmtSAR } from "@/lib/evm";
import type { ProgramDto, ProjectDto } from "@/types/pms";

type ProgramWithProjects = ProgramDto & { projects?: ProjectDto[] };

export default function ProgramsPage() {
  const { actorHeaders, canManageEntities, canArchive, refreshKey } = useRole();
  const [programs, setPrograms] = useState<ProgramWithProjects[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [openCreate, setOpenCreate] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<ProgramDto | null>(null);
  const [form, setForm] = useState({ code: "S/S", name: "", description: "" });

  const load = useCallback(async () => {
    const res = await fetch(`/api/programs?includeArchived=${showArchived}`);
    if (res.ok) setPrograms(await res.json());
  }, [showArchived]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/programs", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...actorHeaders() },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      setOpenCreate(false);
      setForm({ code: "S/S", name: "", description: "" });
      await load();
    }
  };

  const handleArchive = async () => {
    if (!archiveTarget) return;
    await fetch(`/api/programs/${archiveTarget.id}`, { method: "DELETE", headers: actorHeaders() });
    await load();
  };

  const handleRestore = async (id: string) => {
    await fetch(`/api/programs/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...actorHeaders() },
      body: JSON.stringify({ restore: true }),
    });
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Programs (S/S • UG • OHTL)</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Program segmentation across Substation, Underground Cable, and Overhead Transmission Lines
          </p>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <Switch id="arch-programs" checked={showArchived} onCheckedChange={setShowArchived} />
            <Label htmlFor="arch-programs" className="cursor-pointer text-xs text-muted-foreground">
              Show Archived
            </Label>
          </div>
          {canManageEntities && (
            <Dialog open={openCreate} onOpenChange={setOpenCreate}>
              <DialogTrigger asChild>
                <Button size="sm">
                  <Plus className="h-4 w-4" />
                  Create Program
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Create Program</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleCreate} className="space-y-3">
                  <div className="space-y-1.5">
                    <Label>Program Type</Label>
                    <Select value={form.code} onValueChange={(v) => setForm({ ...form, code: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="S/S">S/S (Substation)</SelectItem>
                        <SelectItem value="UG">UG (Underground)</SelectItem>
                        <SelectItem value="OHTL">OHTL (Overhead Transmission Line)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Program Name</Label>
                    <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g., 380kV Substation Expansion" />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Description</Label>
                    <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setOpenCreate(false)}>Cancel</Button>
                    <Button type="submit">Save Program</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {programs.map((prg) => {
          const projs = prg.projects || [];
          const budget = projs.reduce((s, p) => s + p.budgetBac, 0);
          const value = projs.reduce((s, p) => s + p.projectValue, 0);
          return (
            <Card key={prg.id} className={prg.archivedAt ? "opacity-70 bg-slate-50 dark:bg-slate-900/50" : ""}>
              <CardHeader className="flex flex-row items-start justify-between gap-2 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <ProgramBadge code={prg.code} />
                    {prg.archivedAt && <ArchivedBadge />}
                  </div>
                  <CardTitle className="mt-2 text-base">{prg.name}</CardTitle>
                  <CardDescription className="mt-1">{prg.description}</CardDescription>
                </div>
                {prg.archivedAt ? (
                  <Button variant="outline" size="sm" onClick={() => handleRestore(prg.id)}>
                    <ArchiveRestore className="h-3.5 w-3.5" />
                    Restore
                  </Button>
                ) : (
                  canArchive && (
                    <Button variant="ghost" size="sm" aria-label={`Delete ${prg.name}`} className="text-muted-foreground hover:text-destructive" onClick={() => setArchiveTarget(prg)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )
                )}
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-3 border-t border-border pt-3 text-xs">
                  <div>
                    <div className="text-muted-foreground">Total Value</div>
                    <div className="mt-0.5 font-mono font-semibold tabular-nums">{fmtSAR(value, true)}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Total Budget</div>
                    <div className="mt-0.5 font-mono font-semibold tabular-nums">{fmtSAR(budget, true)}</div>
                  </div>
                </div>

                <div className="space-y-2 border-t border-border pt-3">
                  <div className="text-xs font-medium text-muted-foreground">Assigned Contracts ({projs.length})</div>
                  {projs.length === 0 ? (
                    <div className="text-xs text-muted-foreground">No projects assigned to this program yet.</div>
                  ) : (
                    <div className="divide-y divide-border rounded-lg border border-border">
                      {projs.map((p) => (
                        <Link
                          key={p.id}
                          href={`/projects/${p.id}`}
                          className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-muted/50 transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="font-medium truncate">{p.name}</div>
                            <div className="font-mono text-[11px] text-muted-foreground">CN {p.contractNo}</div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <RagBadge status={p.statusRag} />
                            <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <ArchiveConfirmDialog
        open={Boolean(archiveTarget)}
        onOpenChange={(o) => !o && setArchiveTarget(null)}
        entityType="Program"
        entityName={archiveTarget?.name || ""}
        onConfirm={handleArchive}
      />
    </div>
  );
}
