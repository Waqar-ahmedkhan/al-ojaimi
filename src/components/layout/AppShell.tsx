"use client";
import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  CalendarClock,
  Check,
  ChevronRight,
  ChevronsUpDown,
  Clock3,
  FileCode2,
  FileText,
  Flag,
  Layers,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  MessageSquare,
  Package,
  Search,
  Settings,
  Sparkles,
  Truck,
  Upload,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useRole } from "@/context/RoleContext";
import { BrandMark } from "@/components/ui/BrandMark";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { QuickGuideModal } from "@/components/onboarding/QuickGuideModal";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { UserRole } from "@/types/pms";

interface RoomNavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  children?: Array<{
    label: string;
    href: string;
    tab: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  }>;
}

const CORE_ROOMS: RoomNavItem[] = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  {
    href: "/schedule",
    label: "Schedule & Delays",
    icon: CalendarClock,
    children: [
      { label: "Delays & Float", href: "/schedule?tab=delays", tab: "delays", icon: Clock3 },
      { label: "Lookahead & Tasks", href: "/schedule?tab=lookahead", tab: "lookahead", icon: ListChecks },
      { label: "Milestones", href: "/schedule?tab=milestones", tab: "milestones", icon: Flag },
    ],
  },
  {
    href: "/delivery",
    label: "Site & Delivery",
    icon: Truck,
    children: [
      { label: "Engineering", href: "/delivery?tab=engineering", tab: "engineering", icon: FileCode2 },
      { label: "Materials & FAT", href: "/delivery?tab=materials", tab: "materials", icon: Package },
      { label: "Outage & Testing", href: "/delivery?tab=outage", tab: "outage", icon: Zap },
      { label: "WBS Breakdown", href: "/delivery?tab=wbs", tab: "wbs", icon: Layers },
    ],
  },
  { href: "/finance", label: "Budget & Cash", icon: Wallet },
  {
    href: "/updates",
    label: "Updates & Reports",
    icon: Sparkles,
    children: [
      { label: "Upload P6 / Excel", href: "/updates?tab=upload", tab: "upload", icon: Upload },
      { label: "Notes & Risks", href: "/updates?tab=notes", tab: "notes", icon: MessageSquare },
      { label: "Reports & PDF", href: "/updates?tab=reports", tab: "reports", icon: FileText },
    ],
  },
];

function TabSearchObserver({ onTabChange }: { onTabChange: (t: string | null) => void }) {
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab");
  useEffect(() => {
    onTabChange(tab);
  }, [tab, onTabChange]);
  return null;
}

const ROOM_TITLES: Record<string, string> = {
  "/": "Overview",
  "/schedule": "Schedule & Delays",
  "/delivery": "Site & Delivery",
  "/finance": "Budget & Cash",
  "/updates": "Updates & Reports",
  "/settings": "Settings & Users",
  "/projects": "Projects Directory",
  "/engineering": "Engineering Deliverables",
  "/procurement": "Materials & FAT",
  "/construction": "Construction Progress",
  "/commissioning": "Commissioning & Testing",
  "/risks": "Risks & Delay Alerts",
  "/reports": "Reports & Exports",
  "/data-import": "Data Import",
};

const FRIENDLY_NAMES: Record<string, string> = {
  "4400022064": "13.8kV Circuit Breakers",
  "4400022580": "Khaldiyah 3 Substation",
  "4400022640": "Jubail 08 Substation",
  "400044092": "Avenue R-5 Substation",
  "4400021356": "GOSP Underground Cable",
  "4400021719": "Uthmaniyah OHTL Link",
};

