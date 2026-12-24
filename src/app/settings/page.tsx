"use client";
import React, { useCallback, useEffect, useState } from "react";
import { ArchiveRestore, Plus, Trash2 } from "lucide-react";
import { useRole } from "@/context/RoleContext";
import { STAFF_DIRECTORY, type StaffDepartment } from "@/lib/staff";
import { Button } from "@/components/ui/button";
import { CollapsibleSection } from "@/components/ui/CollapsibleSection";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { ArchivedBadge } from "@/components/ui/Badges";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { StaffDirectoryList } from "@/components/staff/StaffDirectoryList";
import { ArchiveConfirmDialog } from "@/components/ui/ArchiveConfirmDialog";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { AppSettingDto, AuditLogDto } from "@/types/pms";

interface UserAccount {
  id: string;
  username: string;
  fullName: string;
  email: string;
  role: string;
  assignedProjectIds: string;
  lastLoginAt: string | null;
  archivedAt: string | null;
}

export default function SettingsPage() {
  const { user: currentUser, profile, actorHeaders, canEditSettings, triggerRefresh, refreshKey } = useRole();
  const [settings, setSettings] = useState<AppSettingDto | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogDto[]>([]);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [showArchivedUsers, setShowArchivedUsers] = useState(false);
  const [deptFilter, setDeptFilter] = useState<"ALL" | StaffDepartment>("ALL");
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [openAddUser, setOpenAddUser] = useState(false);
  const [archiveUserTarget, setArchiveUserTarget] = useState<UserAccount | null>(null);
  const [userError, setUserError] = useState<string | null>(null);
  const [userForm, setUserForm] = useState({
    username: "",
    fullName: "",
    email: "",
    password: "",
    role: "PROJECT_DIRECTOR",
    assignedProjectIds: "",
  });

  const load = useCallback(async () => {
    const [sRes, uRes] = await Promise.all([
      fetch("/api/settings"),
      fetch(`/api/users?includeArchived=${showArchivedUsers}`),
    ]);
    if (sRes.ok) {
      const d = await sRes.json();
      setSettings(d.settings);
      setAuditLogs(d.auditLogs || []);
    }
    if (uRes.ok) {
      setUsers(await uRes.json());
    }
  }, [showArchivedUsers]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setSavedToast(false);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...actorHeaders() },
        body: JSON.stringify(settings),
      });
      if (res.ok) {
        setSavedToast(true);
        triggerRefresh();
        await load();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserError(null);
    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(userForm),
    });
    const d = await res.json();
    if (!res.ok) {
      setUserError(d.error || "Could not create user.");
      return;
    }
    setOpenAddUser(false);
    setUserForm({ username: "", fullName: "", email: "", password: "", role: "PROJECT_DIRECTOR", assignedProjectIds: "" });
    await load();
  };

  const handleArchiveUser = async () => {
    if (!archiveUserTarget) return;
    await fetch(`/api/users/${archiveUserTarget.id}`, { method: "DELETE" });
    await load();
  };

  const handleRestoreUser = async (id: string) => {
    await fetch(`/api/users/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ restore: true }),
    });
    await load();
  };

  const filteredStaff = STAFF_DIRECTORY.filter((s) => deptFilter === "ALL" || s.department === deptFilter);
  const groupMailtoHref = `mailto:${filteredStaff.map((s) => s.email).join(",")}?subject=${encodeURIComponent(
    `Al-Ojaimi DMM-Branch — ${deptFilter === "ALL" ? "Portfolio" : deptFilter} Coordination`
  )}`;

  return (
    <div className="space-y-4">
      {/* Users */}
      <div style={{ "--stagger": 0 } as React.CSSProperties} className="stagger-item">
      <CollapsibleSection
        storageKey="settings-users"
        title="Users"
        summary={`${users.length} accounts`}
        badge={
          <span className="font-mono text-xs font-normal text-[#8e8e96] tabular-nums">
            {users.length}
          </span>
        }
        headerRight={
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <Switch id="arch-users" checked={showArchivedUsers} onCheckedChange={setShowArchivedUsers} />
              <Label htmlFor="arch-users" className="cursor-pointer text-xs text-muted-foreground">
                Show Archived
              </Label>
            </div>
            {currentUser?.role === "ADMIN" && (
              <Dialog open={openAddUser} onOpenChange={setOpenAddUser}>
                <DialogTrigger asChild>
                  <Button size="sm">
                    <Plus className="h-4 w-4" /> Add User
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Create User Account</DialogTitle>
                  </DialogHeader>
                  <form onSubmit={handleCreateUser} className="space-y-3">
                    {userError && (
                      <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                        {userError}
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label>Username</Label>
                        <Input required value={userForm.username} onChange={(e) => setUserForm({ ...userForm, username: e.target.value })} placeholder="eng.salah" />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Full Name</Label>
                        <Input required value={userForm.fullName} onChange={(e) => setUserForm({ ...userForm, fullName: e.target.value })} placeholder="Eng. Mohammed Salah" />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label>Email</Label>
                        <Input type="email" value={userForm.email} onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} placeholder="salah@alojaimi.com" />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Initial Password</Label>
                        <Input required minLength={6} type="password" value={userForm.password} onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} placeholder="Min 6 chars" />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label>Role</Label>
                        <Select value={userForm.role} onValueChange={(v) => setUserForm({ ...userForm, role: v })}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="ADMIN">Admin</SelectItem>
                            <SelectItem value="DIRECTOR">Director</SelectItem>
                            <SelectItem value="PROJECT_DIRECTOR">Project Director</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label>Assigned CNs (optional)</Label>
                        <Input value={userForm.assignedProjectIds} onChange={(e) => setUserForm({ ...userForm, assignedProjectIds: e.target.value })} placeholder="4400022064" />
                      </div>
                    </div>
                    <DialogFooter>
                      <Button type="button" variant="outline" onClick={() => setOpenAddUser(false)}>Cancel</Button>
                      <Button type="submit">Create Account</Button>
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
                <TableHead>User</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Scope</TableHead>
                <TableHead>Last Login</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((u) => (
                <TableRow key={u.id} className={u.archivedAt ? "opacity-60 bg-zinc-900/40" : ""}>
                  <TableCell>
                    <div className="flex items-center gap-2.5">
                      <UserAvatar name={u.fullName} username={u.username} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-100">
                          <span className="truncate">{u.fullName}</span>
                          {u.archivedAt && <ArchivedBadge />}
                        </div>
                        <span className="font-mono text-[11px] text-zinc-400">{u.username}</span>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-zinc-400">{u.email || "—"}</TableCell>
                  <TableCell>
                    <span className="text-xs text-zinc-300">
                      {u.role === "ADMIN" ? "Admin" : u.role === "DIRECTOR" ? "Director" : u.role === "PROJECT_DIRECTOR" ? "Project Director" : u.role}
                    </span>
                  </TableCell>
                  <TableCell className="font-mono text-xs text-zinc-300">{u.assignedProjectIds || "All Contracts"}</TableCell>
                  <TableCell className="font-mono text-xs text-zinc-400 tabular-nums">
                    {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleDateString() : "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    {u.archivedAt ? (
                      <Button variant="outline" size="sm" className="h-7 px-2 text-xs" onClick={() => handleRestoreUser(u.id)}>
                        <ArchiveRestore className="h-3.5 w-3.5" /> Restore
                      </Button>
                    ) : (
                      currentUser?.role === "ADMIN" && currentUser.id !== u.id && (
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Delete ${u.username}`}
                          className="h-7 px-2 text-muted-foreground hover:text-destructive"
                          onClick={() => setArchiveUserTarget(u)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CollapsibleSection>
      </div>

      <div style={{ "--stagger": 1 } as React.CSSProperties} className="stagger-item grid grid-cols-1 gap-4 lg:grid-cols-2">
        <CollapsibleSection
          storageKey="settings-thresholds"
          title="P6 Integration & Thresholds"
          summary={settings ? `${settings.p6Mode} · SPI ${settings.spiAmberThreshold}/${settings.spiRedThreshold}` : undefined}
          badge={!canEditSettings ? <Badge variant="secondary">Read-Only</Badge> : undefined}
        >
          <div className="p-5">
            {settings && (
              <form onSubmit={handleSave} className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Connection Mode</Label>
                    <Select disabled={!canEditSettings} value={settings.p6Mode} onValueChange={(v) => setSettings({ ...settings, p6Mode: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="EPPM_API">P6 EPPM REST / Web Services</SelectItem>
                        <SelectItem value="READONLY_DB">Read-Only P6 SQL Database</SelectItem>
                        <SelectItem value="FILE_IMPORT">File-Based (.XER / .XML / .ZIP)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Sync Schedule</Label>
                    <Select disabled={!canEditSettings} value={settings.syncSchedule} onValueChange={(v) => setSettings({ ...settings, syncSchedule: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="HOURLY">Hourly</SelectItem>
                        <SelectItem value="DAILY_MIDNIGHT">Daily at 00:00</SelectItem>
                        <SelectItem value="MANUAL">Manual Only</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>P6 Endpoint</Label>
                  <Input disabled={!canEditSettings} value={settings.p6Endpoint} onChange={(e) => setSettings({ ...settings, p6Endpoint: e.target.value })} />
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label>Currency</Label>
                    <Input disabled={!canEditSettings} value={settings.currency} onChange={(e) => setSettings({ ...settings, currency: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>SPI Amber</Label>
                    <Input type="number" step="0.01" disabled={!canEditSettings} value={settings.spiAmberThreshold} onChange={(e) => setSettings({ ...settings, spiAmberThreshold: Number(e.target.value) })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>SPI Red</Label>
                    <Input type="number" step="0.01" disabled={!canEditSettings} value={settings.spiRedThreshold} onChange={(e) => setSettings({ ...settings, spiRedThreshold: Number(e.target.value) })} />
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <Button type="submit" disabled={!canEditSettings || saving}>
                    {saving ? "Saving..." : "Save Configuration"}
                  </Button>
                  {savedToast && (
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-[#34d399]/30 bg-[#34d399]/10 px-2 py-0.5 text-xs font-medium text-[#34d399]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#34d399]" />
                      Saved
                    </span>
                  )}
                </div>
              </form>
            )}
          </div>
        </CollapsibleSection>

        <CollapsibleSection
          storageKey="settings-permissions"
          title="Access Permissions"
          summary="3 role tiers"
        >
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Role</TableHead>
                  <TableHead>Scope</TableHead>
                  <TableHead>Sync</TableHead>
                  <TableHead>Notes</TableHead>
                  <TableHead>Archive</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow className={cn(profile.role === "ADMIN" && "bg-white/[0.04]")}>
                  <TableCell className="font-medium text-xs">Admin</TableCell>
                  <TableCell className="text-xs text-zinc-400">All Projects</TableCell>
                  <TableCell><Badge variant="success">Full</Badge></TableCell>
                  <TableCell><Badge variant="success">Edit</Badge></TableCell>
                  <TableCell><Badge variant="success">Archive/Restore</Badge></TableCell>
                </TableRow>
                <TableRow className={cn(profile.role === "DIRECTOR" && "bg-white/[0.04]")}>
                  <TableCell className="font-medium text-xs">Director</TableCell>
                  <TableCell className="text-xs text-zinc-400">All Projects</TableCell>
                  <TableCell><Badge variant="secondary">Read-Only</Badge></TableCell>
                  <TableCell><Badge variant="secondary">Read-Only</Badge></TableCell>
                  <TableCell><Badge variant="secondary">None</Badge></TableCell>
                </TableRow>
                <TableRow className={cn(profile.role === "PROJECT_DIRECTOR" && "bg-white/[0.04]")}>
                  <TableCell className="font-medium text-xs">Project Director</TableCell>
                  <TableCell className="text-xs text-zinc-400">Assigned CNs</TableCell>
                  <TableCell><Badge variant="default">Assigned</Badge></TableCell>
                  <TableCell><Badge variant="success">Edit</Badge></TableCell>
                  <TableCell><Badge variant="secondary">None</Badge></TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </CollapsibleSection>
      </div>

      {/* Engineering & Leadership Directory (Wise-style flush list, photo-free) */}
      <CollapsibleSection
        storageKey="settings-directory"
        title="Engineering & Leadership Directory"
        summary={`${filteredStaff.length} engineers`}
        badge={
          <span className="font-mono text-xs font-normal text-[#8e8e96] tabular-nums">
            {filteredStaff.length}
          </span>
        }
        headerRight={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex flex-wrap items-center gap-0.5 rounded-lg border border-white/[0.08] bg-[#0c0c0e] p-0.5">
              {(["ALL", "Leadership", "Project Management", "Engineering", "Procurement", "Commissioning"] as const).map(
                (dept) => (
                  <button
                    key={dept}
                    type="button"
                    aria-pressed={deptFilter === dept}
                    onClick={() => setDeptFilter(dept)}
                    className={cn(
                      "h-7 rounded-[6px] px-2.5 text-[11px] font-medium transition-all duration-150 cursor-pointer whitespace-nowrap",
                      deptFilter === dept
                        ? "bg-[#1e1e22] text-[#fafafa] shadow-[0_1px_2px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.09)]"
                        : "text-[#8e8e96] hover:text-zinc-200"
                    )}
                  >
                    {dept === "ALL" ? "All" : dept === "Project Management" ? "PMs" : dept}
                  </button>
                )
              )}
            </div>
            <a
              href={groupMailtoHref}
              className="inline-flex h-7 items-center rounded-md px-2.5 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/[0.06] hover:text-[#fafafa]"
            >
              Mail Group ↗
            </a>
          </div>
        }
      >
        <StaffDirectoryList members={filteredStaff} showAllContracts />
      </CollapsibleSection>

      {/* Audit Trail */}
      <CollapsibleSection
        storageKey="settings-audit"
        title="Audit Trail"
        summary={`${auditLogs.length} events`}
        badge={
          <span className="font-mono text-xs font-normal text-[#8e8e96] tabular-nums">
            {auditLogs.length}
          </span>
        }
      >
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Time</TableHead>
                <TableHead>Actor</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Entity</TableHead>
                <TableHead>Details</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {auditLogs.map((log) => (
                <TableRow key={log.id}>
                  <TableCell className="font-mono text-xs text-zinc-400 tabular-nums whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString()}
                  </TableCell>
                  <TableCell className="text-xs font-medium text-zinc-100">{log.actorName}</TableCell>
                  <TableCell className="font-mono text-xs text-zinc-400">{log.actorRole}</TableCell>
                  <TableCell>
                    <Badge variant={log.action === "ARCHIVE" || log.action === "LOGIN_FAILED" ? "destructive" : log.action === "RESTORE" || log.action === "LOGIN" ? "success" : "outline"}>
                      {log.action}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-zinc-300">{log.entityType}</TableCell>
                  <TableCell className="text-xs text-zinc-400">{log.details}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CollapsibleSection>

      <ArchiveConfirmDialog
        open={Boolean(archiveUserTarget)}
        onOpenChange={(o) => !o && setArchiveUserTarget(null)}
        entityType="User Account"
        entityName={archiveUserTarget ? `${archiveUserTarget.fullName} (@${archiveUserTarget.username})` : ""}
        onConfirm={handleArchiveUser}
      />
    </div>
  );
}
