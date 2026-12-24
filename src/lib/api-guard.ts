import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { FloatBucketDto } from "@/types/pms";

export interface AuthenticatedActor {
  user: {
    id: string;
    username: string;
    fullName: string;
    role: string;
    assignedProjectIds: string;
  };
  actor: {
    actorName: string;
    actorRole: string;
  };
}

export type AuthGuardResult =
  | AuthenticatedActor
  | { error: NextResponse };

export async function requireAuth(
  req: NextRequest | Request,
  allowedRoles?: string[]
): Promise<AuthGuardResult> {
  const session = getSessionFromRequest(req);
  if (!session) {
    return {
      error: NextResponse.json({ error: "Authentication required" }, { status: 401 }),
    };
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      username: true,
      fullName: true,
      role: true,
      assignedProjectIds: true,
      archivedAt: true,
    },
  });

  if (!user || user.archivedAt) {
    return {
      error: NextResponse.json({ error: "Session user is inactive or missing" }, { status: 401 }),
    };
  }

  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return {
      error: NextResponse.json(
        { error: `Forbidden: requires role ${allowedRoles.join(" or ")}` },
        { status: 403 }
      ),
    };
  }

  return {
    user: {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      role: user.role,
      assignedProjectIds: user.assignedProjectIds,
    },
    actor: {
      actorName: `${user.fullName} (${user.username})`,
      actorRole: user.role,
    },
  };
}

export function hasProjectAccess(
  user: AuthenticatedActor["user"],
  projectIdOrCn: string
): boolean {
  if (user.role === "ADMIN" || user.role === "DIRECTOR") return true;
  const assigned = (user.assignedProjectIds || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (assigned.length === 0) return true;
  return assigned.includes(projectIdOrCn);
}

export function safeNumber(value: unknown, fallback = 0): number {
  if (value === null || value === undefined || value === "") return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function parseFloatBuckets(raw: string | null | undefined): FloatBucketDto[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function resolveActiveProjectId(requestedId?: string): Promise<string | null> {
  if (requestedId) {
    const found = await prisma.project.findFirst({
      where: { OR: [{ id: requestedId }, { contractNo: requestedId }], archivedAt: null },
      select: { id: true },
    });
    if (found) return found.id;
  }
  const fallback = await prisma.project.findFirst({
    where: { archivedAt: null },
    select: { id: true },
    orderBy: { contractNo: "asc" },
  });
  return fallback?.id ?? null;
}
