import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { requireAuth } from "@/lib/api-guard";

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const body = await req.json();
  const auth = await requireAuth(req, body.restore ? ["ADMIN"] : ["ADMIN", "PROJECT_DIRECTOR"]);
  if ("error" in auth) return auth.error;
  const { actor } = auth;

  if (body.restore) {
    const restored = await prisma.program.update({ where: { id }, data: { archivedAt: null } });
    await logAudit({ ...actor, action: "RESTORE", entityType: "Program", entityId: id, details: `Restored program '${restored.name}'.` });
    return NextResponse.json(restored);
  }

  const updated = await prisma.program.update({
    where: { id },
    data: {
      ...(body.code !== undefined && { code: body.code }),
      ...(body.name !== undefined && { name: body.name }),
      ...(body.description !== undefined && { description: body.description }),
    },
  });
  await logAudit({ ...actor, action: "UPDATE", entityType: "Program", entityId: id, details: `Updated program '${updated.name}'.` });
  return NextResponse.json(updated);
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(req, ["ADMIN"]);
  if ("error" in auth) return auth.error;
  const { actor } = auth;
  const { id } = await context.params;
  const archived = await prisma.program.update({ where: { id }, data: { archivedAt: new Date() } });
  await logAudit({ ...actor, action: "ARCHIVE", entityType: "Program", entityId: id, details: `Archived program '${archived.name}'.` });
  return NextResponse.json(archived);
}
