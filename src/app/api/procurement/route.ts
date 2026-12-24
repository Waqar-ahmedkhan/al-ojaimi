import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { requireAuth, resolveActiveProjectId, safeNumber } from "@/lib/api-guard";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const includeArchived = req.nextUrl.searchParams.get("includeArchived") === "true";
  const items = await prisma.procurementItem.findMany({
    where: includeArchived ? {} : { archivedAt: null },
    include: { project: { select: { id: true, name: true, contractNo: true } } },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json(items);
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN", "PROJECT_DIRECTOR"]);
  if ("error" in auth) return auth.error;
  const { actor } = auth;
  const body = await req.json();
  const projectId = await resolveActiveProjectId(body.projectId);
  if (!projectId) {
    return NextResponse.json({ error: "No active project found." }, { status: 400 });
  }
  const created = await prisma.procurementItem.create({
    data: {
      projectId,
      itemCode: body.itemCode || `PO-${Date.now().toString().slice(-4)}`,
      name: body.name || "Untitled Equipment Package",
      vendor: body.vendor || "Approved Vendor",
      category: body.category || "Switchgear",
      status: body.status || "PO_ISSUED",
      fatDate: body.fatDate || "",
      deliveryDate: body.deliveryDate || "",
      forecastDate: body.forecastDate || body.deliveryDate || "",
      varianceDays: Math.trunc(safeNumber(body.varianceDays, 0)),
      costSar: safeNumber(body.costSar, 0),
    },
    include: { project: { select: { id: true, name: true, contractNo: true } } },
  });
  await logAudit({ ...actor, action: "CREATE", entityType: "ProcurementItem", entityId: created.id, details: `Added procurement package '${created.itemCode}'.` });
  return NextResponse.json(created, { status: 201 });
}
