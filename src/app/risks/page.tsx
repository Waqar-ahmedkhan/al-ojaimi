"use client";
import React, { useCallback, useEffect, useState } from "react";
import { ArchiveRestore, Plus, Trash2 } from "lucide-react";
import { useRole } from "@/context/RoleContext";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { ArchivedBadge, SeverityBadge, StatusPill } from "@/components/ui/Badges";
import { ArchiveConfirmDialog } from "@/components/ui/ArchiveConfirmDialog";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ProjectDto, RiskItemDto } from "@/types/pms";

export default function RisksPage() {
  const { actorHeaders, canManageEntities, canArchive, refreshKey } = useRole();
  const [risks, setRisks] = useState<RiskItemDto[]>([]);
  const [projects, setProjects] = useState<ProjectDto[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [openCreate, setOpenCreate] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<RiskItemDto | null>(null);
  const [form, setForm] = useState({
    projectId: "4400022064",
    title: "",
    category: "Schedule",
    severity: "HIGH",
    probability: "High",
    impact: "Critical path slip risk",
    owner: "Project Manager",
    mitigation: "",
  });

  const load = useCallback(async () => {
    const [r1, r2] = await Promise.all([
      fetch(`/api/risks?includeArchived=${showArchived}`),
      fetch("/api/projects"),
    ]);
    if (r1.ok) setRisks(await r1.json());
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
    const res = await fetch("/api/risks", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...actorHeaders() },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      setOpenCreate(false);
      setForm({ ...form, title: "", mitigation: "" });
      await load();
    }
  };

  const handleArchive = async () => {
    if (!archiveTarget) return;
    await fetch(`/api/risks/${archiveTarget.id}`, { method: "DELETE", headers: actorHeaders() });
    await load();
  };

  const handleRestore = async (id: string) => {
    await fetch(`/api/risks/${id}`, {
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
          <h1 className="text-2xl font-semibold tracking-tight">Risks &amp; Automated SPI Delay Alerts</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Portfolio risk register combined with automated SPI &lt; 1 and negative float alerts
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Switch id="arch-risks" checked={showArchived} onCheckedChange={setShowArchived} />
            <Label htmlFor="arch-risks" className="cursor-pointer text-xs text-muted-foreground">Show Archived</Label>
          </div>
          {canManageEntities && (
            <Dialog open={openCreate} onOpenChange={setOpenCreate}>
              <DialogTrigger asChild>
                <Button size="sm"><Plus className="h-4 w-4" /> Add Risk / Issue</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Log Risk or Issue</DialogTitle></DialogHeader>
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
                  <div className="space-y-1.5">
                    <Label>Risk / Issue Title</Label>
                    <Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="SEC outage approval delay for 115kV bay" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>Category</Label>
                      <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Schedule">Schedule</SelectItem>
                          <SelectItem value="Procurement">Procurement</SelectItem>
                          <SelectItem value="Commercial">Commercial</SelectItem>
                          <SelectItem value="Engineering">Engineering</SelectItem>
                          <SelectItem value="Site">Site</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Severity</Label>
                      <Select value={form.severity} onValueChange={(v) => setForm({ ...form, severity: v })}>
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
                    <Textarea value={form.mitigation} onChange={(e) => setForm({ ...form, mitigation: e.target.value })} placeholder="Action plan and owner..." />
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setOpenCreate(false)}>Cancel</Button>
                    <Button type="submit">Save Risk</Button>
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
                <TableHead>Title</TableHead>
                <TableHead>Project</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Severity</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Mitigation</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {risks.map((r) => (
                <TableRow key={r.id} className={r.archivedAt ? "opacity-65 bg-slate-50 dark:bg-slate-900/50" : ""}>
                  <TableCell className="font-medium max-w-[280px]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span>{r.title}</span>
                      {r.isAutoAlert && <Badge variant="outline">Auto SPI Alert</Badge>}
                      {r.archivedAt && <ArchivedBadge />}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{r.project?.name || r.projectId}</TableCell>
                  <TableCell className="text-xs">{r.category}</TableCell>
                  <TableCell><SeverityBadge severity={r.severity} /></TableCell>
                  <TableCell><StatusPill status={r.status} /></TableCell>
                  <TableCell className="text-xs text-muted-foreground max-w-[280px] truncate">{r.mitigation || r.impact}</TableCell>
                  <TableCell className="text-right">
                    {r.archivedAt ? (
                      <Button variant="outline" size="sm" className="h-7 px-2 text-xs" onClick={() => handleRestore(r.id)}>
                        <ArchiveRestore className="h-3.5 w-3.5" /> Restore
                      </Button>
                    ) : (
                      canArchive && (
                        <Button variant="ghost" size="sm" aria-label={`Delete ${r.title}`} className="h-7 px-2 text-muted-foreground hover:text-destructive" onClick={() => setArchiveTarget(r)}>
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
        entityType="Risk"
        entityName={archiveTarget?.title || ""}
        onConfirm={handleArchive}
      />
    </div>
  );
}
