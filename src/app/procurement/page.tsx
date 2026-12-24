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
import { fmtSAR } from "@/lib/evm";
import type { ProcurementItemDto, ProjectDto } from "@/types/pms";

export default function ProcurementPage() {
  const { actorHeaders, canManageEntities, canArchive, refreshKey } = useRole();
  const [items, setItems] = useState<ProcurementItemDto[]>([]);
  const [projects, setProjects] = useState<ProjectDto[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [openCreate, setOpenCreate] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<ProcurementItemDto | null>(null);
  const [form, setForm] = useState({
    projectId: "4400022064",
    itemCode: "",
    name: "",
    vendor: "Siemens Energy KSA",
    category: "GIS Switchgear",
    status: "PO_ISSUED",
    fatDate: "2026-11-30",
    deliveryDate: "2027-01-30",
    costSar: "12000000",
  });

  const load = useCallback(async () => {
    const [r1, r2] = await Promise.all([
      fetch(`/api/procurement?includeArchived=${showArchived}`),
      fetch("/api/projects"),
    ]);
    if (r1.ok) setItems(await r1.json());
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
    const res = await fetch("/api/procurement", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...actorHeaders() },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      setOpenCreate(false);
      setForm({ ...form, itemCode: "", name: "" });
      await load();
    }
  };

  const handleArchive = async () => {
    if (!archiveTarget) return;
    await fetch(`/api/procurement/${archiveTarget.id}`, { method: "DELETE", headers: actorHeaders() });
    await load();
  };

  const handleRestore = async (id: string) => {
    await fetch(`/api/procurement/${id}`, {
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
          <h1 className="text-2xl font-semibold tracking-tight">Procurement &amp; Equipment FAT Tracker</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Long-lead GIS switchgear, power transformers, 13.8kV breakers, and Factory Acceptance Test dates
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Switch id="arch-proc" checked={showArchived} onCheckedChange={setShowArchived} />
            <Label htmlFor="arch-proc" className="cursor-pointer text-xs text-muted-foreground">Show Archived</Label>
          </div>
          {canManageEntities && (
            <Dialog open={openCreate} onOpenChange={setOpenCreate}>
              <DialogTrigger asChild>
                <Button size="sm"><Plus className="h-4 w-4" /> Add Procurement Item</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Add Procurement Package</DialogTitle></DialogHeader>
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
                      <Label>Item Code</Label>
                      <Input required value={form.itemCode} onChange={(e) => setForm({ ...form, itemCode: e.target.value })} placeholder="KH3-PO-SAS-09" />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Vendor</Label>
                      <Input value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })} />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Equipment Description</Label>
                    <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="SAS / SCADA RTU Panels" />
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="space-y-1.5">
                      <Label>FAT Date</Label>
                      <Input type="date" value={form.fatDate} onChange={(e) => setForm({ ...form, fatDate: e.target.value })} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Delivery Date</Label>
                      <Input type="date" value={form.deliveryDate} onChange={(e) => setForm({ ...form, deliveryDate: e.target.value })} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Value (SAR)</Label>
                      <Input type="number" value={form.costSar} onChange={(e) => setForm({ ...form, costSar: e.target.value })} />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setOpenCreate(false)}>Cancel</Button>
                    <Button type="submit">Save Package</Button>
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
                <TableHead>Code</TableHead>
                <TableHead>Equipment Package</TableHead>
                <TableHead>Project</TableHead>
                <TableHead>Vendor</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>FAT Date</TableHead>
                <TableHead>Forecast Delivery</TableHead>
                <TableHead className="text-right">Variance</TableHead>
                <TableHead className="text-right">Value (SAR)</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="font-mono text-xs">{item.itemCode}</TableCell>
                  <TableCell className="font-medium">
                    {item.name} {item.archivedAt && <span className="ml-1"><ArchivedBadge /></span>}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{item.project?.name || item.projectId}</TableCell>
                  <TableCell className="text-xs">{item.vendor}</TableCell>
                  <TableCell><StatusPill status={item.status} /></TableCell>
                  <TableCell className="font-mono text-xs tabular-nums">{item.fatDate || "—"}</TableCell>
                  <TableCell className="font-mono text-xs tabular-nums">{item.forecastDate || item.deliveryDate || "—"}</TableCell>
                  <TableCell className={`text-right font-mono text-xs tabular-nums ${item.varianceDays < 0 ? "text-red-600" : "text-emerald-700"}`}>
                    {item.varianceDays}d
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums">{fmtSAR(item.costSar, true)}</TableCell>
                  <TableCell className="text-right">
                    {item.archivedAt ? (
                      <Button variant="outline" size="sm" className="h-7 px-2 text-xs" onClick={() => handleRestore(item.id)}>
                        <ArchiveRestore className="h-3.5 w-3.5" /> Restore
                      </Button>
                    ) : (
                      canArchive && (
                        <Button variant="ghost" size="sm" aria-label={`Delete ${item.itemCode}`} className="h-7 px-2 text-muted-foreground hover:text-destructive" onClick={() => setArchiveTarget(item)}>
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
        entityType="Procurement Package"
        entityName={archiveTarget ? `${archiveTarget.itemCode} — ${archiveTarget.name}` : ""}
        onConfirm={handleArchive}
      />
    </div>
  );
}
