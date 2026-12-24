import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { requireAuth, resolveActiveProjectId } from "@/lib/api-guard";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const includeArchived = req.nextUrl.searchParams.get("includeArchived") === "true";
  const projectId = req.nextUrl.searchParams.get("projectId");
  const items = await prisma.riskItem.findMany({
    where: {
      ...(includeArchived ? {} : { archivedAt: null }),
      ...(projectId ? { projectId } : {}),
    },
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
  const created = await prisma.riskItem.create({
    data: {
      projectId,
      title: body.title || "Untitled Risk / Issue",
      category: body.category || "Schedule",
      severity: body.severity || "HIGH",
      probability: body.probability || "Medium",
      impact: body.impact || "Schedule Delay",
      owner: body.owner || "Project Manager",
      mitigation: body.mitigation || "",
      status: body.status || "OPEN",
      isAutoAlert: Boolean(body.isAutoAlert),
    },
    include: { project: { select: { id: true, name: true, contractNo: true } } },
  });
  await logAudit({ ...actor, action: "CREATE", entityType: "RiskItem", entityId: created.id, details: `Logged risk '${created.title}'.` });
  return NextResponse.json(created, { status: 201 });
}
