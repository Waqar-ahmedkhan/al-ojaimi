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
    const restored = await prisma.riskItem.update({ where: { id }, data: { archivedAt: null } });
    await logAudit({ ...actor, action: "RESTORE", entityType: "RiskItem", entityId: id, details: `Restored risk '${restored.title}'.` });
    return NextResponse.json(restored);
  }

  const updated = await prisma.riskItem.update({
    where: { id },
    data: {
      ...(body.status !== undefined && { status: body.status }),
      ...(body.severity !== undefined && { severity: body.severity }),
      ...(body.mitigation !== undefined && { mitigation: body.mitigation }),
    },
  });
  await logAudit({ ...actor, action: "UPDATE", entityType: "RiskItem", entityId: id, details: `Updated risk '${updated.title}'.` });
  return NextResponse.json(updated);
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(req, ["ADMIN"]);
  if ("error" in auth) return auth.error;
  const { actor } = auth;
  const { id } = await context.params;
  const archived = await prisma.riskItem.update({ where: { id }, data: { archivedAt: new Date() } });
  await logAudit({ ...actor, action: "ARCHIVE", entityType: "RiskItem", entityId: id, details: `Archived risk '${archived.title}'.` });
  return NextResponse.json(archived);
}
