"use client";
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { ProjectDto, UserRole } from "@/types/pms";

export interface AuthenticatedUser {
  id: string;
  username: string;
  fullName: string;
  email: string;
  role: UserRole;
  assignedProjectIds: string;
}

interface RoleProfile {
  role: UserRole;
  label: string;
  actorName: string;
  username: string;
  assignedProjectIds: string[];
}

const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: "Admin",
  DIRECTOR: "Director",
  PROJECT_DIRECTOR: "Project Director",
};

interface RoleContextValue {
  user: AuthenticatedUser | null;
  loadingAuth: boolean;
  profile: RoleProfile;
  setRole: (role: UserRole) => void;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  projectsList: ProjectDto[];
  activeProjectId: string;
  activeProject: ProjectDto | null;
  setActiveProjectId: (id: string) => void;
  reloadProjects: () => Promise<void>;
  canManageEntities: boolean;
  canImportData: boolean;
  canEditSettings: boolean;
  canEditCommentary: boolean;
  canArchive: boolean;
  actorHeaders: () => Record<string, string>;
  refreshKey: number;
  triggerRefresh: () => void;
}

const RoleContext = createContext<RoleContextValue | null>(null);

export function RoleProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [previewRole, setPreviewRole] = useState<UserRole | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [projectsList, setProjectsList] = useState<ProjectDto[]>([]);
  const [activeProjectIdState, setActiveProjectIdState] = useState<string>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("pms_active_project_id") || "4400022064";
    }
    return "4400022064";
  });
  const hydratedRef = useRef(false);
  const lastProjectsRefreshRef = useRef<number>(-1);
  const projectsLoadedRef = useRef(false);

  const setActiveProjectId = useCallback((id: string) => {
    setActiveProjectIdState(id);
    if (typeof window !== "undefined") {
      localStorage.setItem("pms_active_project_id", id);
    }
  }, []);

  const reloadProjects = useCallback(async () => {
    if (pathname === "/login") return;
    try {
      const res = await fetch("/api/projects", { cache: "no-store" });
      if (res.ok) {
        const list: ProjectDto[] = await res.json();
        projectsLoadedRef.current = true;
        setProjectsList(list);
        if (list.length > 0) {
          setActiveProjectIdState((prev) => {
            const matched = list.find((p) => p.id === prev || p.contractNo === prev);
            const flagship = list.find((p) => p.contractNo === "4400022064");
            const resolved = matched ? matched.id : flagship ? flagship.id : list[0].id;
            if (typeof window !== "undefined") {
              localStorage.setItem("pms_active_project_id", resolved);
            }
            return resolved;
          });
        }
      }
    } catch {
      // ignore offline transient fetch errors
    }
  }, [pathname]);

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        const nextUser: AuthenticatedUser = d.user;
        hydratedRef.current = true;
        setUser((prev) =>
          prev &&
          prev.id === nextUser.id &&
          prev.username === nextUser.username &&
          prev.role === nextUser.role &&
          prev.fullName === nextUser.fullName &&
          prev.assignedProjectIds === nextUser.assignedProjectIds
            ? prev
            : nextUser
        );
      } else {
        hydratedRef.current = false;
        projectsLoadedRef.current = false;
        setUser(null);
        if (pathname !== "/login") {
          router.replace("/login");
        }
      }
    } catch {
      setUser(null);
    } finally {
      setLoadingAuth(false);
    }
  }, [pathname, router]);

  useEffect(() => {
    if (pathname === "/login") {
      hydratedRef.current = false;
      projectsLoadedRef.current = false;
      queueMicrotask(() => setLoadingAuth(false));
      return;
    }
    if (hydratedRef.current) return;
    refreshUser();
  }, [pathname, refreshUser]);

  useEffect(() => {
    if (pathname === "/login" || !user) return;
    if (projectsLoadedRef.current && lastProjectsRefreshRef.current === refreshKey) {
      return;
    }
    lastProjectsRefreshRef.current = refreshKey;
    reloadProjects();
  }, [pathname, user, refreshKey, reloadProjects]);

  const effectiveRole: UserRole =
    user?.role === "ADMIN" && previewRole ? previewRole : ((user?.role as UserRole) || "DIRECTOR");

  const assignedList =
    effectiveRole === "PROJECT_DIRECTOR" && user?.role === "ADMIN" && previewRole
      ? ["4400022064"]
      : (user?.assignedProjectIds || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);

  const profile: RoleProfile = {
    role: effectiveRole,
    label: ROLE_LABELS[effectiveRole] || "User",
    actorName: user ? user.fullName : "Guest",
    username: user ? user.username : "",
    assignedProjectIds: assignedList,
  };

  const setRole = (next: UserRole) => {
    if (user?.role === "ADMIN") {
      setPreviewRole(next === "ADMIN" ? null : next);
    }
  };

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    hydratedRef.current = false;
    projectsLoadedRef.current = false;
    lastProjectsRefreshRef.current = -1;
    setUser(null);
    setPreviewRole(null);
    router.push("/login");
    router.refresh();
  };

  const triggerRefresh = () => setRefreshKey((k) => k + 1);

  const actorHeaders = () => ({
    "x-actor-name": user ? `${user.fullName} (${user.username})` : "System",
    "x-actor-role": effectiveRole,
  });

  const activeProject =
    projectsList.find((p) => p.id === activeProjectIdState || p.contractNo === activeProjectIdState) ??
    projectsList[0] ??
    null;
  const activeProjectId = activeProject?.id || activeProjectIdState;

  const value: RoleContextValue = {
    user,
    loadingAuth,
    profile,
    setRole,
    logout,
    refreshUser,
    projectsList,
    activeProjectId,
    activeProject,
    setActiveProjectId,
    reloadProjects,
    canManageEntities: effectiveRole === "ADMIN" || effectiveRole === "PROJECT_DIRECTOR",
    canImportData: effectiveRole === "ADMIN" || effectiveRole === "PROJECT_DIRECTOR",
    canEditSettings: effectiveRole === "ADMIN",
    canEditCommentary: effectiveRole === "ADMIN" || effectiveRole === "PROJECT_DIRECTOR",
    canArchive: effectiveRole === "ADMIN",
    actorHeaders,
    refreshKey,
    triggerRefresh,
  };

  return <RoleContext.Provider value={value}>{children}</RoleContext.Provider>;
}

export function useRole() {
  const ctx = useContext(RoleContext);
  if (!ctx) throw new Error("useRole must be used inside RoleProvider");
  return ctx;
}