function displayProjectName(name?: string | null, contractNo?: string | null): string {
  if (!name) return "Al-Ojaimi Control";
  if (contractNo && FRIENDLY_NAMES[contractNo]) return FRIENDLY_NAMES[contractNo];
  return name;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    user,
    profile,
    setRole,
    logout,
    actorHeaders,
    refreshKey,
    triggerRefresh,
    canManageEntities,
    canImportData,
    canEditSettings,
    projectsList,
    activeProjectId,
    activeProject,
    setActiveProjectId,
    reloadProjects,
  } = useRole();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [switchingProject, setSwitchingProject] = useState(false);
  const [globalDrag, setGlobalDrag] = useState(false);
  const [delayCount, setDelayCount] = useState<number>(0);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [syncToast, setSyncToast] = useState<string | null>(null);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [expandedRooms, setExpandedRooms] = useState<Record<string, boolean>>({});
  const [currentTab, setCurrentTab] = useState<string | null>(null);
  const [addProjectOpen, setAddProjectOpen] = useState(false);
  const [creatingProject, setCreatingProject] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [newProjectForm, setNewProjectForm] = useState({
    contractNo: "",
    name: "",
    programId: "PRG-SS",
    pmName: "Eng. Basem Mohamed",
    projectValue: "",
    budgetBac: "",
  });

  const isLoginPage = pathname === "/login";

  useEffect(() => {
    if (!switcherOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!(e.target instanceof Element && e.target.closest("[data-project-switcher], [data-tour-dock]"))) {
        setSwitcherOpen(false);
      }
    };
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSwitcherOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onEscape);
    };
  }, [switcherOpen]);

  useEffect(() => {
    if (isLoginPage) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        setSidebarCollapsed((prev) => {
          const next = !prev;
          try {
            localStorage.setItem("pms_sidebar_rail_v1", next ? "1" : "0");
          } catch {
            // Ignore storage errors
          }
          return next;
        });
      }
    };
    const raf = window.requestAnimationFrame(() => {
      if (!navigator.webdriver) {
        try {
          if (localStorage.getItem("pms_sidebar_rail_v1") === "1") {
            setSidebarCollapsed(true);
          }
        } catch {
          // Ignore storage errors
        }
      }
    });
    window.addEventListener("keydown", onKeyDown);
    const onOpenGuide = () => setGuideOpen(true);
    window.addEventListener("pms:open-guide", onOpenGuide);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pms:open-guide", onOpenGuide);
    };
  }, [isLoginPage]);

  useEffect(() => {
    if (guideOpen) return;
    setExpandedRooms({});
  }, [pathname, guideOpen]);

  useEffect(() => {
    if (isLoginPage) return;
    fetch("/api/dashboard")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.delayAlerts) setDelayCount(d.delayAlerts.length);
      })
      .catch(() => {});
  }, [isLoginPage, refreshKey]);

  useEffect(() => {
    if (isLoginPage) return;
    let dragCounter = 0;
    const onDragEnter = (e: DragEvent) => {
      if (e.dataTransfer?.types?.includes("Files")) {
        dragCounter += 1;
        setGlobalDrag(true);
      }
    };
    const onDragLeave = () => {
      dragCounter = Math.max(0, dragCounter - 1);
      if (dragCounter === 0) setGlobalDrag(false);
    };
    const onDragOver = (e: DragEvent) => {
      if (e.dataTransfer?.types?.includes("Files")) e.preventDefault();
    };
    const onDrop = (e: DragEvent) => {
      dragCounter = 0;
      setGlobalDrag(false);
      if (pathname === "/data-import" || pathname === "/updates" || pathname.startsWith("/projects/")) return;
      const files = e.dataTransfer?.files;
      if (files && files.length > 0) {
        e.preventDefault();
        router.push("/updates?tab=upload");
      }
    };
    window.addEventListener("dragenter", onDragEnter);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onDragEnter);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("drop", onDrop);
    };
  }, [pathname, router, isLoginPage]);

  const handleTourConfigure = React.useCallback(
    (cfg: {
      expandRoom?: string | null;
      openSwitcher?: boolean;
      openMobileSidebar?: boolean;
      forceExpandSidebar?: boolean;
    }) => {
      if (cfg.forceExpandSidebar) {
        setSidebarCollapsed(false);
      }
      setSwitcherOpen(Boolean(cfg.openSwitcher));
      setExpandedRooms({
        "/schedule": cfg.expandRoom === "/schedule",
        "/delivery": cfg.expandRoom === "/delivery",
        "/updates": cfg.expandRoom === "/updates",
      });
      if (typeof window !== "undefined" && window.innerWidth < 1024) {
        setMobileOpen(Boolean(cfg.openMobileSidebar));
      }
    },
    []
  );

  const toggleSidebar = React.useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("pms_sidebar_rail_v1", next ? "1" : "0");
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  if (isLoginPage) {
    return <>{children}</>;
  }

  const handleSyncNow = async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/sync", { method: "POST", headers: actorHeaders() });
      if (res.ok) {
        const data = await res.json();
        setDelayCount(data.alertsTriggered ?? delayCount);
        setSyncToast(`Synced ${data.projectsEvaluated ?? 1} project • ${data.alertsTriggered ?? 0} delay alert active`);
        setTimeout(() => setSyncToast(null), 3200);
        triggerRefresh();
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingProject(true);
    setCreateError(null);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...actorHeaders() },
        body: JSON.stringify({
          contractNo: newProjectForm.contractNo.trim(),
          name: newProjectForm.name.trim(),
          programId: newProjectForm.programId,
          pmName: newProjectForm.pmName.trim() || "Assigned Project Manager",
          projectValue: Number(newProjectForm.projectValue) || 0,
          budgetBac: Number(newProjectForm.budgetBac) || Number(newProjectForm.projectValue) || 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCreateError(data.error || "Could not create project.");
        return;
      }
      setAddProjectOpen(false);
      setNewProjectForm({
        contractNo: "",
        name: "",
        programId: "PRG-SS",
        pmName: "Eng. Basem Mohamed",
        projectValue: "",
        budgetBac: "",
      });
      await reloadProjects();
      setActiveProjectId(data.id);
      triggerRefresh();
      setSyncToast(`Created & switched to CN ${data.contractNo}`);
      setTimeout(() => setSyncToast(null), 3200);
      router.push("/");
    } catch {
      setCreateError("Network error while creating project.");
    } finally {
      setCreatingProject(false);
    }
  };

  const roomTitle = pathname.startsWith("/projects/")
    ? `Project CN ${pathname.split("/").pop()}`
    : ROOM_TITLES[pathname] ?? "Control Workspace";

  const activeTitle = displayProjectName(activeProject?.name, activeProject?.contractNo);
  const activeCn = activeProject?.contractNo || "4400022064";

  const activeRagDot =
    activeProject?.statusRag === "GREEN"
      ? "bg-[#34d399]"
      : activeProject?.statusRag === "AMBER"
        ? "bg-[#fbbf24]"
        : "bg-rose-400/80";

  const renderProjectSwitcherMenu = (isRail: boolean) => (
    <div
      data-testid="project-switcher-menu"
      className={cn(
        "animate-pop-in absolute z-50 w-[264px] max-w-[calc(100vw-24px)] space-y-1 rounded-xl border border-white/[0.1] bg-[#121215]/98 p-1.5 shadow-[0_24px_70px_-12px_rgba(0,0,0,0.92)] backdrop-blur-2xl",
        isRail ? "left-[48px] top-0" : "left-3 top-[58px]"
      )}
    >
      <div className="px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-zinc-500">
        Contracts ({projectsList.length || 1})
      </div>
      <div className="palette-scroll max-h-72 space-y-0.5 overflow-y-auto">
        {[...projectsList]
          .sort((a, b) => {
            if (a.contractNo === "4400022064") return -1;
            if (b.contractNo === "4400022064") return 1;
            if (a.hasP6Schedule !== b.hasP6Schedule) return a.hasP6Schedule ? -1 : 1;
            return a.contractNo.localeCompare(b.contractNo);
          })
          .map((p) => {
            const isSelected = p.id === activeProjectId;
            const ragColor =
              p.statusRag === "GREEN"
                ? "bg-[#34d399]"
                : p.statusRag === "AMBER"
                  ? "bg-[#fbbf24]"
                  : "bg-rose-400/80";
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setSwitchingProject(true);
                  setActiveProjectId(p.id);
                  setSwitcherOpen(false);
                  setMobileOpen(false);
                  window.setTimeout(() => setSwitchingProject(false), 280);
                }}
                className={cn(
                  "flex w-full flex-col gap-0.5 rounded-lg px-2.5 py-2 text-left transition-colors duration-150 cursor-pointer",
                  isSelected ? "bg-white/[0.08] text-[#fafafa]" : "text-zinc-300 hover:bg-white/[0.04] hover:text-white"
                )}
              >
                <div className="flex w-full items-center gap-2">
                  <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", ragColor)} />
                  <span className="truncate text-[12.5px] font-medium">{displayProjectName(p.name, p.contractNo)}</span>
                  {isSelected && <Check className="ml-auto h-3.5 w-3.5 shrink-0 text-[#fafafa]" />}
                </div>
                <div className="pl-3.5 font-mono text-[10.5px] text-zinc-400 tabular-nums">
                  CN {p.contractNo} · {p.overallProgressPct.toFixed(0)}% · {p.hasP6Schedule ? "P6" : "XLS"}
                </div>
              </button>
            );
          })}
      </div>

      {projectsList.length > 1 && (
        <Link
          href="/projects"
          onClick={() => {
            setSwitcherOpen(false);
            setMobileOpen(false);
          }}
          className="block rounded-lg border-t border-white/[0.06] px-2.5 py-2 text-xs text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-[#fafafa]"
        >
          All Projects ({projectsList.length})
        </Link>
      )}

      {canManageEntities && (
        <button
          type="button"
          onClick={() => {
            setSwitcherOpen(false);
            setMobileOpen(false);
            setAddProjectOpen(true);
          }}
          className="block w-full rounded-lg border-t border-white/[0.06] px-2.5 py-2 text-left text-xs font-medium text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-[#fafafa] cursor-pointer"
        >
          + Add New Project
        </button>
      )}
    </div>
  );

  const renderSidebarContent = (isRail = false) => {
    if (isRail) {
      return (
        <div className="flex h-full flex-col items-center bg-[#09090b] pb-3 text-[#fafafa]">
          <div className="flex h-14 w-full shrink-0 items-center justify-center border-b border-white/[0.06] lg:mt-[9px] lg:border-b-0">
            <div data-project-switcher data-tour="project-switcher" className="group/brand relative">
              <button
                type="button"
                aria-label="Switch Project"
                aria-expanded={switcherOpen}
                title={`${activeTitle} (CN ${activeCn})`}
                onClick={() => setSwitcherOpen((v) => !v)}
                className="relative flex h-[34px] w-[34px] items-center justify-center rounded-lg transition-colors hover:bg-white/[0.06] cursor-pointer"
              >
                <BrandMark size="xs" />
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute right-1 bottom-1 h-1.5 w-1.5 rounded-full ring-2 ring-[#09090b]",
                    activeRagDot
                  )}
                />
              </button>
              {!switcherOpen && (
                <div className="pointer-events-none absolute left-[46px] top-1 z-50 whitespace-nowrap rounded-lg border border-white/[0.1] bg-[#121215]/98 px-2.5 py-1.5 opacity-0 shadow-xl backdrop-blur-xl transition-all duration-150 group-hover/brand:opacity-100">
                  <div className="text-xs font-semibold text-[#fafafa]">{activeTitle}</div>
                  <div className="font-mono text-[10px] text-[#8e8e96] tabular-nums">CN {activeCn}</div>
                </div>
              )}
              {switcherOpen && renderProjectSwitcherMenu(true)}
            </div>
          </div>

          {/* Frameless slim rail icons with hover flyout submenus (no overflow-hidden clipping) */}
          <nav className="flex w-full flex-1 flex-col items-center gap-1 py-3">
            {CORE_ROOMS.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              const activeDelayBadge = activeProject
                ? activeProject.floatTotal < 0 || activeProject.statusRag !== "GREEN"
                  ? 1
                  : 0
                : delayCount;

              return (
                <div key={item.href} className="group/rail relative flex w-full justify-center">
                  {active && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-0 top-1/2 h-3.5 w-[2px] -translate-y-1/2 rounded-full bg-[#fafafa]"
                    />
                  )}
                  <Link
                    href={item.href}
                    aria-label={item.label}
                    className={cn(
                      "relative flex h-[34px] w-[34px] items-center justify-center rounded-lg transition-all duration-150",
                      active
                        ? "bg-white/[0.08] text-[#fafafa]"
                        : "text-[#8e8e96] hover:bg-white/[0.05] hover:text-[#fafafa]"
                    )}
                  >
                    <Icon className="h-[15px] w-[15px]" strokeWidth={1.65} />
                    {item.href === "/schedule" && activeDelayBadge > 0 && (
                      <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-rose-400/75" />
                    )}
                  </Link>

                  <div className="pointer-events-none absolute left-[46px] top-0 z-50 min-w-[184px] translate-x-1 rounded-xl border border-white/[0.12] bg-[#121215]/98 p-1.5 opacity-0 shadow-2xl backdrop-blur-xl transition-all duration-150 group-hover/rail:pointer-events-auto group-hover/rail:translate-x-0 group-hover/rail:opacity-100">
                    <Link
                      href={item.href}
                      className="block rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#fafafa] hover:bg-white/[0.06]"
                    >
                      {item.label}
                    </Link>
                    {item.children && (
                      <div className="mt-1 space-y-0.5 border-t border-white/[0.06] pt-1">
                        {item.children.map((sub) => (
                          <Link
                            key={sub.href}
                            href={sub.href}
                            className="block rounded-lg px-2.5 py-1.5 text-[11.5px] text-[#8e8e96] transition-colors hover:bg-white/[0.05] hover:text-[#fafafa]"
                          >
                            {sub.label}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </nav>

          <div className="flex w-full flex-col items-center gap-2 border-t border-white/[0.06] pt-3 lg:mb-2">
            {canEditSettings && (
              <Link
                href="/settings"
                aria-label="Settings & Users"
                title="Settings & Users"
                className={cn(
                  "flex h-[34px] w-[34px] items-center justify-center rounded-lg transition-colors",
                  pathname === "/settings"
                    ? "bg-white/[0.08] text-[#fafafa]"
                    : "text-[#8e8e96] hover:bg-white/[0.05] hover:text-[#fafafa]"
                )}
              >
                <Settings className="h-[15px] w-[15px]" strokeWidth={1.65} />
              </Link>
            )}
            <UserAvatar name={profile.actorName} username={profile.username} size="xs" />
            <Button
              variant="ghost"
              size="icon"
              aria-label="Sign Out"
              title="Sign Out"
              onClick={logout}
              className="h-8 w-8 rounded-lg text-[#8e8e96] hover:bg-white/[0.06] hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      );
    }

    return (
      <div className="flex h-full flex-col bg-[#09090b] text-[#fafafa]">
        <div
          data-project-switcher
          data-tour="project-switcher"
          className="relative flex h-14 shrink-0 items-center border-b border-white/[0.06] px-3 pr-10 lg:mt-[9px] lg:border-b-0 lg:pr-3"
        >
          <button
            type="button"
            aria-label="Switch Project"
            aria-expanded={switcherOpen}
            onClick={() => setSwitcherOpen((v) => !v)}
            className="flex w-full min-w-0 items-center justify-between gap-2.5 rounded-xl border border-white/[0.07] bg-[#111113] px-3 py-2 text-left transition-all duration-150 active:scale-[0.98] hover:border-white/[0.13] hover:bg-[#161619] cursor-pointer"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", activeRagDot)} />
              <div className="min-w-0">
                <div className="truncate text-[13.5px] font-semibold leading-tight tracking-tight text-[#fafafa]">
                  {activeTitle}
                </div>
                <div className="truncate font-mono text-[11px] leading-tight text-zinc-400 tabular-nums">
                  CN {activeCn} · {Math.round(activeProject?.overallProgressPct ?? 0)}%
                </div>
              </div>
            </div>
            <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-[#8e8e96]" strokeWidth={1.6} />
          </button>

          {switcherOpen && renderProjectSwitcherMenu(false)}
        </div>

      {/* Clear icon-led navigation with curved L-branch sub-tree */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3">
        {CORE_ROOMS.map((item) => {
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          const hasChildren = Boolean(item.children?.length);
          const isExpanded = expandedRooms[item.href] ?? active;
          const defaultTab = item.children?.[0]?.tab;
          const activeDelayBadge = activeProject
            ? activeProject.floatTotal < 0 || activeProject.statusRag !== "GREEN"
              ? 1
              : 0
            : delayCount;

          const tourIdMap: Record<string, string> = {
            "/": "room-overview",
            "/schedule": "room-schedule",
            "/delivery": "room-delivery",
            "/finance": "room-finance",
            "/updates": "room-updates",
          };
          const tourId = tourIdMap[item.href];

          return (
            <div key={item.href} data-tour={tourId} className="space-y-0.5">
              <div
                className={cn(
                  "group/nav relative flex items-center rounded-lg transition-all duration-150",
                  active
                    ? "bg-white/[0.065] text-[#f3f4f6]"
                    : "text-[#a1a1aa] hover:bg-white/[0.03] hover:text-[#f3f4f6]"
                )}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-0 top-1/2 h-4 w-[2.5px] -translate-y-1/2 rounded-full bg-[#fafafa]"
                  />
                )}
                <Link
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="flex flex-1 items-center gap-2.5 px-2.5 py-2.5 text-[14px] font-medium min-w-0"
                >
                  <Icon
                    className={cn(
                      "h-[17px] w-[17px] shrink-0 transition-colors",
                      active ? "text-[#fafafa]" : "text-zinc-400 group-hover/nav:text-zinc-200"
                    )}
                    strokeWidth={1.75}
                  />
                  <span className="truncate flex-1">{item.label}</span>
                  {item.href === "/schedule" && activeDelayBadge > 0 && (
                    <span className="rounded-full bg-white/[0.06] px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-zinc-400">
                      {activeDelayBadge}
                    </span>
                  )}
                </Link>
                {hasChildren && (
                  <button
                    type="button"
                    aria-label={`Toggle ${item.label} submenu`}
                    onClick={() =>
                      setExpandedRooms((prev) => ({
                        ...prev,
                        [item.href]: !(prev[item.href] ?? active),
                      }))
                    }
                    className="mr-0.5 rounded-md p-1 text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-zinc-200 cursor-pointer"
                  >
                    <ChevronRight
                      className={cn("h-3.5 w-3.5 transition-transform duration-200", isExpanded && "rotate-90")}
                    />
                  </button>
                )}
              </div>

              {hasChildren && isExpanded && (
                <div className="animate-pop-in relative ml-5 mt-1 space-y-0.5 pl-4 py-0.5">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-0 top-0 bottom-3.5 w-px bg-white/[0.09]"
                  />
                  {item.children!.map((sub) => {
                    const SubIcon = sub.icon;
                    const subActive = active && ((currentTab || defaultTab) === sub.tab);
                    return (
                      <Link
                        key={sub.href}
                        href={sub.href}
                        onClick={() => setMobileOpen(false)}
                        className={cn(
                          "relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] transition-all duration-150",
                          subActive
                            ? "bg-white/[0.06] font-medium text-[#f3f4f6]"
                            : "text-[#a1a1aa] hover:bg-white/[0.03] hover:text-[#f3f4f6]"
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute -left-4 top-1/2 h-3 w-3.5 -translate-y-full rounded-bl-lg border-b border-l border-white/[0.09]"
                        />
                        <SubIcon
                          className={cn("h-3.5 w-3.5 shrink-0", subActive ? "text-[#fafafa]" : "text-zinc-500")}
                          strokeWidth={1.75}
                        />
                        <span className="truncate flex-1">{sub.label}</span>
                        {subActive && (
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#fafafa]" />
                        )}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div className="border-t border-white/[0.06] px-3 py-2.5 space-y-1.5 lg:mb-2">
        {canEditSettings && (
          <Link
            href="/settings"
            onClick={() => setMobileOpen(false)}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2.5 text-[14px] font-medium transition-colors duration-150",
              pathname === "/settings"
                ? "bg-white/[0.065] text-[#f3f4f6]"
                : "text-[#8e95a5] hover:bg-white/[0.03] hover:text-[#f3f4f6]"
            )}
          >
            <Settings
              className={cn("h-[17px] w-[17px] shrink-0", pathname === "/settings" ? "text-[#fafafa]" : "text-zinc-400")}
              strokeWidth={1.75}
            />
            <span>Settings &amp; Users</span>
          </Link>
        )}

        <div className="flex items-center justify-between gap-2 px-2 py-1.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <UserAvatar name={profile.actorName} username={profile.username} size="sm" />
            <div className="min-w-0">
              <div className="truncate text-[13px] font-semibold text-[#f3f4f6]">{profile.actorName}</div>
              <div className="truncate text-[11.5px] text-zinc-400">
                @{profile.username || "session"}
              </div>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Sign Out"
            title="Sign Out"
            onClick={logout}
            className="h-8 w-8 shrink-0 rounded-lg text-zinc-400 hover:bg-white/[0.06] hover:text-white"
          >
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
    );
  };

  return (
    <div className="flex min-h-screen w-full overflow-x-clip bg-[#09090b]">
      <Suspense fallback={null}>
        <TabSearchObserver onTabChange={setCurrentTab} />
      </Suspense>
      <aside
        className={cn(
          "group/sidebar relative hidden lg:block lg:shrink-0 bg-[#09090b] transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] z-40",
          sidebarCollapsed ? "lg:w-[52px]" : "lg:w-[264px]"
        )}
      >
        <div className="sticky top-0 h-screen relative">
          {renderSidebarContent(sidebarCollapsed)}
          <button
            type="button"
            aria-label="Toggle sidebar edge"
            title="Toggle sidebar (⌘B)"
            onClick={toggleSidebar}
            className="group/seam absolute -right-1.5 top-4 bottom-4 z-50 hidden w-2 items-center justify-center cursor-col-resize lg:flex"
          >
            <span className="h-full w-px bg-transparent transition-colors duration-150 group-hover/sidebar:bg-white/[0.08] group-hover/seam:bg-white/25" />
          </button>
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/75 backdrop-blur-xs animate-backdrop-in" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-72 max-w-[85vw] border-r border-white/[0.08] animate-slide-in-left">
            {renderSidebarContent(false)}
            <button
              aria-label="Close navigation"
              onClick={() => setMobileOpen(false)}
              className="absolute right-2.5 top-4.5 rounded-md p-1 text-[#8e8e96] transition-colors hover:bg-white/[0.06] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col bg-[#0c0c0e] lg:my-2 lg:mr-2 lg:rounded-2xl lg:border lg:border-white/[0.07] overflow-x-clip">
        <header className="sticky top-0 z-30 grid h-14 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-white/[0.06] bg-[#0c0c0e]/85 px-4 backdrop-blur-xl sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:rounded-t-2xl lg:px-6">
          {(syncing || switchingProject) && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[2px] overflow-hidden bg-white/[0.04]"
            >
              <span className="block h-full w-1/3 bg-[#fafafa] animate-silk-bar" />
            </span>
          )}

          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setMobileOpen(true)}
              className="rounded-md p-1.5 text-[#8e8e96] hover:bg-white/[0.06] hover:text-white lg:hidden shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-label={sidebarCollapsed ? "Expand Sidebar" : "Minimize Sidebar"}
              title="Toggle sidebar (⌘B)"
              onClick={toggleSidebar}
              className="hidden h-[26px] w-[26px] shrink-0 items-center justify-center rounded-md text-[#8e8e96] transition-colors hover:bg-white/[0.06] hover:text-[#fafafa] lg:inline-flex cursor-pointer"
            >
              <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <rect x="2" y="2.5" width="12" height="11" rx="2" />
                <line x1="6" y1="2.5" x2="6" y2="13.5" />
              </svg>
            </button>
            <span aria-hidden="true" className="hidden h-3.5 w-px bg-white/[0.08] lg:inline-block shrink-0" />
            <h1 className="min-w-0 truncate text-[13.5px] font-semibold tracking-tight text-[#fafafa]">
              {pathname === "/" ? activeTitle : roomTitle}
            </h1>
          </div>

          <button
            type="button"
            aria-label="Open Command Palette"
            onClick={() => setPaletteOpen(true)}
            className="hidden sm:flex h-8 w-[160px] md:w-[200px] xl:w-[240px] justify-self-center items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 text-xs text-zinc-400 transition-all duration-150 hover:border-white/[0.15] hover:bg-white/[0.05] hover:text-[#fafafa] active:scale-[0.99] cursor-pointer"
          >
            <span className="truncate">Search…</span>
            <span className="font-mono text-[10.5px] text-zinc-400 shrink-0">⌘K</span>
          </button>

          <div data-tour="topbar-tools" className="flex items-center justify-self-end gap-1.5 shrink-0">
            <button
              type="button"
              aria-label="Open Command Palette"
              onClick={() => setPaletteOpen(true)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#8e8e96] transition-colors hover:bg-white/[0.06] hover:text-white sm:hidden cursor-pointer"
            >
              <Search className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="Start Interactive Demo Tour"
              title="Start Demo Tour"
              onClick={() => {
                try {
                  sessionStorage.removeItem("pms_tour_active_step");
                } catch {
                  // Ignore storage errors
                }
                setGuideOpen(true);
              }}
              className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-[#8e8e96] transition-colors hover:bg-white/[0.05] hover:text-[#fafafa] cursor-pointer"
            >
              <svg viewBox="0 0 12 12" className="h-2.5 w-2.5 fill-current" aria-hidden="true">
                <path d="M2.5 1.75v8.5L10 6 2.5 1.75Z" />
              </svg>
              <span className="hidden md:inline">Demo</span>
            </button>
            <Button size="sm" className="hidden sm:inline-flex h-8 rounded-lg px-3 text-xs font-medium" asChild>
              <Link href={canImportData ? "/updates?tab=upload" : "/updates?tab=reports"}>
                {canImportData ? "Upload Update" : "Executive Report"}
              </Link>
            </Button>
            {user?.role === "ADMIN" && (
              <Select value={profile.role} onValueChange={(v) => setRole(v as UserRole)}>
                <SelectTrigger
                  className="h-8 w-auto min-w-0 gap-1 rounded-lg border-transparent bg-transparent px-1.5 sm:px-2 text-xs font-medium text-[#8e8e96] shadow-none hover:bg-white/[0.05] hover:text-[#fafafa] focus:ring-0"
                  aria-label="Switch Role Preview"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ADMIN">Admin</SelectItem>
                  <SelectItem value="DIRECTOR">Director</SelectItem>
                  <SelectItem value="PROJECT_DIRECTOR">Project Director</SelectItem>
                </SelectContent>
              </Select>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 pb-24 md:pb-6 lg:p-6 min-w-0">{children}</main>
      </div>

      {/* Minimal Obsidian Mobile Dock */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed inset-x-3 bottom-3 z-40 flex items-center justify-between gap-1 rounded-xl border border-white/[0.09] bg-[#111114]/95 p-1 shadow-[0_14px_38px_rgba(0,0,0,0.8)] backdrop-blur-2xl md:hidden"
      >
        {[
          { href: "/", label: "Overview" },
          { href: "/schedule", label: "Schedule" },
          { href: "/delivery", label: "Delivery" },
          { href: "/finance", label: "Cash" },
          { href: "/updates", label: "Updates" },
        ].map((item) => {
          const isDockActive =
            item.href === "/" ? pathname === "/" : pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-[11px] font-medium transition-all duration-150 active:scale-95",
                isDockActive ? "bg-white/[0.1] text-[#fafafa]" : "text-[#8e8e96] hover:text-zinc-200"
              )}
            >
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        onSyncNow={handleSyncNow}
      />

      <QuickGuideModal
        open={guideOpen}
        onOpenChange={setGuideOpen}
        onOpenCommandPalette={() => setPaletteOpen(true)}
        onConfigureStep={handleTourConfigure}
      />

      {syncToast && (
        <div
          role="status"
          className="fixed bottom-16 right-4 z-50 md:bottom-5 rounded-lg border border-white/[0.1] bg-[#141417]/95 px-3 py-2 text-xs text-zinc-200 shadow-2xl backdrop-blur-xl animate-pop-in"
        >
          {syncToast}
        </div>
      )}

      <Dialog open={addProjectOpen} onOpenChange={setAddProjectOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Add New Project</DialogTitle>
          </DialogHeader>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2.5 text-xs">
            <span className="font-medium text-amber-200">Import directly from Primavera P6 or Excel</span>
            <Button
              size="sm"
              variant="outline"
              className="shrink-0"
              onClick={() => {
                setAddProjectOpen(false);
                router.push("/updates?tab=upload");
              }}
            >
              <Upload className="h-3.5 w-3.5" />
              Upload File
            </Button>
          </div>

          <form onSubmit={handleCreateProject} className="space-y-3">
            {createError && (
              <div className="rounded-md border border-red-900/70 bg-red-950/40 px-3 py-2 text-xs text-red-300">
                {createError}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="new-cn">Contract Number (CN)</Label>
                <Input
                  id="new-cn"
                  required
                  value={newProjectForm.contractNo}
                  onChange={(e) => setNewProjectForm({ ...newProjectForm, contractNo: e.target.value })}
                  placeholder="4400023100"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-prog">Program</Label>
                <Select
                  value={newProjectForm.programId}
                  onValueChange={(v) => setNewProjectForm({ ...newProjectForm, programId: v })}
                >
                  <SelectTrigger id="new-prog">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PRG-SS">S/S Substation</SelectItem>
                    <SelectItem value="PRG-UG">UG Cable</SelectItem>
                    <SelectItem value="PRG-OHTL">OHTL Line</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-name">Project Name</Label>
              <Input
                id="new-name"
                required
                value={newProjectForm.name}
                onChange={(e) => setNewProjectForm({ ...newProjectForm, name: e.target.value })}
                placeholder="Dammam North 115/13.8kV Substation"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-pm">Project Manager</Label>
              <Input
                id="new-pm"
                value={newProjectForm.pmName}
                onChange={(e) => setNewProjectForm({ ...newProjectForm, pmName: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="new-val">Contract Value (SAR)</Label>
                <Input
                  id="new-val"
                  type="number"
                  value={newProjectForm.projectValue}
                  onChange={(e) => setNewProjectForm({ ...newProjectForm, projectValue: e.target.value })}
                  placeholder="45000000"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-bac">Budget (SAR)</Label>
                <Input
                  id="new-bac"
                  type="number"
                  value={newProjectForm.budgetBac}
                  onChange={(e) => setNewProjectForm({ ...newProjectForm, budgetBac: e.target.value })}
                  placeholder="38000000"
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddProjectOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={creatingProject}>
                {creatingProject ? "Creating..." : "Create Project"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {globalDrag && pathname !== "/data-import" && pathname !== "/updates" && !pathname.startsWith("/projects/") && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#0b0c10]/70 backdrop-blur-md p-6">
          <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-white/[0.22] bg-[#12141b]/95 px-10 py-8 text-center shadow-2xl">
            <div className="flex items-center gap-1.5">
              {[".XER", ".XML", ".ZIP", ".XLSX"].map((ext) => (
                <span key={ext} className="rounded-full border border-white/[0.1] bg-white/[0.05] px-2.5 py-0.5 font-mono text-[10px] text-zinc-200">
                  {ext}
                </span>
              ))}
            </div>
            <div className="text-base font-semibold text-[#f3f4f6]">Drop Primavera P6 or Excel File</div>
            <div className="text-xs text-[#8e95a5]">Release to preview deltas inside Updates</div>
          </div>
        </div>
      )}
    </div>
  );
}
