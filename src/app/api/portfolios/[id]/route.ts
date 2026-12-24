import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { requireAuth } from "@/lib/api-guard";

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(req, ["ADMIN"]);
  if ("error" in auth) return auth.error;
  const { actor } = auth;
  const { id } = await context.params;
  const body = await req.json();

  if (body.restore) {
    const restored = await prisma.portfolio.update({
      where: { id },
      data: { archivedAt: null },
    });
    await logAudit({ ...actor, action: "RESTORE", entityType: "Portfolio", entityId: id, details: `Restored portfolio '${restored.name}'.` });
    return NextResponse.json(restored);
  }

  const updated = await prisma.portfolio.update({
    where: { id },
    data: {
      ...(body.name !== undefined && { name: body.name }),
      ...(body.manager !== undefined && { manager: body.manager }),
      ...(body.currency !== undefined && { currency: body.currency }),
      ...(body.description !== undefined && { description: body.description }),
    },
  });
  await logAudit({ ...actor, action: "UPDATE", entityType: "Portfolio", entityId: id, details: `Updated portfolio '${updated.name}'.` });
  return NextResponse.json(updated);
}

// Archive-only soft delete (never hard-deletes)
export async function DELETE(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(req, ["ADMIN"]);
  if ("error" in auth) return auth.error;
  const { actor } = auth;
  const { id } = await context.params;
  const archived = await prisma.portfolio.update({
    where: { id },
    data: { archivedAt: new Date() },
  });
  await logAudit({ ...actor, action: "ARCHIVE", entityType: "Portfolio", entityId: id, details: `Archived portfolio '${archived.name}'.` });
  return NextResponse.json(archived);
}
