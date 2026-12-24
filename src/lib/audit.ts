import { prisma } from "@/lib/prisma";
import { getSessionFromRequest } from "@/lib/auth";
import type { NextRequest } from "next/server";

export function getActor(req?: NextRequest | Request) {
  const session = getSessionFromRequest(req);
  if (session) {
    return {
      actorName: `${session.fullName} (${session.username})`,
      actorRole: session.role,
    };
  }
  const actorName = req?.headers.get("x-actor-name") || "System Administrator";
  const actorRole = req?.headers.get("x-actor-role") || "ADMIN";
  return { actorName, actorRole };
}

export async function logAudit(params: {
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId?: string;
  details: string;
}) {
  try {
    await prisma.auditLog.create({
      data: {
        actorName: params.actorName,
        actorRole: params.actorRole,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId ?? "",
        details: params.details,
      },
    });
  } catch (e) {
    console.error("Failed to write audit log:", e);
  }
}
