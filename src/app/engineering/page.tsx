"use client";
import React, { useCallback, useEffect, useState } from "react";
import { ArchiveRestore, Plus, Trash2 } from "lucide-react";
import { useRole } from "@/context/RoleContext";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ArchivedBadge, StatusPill } from "@/components/ui/Badges";
import { ArchiveConfirmDialog } from "@/components/ui/ArchiveConfirmDialog";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { EngineeringDocDto, ProjectDto } from "@/types/pms";

export default function EngineeringPage() {
  const { actorHeaders, canManageEntities, canArchive, refreshKey } = useRole();
  const [docs, setDocs] = useState<EngineeringDocDto[]>([]);
  const [projects, setProjects] = useState<ProjectDto[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [projectFilter, setProjectFilter] = useState("ALL");
  const [openCreate, setOpenCreate] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<EngineeringDocDto | null>(null);
  const [form, setForm] = useState({
    projectId: "4400022064",
    docCode: "",
    title: "",
    discipline: "Protection & Control",
    revision: "Rev A",
    status: "IN_REVIEW",
    plannedDate: "2026-09-15",
    owner: "Lead Protection Eng.",
  });

  const load = useCallback(async () => {
    const [dRes, pRes] = await Promise.all([
      fetch(`/api/engineering?includeArchived=${showArchived}`),
      fetch("/api/projects"),
    ]);
    if (dRes.ok) setDocs(await dRes.json());
    if (pRes.ok) {
      const list: ProjectDto[] = await pRes.json();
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

  const filtered = docs.filter((d) => projectFilter === "ALL" || d.projectId === projectFilter);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/engineering", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...actorHeaders() },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      setOpenCreate(false);
      setForm({ ...form, docCode: "", title: "" });
      await load();
    }
  };

  const handleArchive = async () => {
    if (!archiveTarget) return;
    await fetch(`/api/engineering/${archiveTarget.id}`, { method: "DELETE", headers: actorHeaders() });
    await load();
  };

  const handleRestore = async (id: string) => {
    await fetch(`/api/engineering/${id}`, {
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
          <h1 className="text-2xl font-semibold tracking-tight">Engineering &amp; Design Register</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Drawings, CT/PT performance studies, relay settings, and SEC engineering submittals
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Switch id="arch-eng" checked={showArchived} onCheckedChange={setShowArchived} />
            <Label htmlFor="arch-eng" className="cursor-pointer text-xs text-muted-foreground">Show Archived</Label>
          </div>
          {canManageEntities && (
            <Dialog open={openCreate} onOpenChange={setOpenCreate}>
              <DialogTrigger asChild>
                <Button size="sm"><Plus className="h-4 w-4" /> Add Document</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Add Engineering Document</DialogTitle></DialogHeader>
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
                      <Label>Doc Code</Label>
                      <Input required value={form.docCode} onChange={(e) => setForm({ ...form, docCode: e.target.value })} placeholder="KH3-ED-GIS-022" />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Discipline</Label>
                      <Input value={form.discipline} onChange={(e) => setForm({ ...form, discipline: e.target.value })} />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Title</Label>
                    <Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="115kV GIS Bay Protection Schematic" />
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="space-y-1.5">
                      <Label>Revision</Label>
                      <Input value={form.revision} onChange={(e) => setForm({ ...form, revision: e.target.value })} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Status</Label>
                      <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="IN_REVIEW">In Review</SelectItem>
                          <SelectItem value="APPROVED">Approved</SelectItem>
                          <SelectItem value="SUBMITTED">Submitted</SelectItem>
                          <SelectItem value="OVERDUE">Overdue</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Planned Date</Label>
                      <Input type="date" value={form.plannedDate} onChange={(e) => setForm({ ...form, plannedDate: e.target.value })} />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setOpenCreate(false)}>Cancel</Button>
                    <Button type="submit">Save Document</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      <Card>
        <CardContent className="p-4 space-y-4">
          <Select value={projectFilter} onValueChange={setProjectFilter}>
            <SelectTrigger className="w-[260px]"><SelectValue placeholder="Filter by project" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Projects</SelectItem>
              {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name} ({p.contractNo})</SelectItem>)}
            </SelectContent>
          </Select>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Doc Code</TableHead>
                <TableHead>Title</TableHead>
                <TableHead>Project</TableHead>
                <TableHead>Discipline</TableHead>
                <TableHead>Rev</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Planned</TableHead>
                <TableHead>Owner</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((d) => (
                <TableRow key={d.id}>
                  <TableCell className="font-mono text-xs">{d.docCode}</TableCell>
                  <TableCell className="font-medium">
                    {d.title} {d.archivedAt && <span className="ml-1"><ArchivedBadge /></span>}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{d.project?.name || d.projectId}</TableCell>
                  <TableCell className="text-xs">{d.discipline}</TableCell>
                  <TableCell className="font-mono text-xs">{d.revision}</TableCell>
                  <TableCell><StatusPill status={d.status} /></TableCell>
                  <TableCell className="font-mono text-xs tabular-nums">{d.plannedDate || "—"}</TableCell>
                  <TableCell className="text-xs">{d.owner}</TableCell>
                  <TableCell className="text-right">
                    {d.archivedAt ? (
                      <Button variant="outline" size="sm" className="h-7 px-2 text-xs" onClick={() => handleRestore(d.id)}>
                        <ArchiveRestore className="h-3.5 w-3.5" /> Restore
                      </Button>
                    ) : (
                      canArchive && (
                        <Button variant="ghost" size="sm" aria-label={`Delete ${d.docCode}`} className="h-7 px-2 text-muted-foreground hover:text-destructive" onClick={() => setArchiveTarget(d)}>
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
        entityType="Engineering Document"
        entityName={archiveTarget ? `${archiveTarget.docCode} — ${archiveTarget.title}` : ""}
        onConfirm={handleArchive}
      />
    </div>
  );
}
