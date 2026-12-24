import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { requireAuth, safeNumber } from "@/lib/api-guard";

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const body = await req.json();
  const auth = await requireAuth(req, body.restore ? ["ADMIN"] : ["ADMIN", "PROJECT_DIRECTOR"]);
  if ("error" in auth) return auth.error;
  const { actor } = auth;

  if (body.restore) {
    const restored = await prisma.procurementItem.update({ where: { id }, data: { archivedAt: null } });
    await logAudit({ ...actor, action: "RESTORE", entityType: "ProcurementItem", entityId: id, details: `Restored procurement item '${restored.itemCode}'.` });
    return NextResponse.json(restored);
  }

  const updated = await prisma.procurementItem.update({
    where: { id },
    data: {
      ...(body.status !== undefined && { status: body.status }),
      ...(body.forecastDate !== undefined && { forecastDate: body.forecastDate }),
      ...(body.varianceDays !== undefined && { varianceDays: Math.trunc(safeNumber(body.varianceDays, 0)) }),
    },
  });
  await logAudit({ ...actor, action: "UPDATE", entityType: "ProcurementItem", entityId: id, details: `Updated procurement item '${updated.itemCode}'.` });
  return NextResponse.json(updated);
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(req, ["ADMIN"]);
  if ("error" in auth) return auth.error;
  const { actor } = auth;
  const { id } = await context.params;
  const archived = await prisma.procurementItem.update({ where: { id }, data: { archivedAt: new Date() } });
  await logAudit({ ...actor, action: "ARCHIVE", entityType: "ProcurementItem", entityId: id, details: `Archived procurement item '${archived.itemCode}'.` });
  return NextResponse.json(archived);
}
