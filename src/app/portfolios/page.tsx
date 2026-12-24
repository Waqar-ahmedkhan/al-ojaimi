"use client";
import React, { useCallback, useEffect, useState } from "react";
import { ArchiveRestore, Plus, Trash2 } from "lucide-react";
import { useRole } from "@/context/RoleContext";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ArchivedBadge } from "@/components/ui/Badges";
import { ArchiveConfirmDialog } from "@/components/ui/ArchiveConfirmDialog";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { PortfolioDto } from "@/types/pms";

export default function PortfoliosPage() {
  const { actorHeaders, canManageEntities, canArchive, refreshKey } = useRole();
  const [items, setItems] = useState<PortfolioDto[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [openCreate, setOpenCreate] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<PortfolioDto | null>(null);
  const [form, setForm] = useState({ name: "", manager: "Eng. Safdar Khan", currency: "SAR", description: "" });

  const load = useCallback(async () => {
    const res = await fetch(`/api/portfolios?includeArchived=${showArchived}`);
    if (res.ok) setItems(await res.json());
  }, [showArchived]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/portfolios", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...actorHeaders() },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      setOpenCreate(false);
      setForm({ name: "", manager: "Eng. Safdar Khan", currency: "SAR", description: "" });
      await load();
    }
  };

  const handleArchive = async () => {
    if (!archiveTarget) return;
    await fetch(`/api/portfolios/${archiveTarget.id}`, { method: "DELETE", headers: actorHeaders() });
    await load();
  };

  const handleRestore = async (id: string) => {
    await fetch(`/api/portfolios/${id}`, {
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
          <h1 className="text-2xl font-semibold tracking-tight">Portfolios</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Enterprise portfolio governance grouping Substation, Underground, and OHTL programs
          </p>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <Switch id="arch-portfolios" checked={showArchived} onCheckedChange={setShowArchived} />
            <Label htmlFor="arch-portfolios" className="cursor-pointer text-xs text-muted-foreground">
              Show Archived
            </Label>
          </div>
          {canManageEntities && (
            <Dialog open={openCreate} onOpenChange={setOpenCreate}>
              <DialogTrigger asChild>
                <Button size="sm">
                  <Plus className="h-4 w-4" />
                  Add Portfolio
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Create Portfolio</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleCreate} className="space-y-3">
                  <div className="space-y-1.5">
                    <Label>Portfolio Name</Label>
                    <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g., Central Region Power Portfolio" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>Portfolio Manager</Label>
                      <Input value={form.manager} onChange={(e) => setForm({ ...form, manager: e.target.value })} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Currency</Label>
                      <Input value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Description</Label>
                    <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setOpenCreate(false)}>Cancel</Button>
                    <Button type="submit">Save Portfolio</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {items.map((p) => (
          <Card key={p.id} className={p.archivedAt ? "opacity-70 bg-slate-50 dark:bg-slate-900/50" : ""}>
            <CardHeader className="flex flex-row items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <CardTitle className="text-base">{p.name}</CardTitle>
                  {p.archivedAt && <ArchivedBadge />}
                </div>
                <CardDescription className="mt-1">
                  Manager: {p.manager} • Currency: {p.currency}
                </CardDescription>
              </div>
              {p.archivedAt ? (
                <Button variant="outline" size="sm" onClick={() => handleRestore(p.id)}>
                  <ArchiveRestore className="h-3.5 w-3.5" />
                  Restore
                </Button>
              ) : (
                canArchive && (
                  <Button variant="ghost" size="sm" aria-label={`Delete ${p.name}`} className="text-muted-foreground hover:text-destructive" onClick={() => setArchiveTarget(p)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )
              )}
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-muted-foreground">{p.description || "No description provided."}</p>
              <div className="flex flex-wrap gap-2 border-t border-border pt-3 text-xs">
                <span className="rounded-md bg-muted px-2 py-1 font-medium">
                  Programs: {p.programs?.length ?? 0}
                </span>
                <span className="rounded-md bg-muted px-2 py-1 font-medium">
                  Active Contracts: {p.programs?.reduce((s, pr) => s + ((pr as unknown as { projects?: unknown[] }).projects?.length || 0), 0) ?? 0}
                </span>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <ArchiveConfirmDialog
        open={Boolean(archiveTarget)}
        onOpenChange={(o) => !o && setArchiveTarget(null)}
        entityType="Portfolio"
        entityName={archiveTarget?.name || ""}
        onConfirm={handleArchive}
      />
    </div>
  );
}
