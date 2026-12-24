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
    const restored = await prisma.commissioningTest.update({ where: { id }, data: { archivedAt: null } });
    await logAudit({ ...actor, action: "RESTORE", entityType: "CommissioningTest", entityId: id, details: `Restored commissioning test '${restored.testCode}'.` });
    return NextResponse.json(restored);
  }

  const updated = await prisma.commissioningTest.update({
    where: { id },
    data: {
      ...(body.status !== undefined && { status: body.status }),
      ...(body.actualDate !== undefined && { actualDate: body.actualDate }),
    },
  });
  await logAudit({ ...actor, action: "UPDATE", entityType: "CommissioningTest", entityId: id, details: `Updated commissioning test '${updated.testCode}'.` });
  return NextResponse.json(updated);
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(req, ["ADMIN"]);
  if ("error" in auth) return auth.error;
  const { actor } = auth;
  const { id } = await context.params;
  const archived = await prisma.commissioningTest.update({ where: { id }, data: { archivedAt: new Date() } });
  await logAudit({ ...actor, action: "ARCHIVE", entityType: "CommissioningTest", entityId: id, details: `Archived commissioning test '${archived.testCode}'.` });
  return NextResponse.json(archived);
}
