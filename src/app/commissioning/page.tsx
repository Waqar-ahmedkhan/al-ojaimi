"use client";
import React, { useCallback, useEffect, useState } from "react";
import { ArchiveRestore, Plus, Trash2 } from "lucide-react";
import { useRole } from "@/context/RoleContext";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { ArchivedBadge, StatusPill } from "@/components/ui/Badges";
import { ArchiveConfirmDialog } from "@/components/ui/ArchiveConfirmDialog";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { CommissioningTestDto, ProjectDto } from "@/types/pms";

export default function CommissioningPage() {
  const { actorHeaders, canManageEntities, canArchive, refreshKey } = useRole();
  const [tests, setTests] = useState<CommissioningTestDto[]>([]);
  const [projects, setProjects] = useState<ProjectDto[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [openCreate, setOpenCreate] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<CommissioningTestDto | null>(null);
  const [form, setForm] = useState({
    projectId: "4400022064",
    testCode: "",
    title: "",
    systemName: "115/13.8kV GIS",
    milestoneTag: "SAT",
    status: "PENDING",
    plannedDate: "2027-11-15",
    engineer: "Testing & Commissioning Lead",
  });

  const load = useCallback(async () => {
    const [r1, r2] = await Promise.all([
      fetch(`/api/commissioning?includeArchived=${showArchived}`),
      fetch("/api/projects"),
    ]);
    if (r1.ok) setTests(await r1.json());
    if (r2.ok) {
      const list: ProjectDto[] = await r2.json();
      setProjects(list);
      if (list.length > 0) {
        setForm((prev) =>
          list.some((p) => p.id === prev.projectId) ? prev : { ...prev, projectId: list[0].id }
        );
      }
    }
  }, [showArchived]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/commissioning", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...actorHeaders() },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      setOpenCreate(false);
      setForm({ ...form, testCode: "", title: "" });
      await load();
    }
  };

  const handleArchive = async () => {
    if (!archiveTarget) return;
    await fetch(`/api/commissioning/${archiveTarget.id}`, { method: "DELETE", headers: actorHeaders() });
    await load();
  };

  const handleRestore = async (id: string) => {
    await fetch(`/api/commissioning/${id}`, {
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
          <h1 className="text-2xl font-semibold tracking-tight">Testing &amp; Commissioning</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Site Acceptance Tests (SAT), protection relay checks, energization, and TCC / PAC / FAC sign-offs
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Switch id="arch-comm" checked={showArchived} onCheckedChange={setShowArchived} />
            <Label htmlFor="arch-comm" className="cursor-pointer text-xs text-muted-foreground">Show Archived</Label>
          </div>
          {canManageEntities && (
            <Dialog open={openCreate} onOpenChange={setOpenCreate}>
              <DialogTrigger asChild>
                <Button size="sm"><Plus className="h-4 w-4" /> Add Commissioning Test</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Add Commissioning Test</DialogTitle></DialogHeader>
                <form onSubmit={handleCreate} className="space-y-3">
                  <div className="space-y-1.5">
                    <Label>Project</Label>
                    <Select value={form.projectId} onValueChange={(v) => setForm({ ...form, projectId: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name} ({p.contractNo})</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>Test Code</Label>
                      <Input required value={form.testCode} onChange={(e) => setForm({ ...form, testCode: e.target.value })} placeholder="KH3-SAT-TRF-02" />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Milestone Gate</Label>
                      <Select value={form.milestoneTag} onValueChange={(v) => setForm({ ...form, milestoneTag: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="SAT">SAT</SelectItem>
                          <SelectItem value="TCC">TCC</SelectItem>
                          <SelectItem value="PAC">PAC</SelectItem>
                          <SelectItem value="FAC">FAC</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Test Title</Label>
                    <Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Transformer Buchholz & OLTC Trip Verification" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>System</Label>
                      <Input value={form.systemName} onChange={(e) => setForm({ ...form, systemName: e.target.value })} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Planned Date</Label>
                      <Input type="date" value={form.plannedDate} onChange={(e) => setForm({ ...form, plannedDate: e.target.value })} />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setOpenCreate(false)}>Cancel</Button>
                    <Button type="submit">Save Test</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Test Code</TableHead>
                <TableHead>Title</TableHead>
                <TableHead>Project</TableHead>
                <TableHead>System</TableHead>
                <TableHead>Gate</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Planned Date</TableHead>
                <TableHead>Lead Engineer</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {tests.map((t) => (
                <TableRow key={t.id}>
                  <TableCell className="font-mono text-xs">{t.testCode}</TableCell>
                  <TableCell className="font-medium">
                    {t.title} {t.archivedAt && <span className="ml-1"><ArchivedBadge /></span>}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{t.project?.name || t.projectId}</TableCell>
                  <TableCell className="text-xs">{t.systemName}</TableCell>
                  <TableCell><Badge variant="outline">{t.milestoneTag}</Badge></TableCell>
                  <TableCell><StatusPill status={t.status} /></TableCell>
                  <TableCell className="font-mono text-xs tabular-nums">{t.plannedDate || "—"}</TableCell>
                  <TableCell className="text-xs">{t.engineer}</TableCell>
                  <TableCell className="text-right">
                    {t.archivedAt ? (
                      <Button variant="outline" size="sm" className="h-7 px-2 text-xs" onClick={() => handleRestore(t.id)}>
                        <ArchiveRestore className="h-3.5 w-3.5" /> Restore
                      </Button>
                    ) : (
                      canArchive && (
                        <Button variant="ghost" size="sm" aria-label={`Delete ${t.testCode}`} className="h-7 px-2 text-muted-foreground hover:text-destructive" onClick={() => setArchiveTarget(t)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <ArchiveConfirmDialog
        open={Boolean(archiveTarget)}
        onOpenChange={(o) => !o && setArchiveTarget(null)}
        entityType="Commissioning Test"
        entityName={archiveTarget ? `${archiveTarget.testCode} — ${archiveTarget.title}` : ""}
        onConfirm={handleArchive}
      />
    </div>
  );
}
