import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { requireAuth, resolveActiveProjectId } from "@/lib/api-guard";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const includeArchived = req.nextUrl.searchParams.get("includeArchived") === "true";
  const items = await prisma.engineeringDoc.findMany({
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
  const created = await prisma.engineeringDoc.create({
    data: {
      projectId,
      docCode: body.docCode || `ED-${Date.now().toString().slice(-4)}`,
      title: body.title || "Untitled Engineering Document",
      discipline: body.discipline || "Protection & Control",
      revision: body.revision || "Rev A",
      status: body.status || "IN_REVIEW",
      plannedDate: body.plannedDate || "",
      actualDate: body.actualDate || "",
      owner: body.owner || "Lead Engineer",
    },
    include: { project: { select: { id: true, name: true, contractNo: true } } },
  });
  await logAudit({ ...actor, action: "CREATE", entityType: "EngineeringDoc", entityId: created.id, details: `Added engineering doc '${created.docCode}'.` });
  return NextResponse.json(created, { status: 201 });
}
