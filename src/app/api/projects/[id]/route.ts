import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { hasProjectAccess, parseFloatBuckets, requireAuth } from "@/lib/api-guard";

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const { id } = await context.params;
  if (!hasProjectAccess(auth.user, id)) {
    return NextResponse.json({ error: "Forbidden: project not assigned to your account" }, { status: 403 });
  }
  const project = await prisma.project.findFirst({
    where: { OR: [{ id }, { contractNo: id }] },
    include: {
      program: { select: { id: true, code: true, name: true } },
      baselines: { orderBy: { isPrimary: "desc" } },
      wbsNodes: { orderBy: { budget: "desc" } },
      activities: { orderBy: { plannedStart: "asc" } },
      sCurvePoints: { orderBy: { sortOrder: "asc" } },
      commentaries: { orderBy: { createdAt: "desc" } },
      syncRuns: { orderBy: { createdAt: "desc" }, take: 10 },
      risks: { where: { archivedAt: null }, orderBy: { createdAt: "desc" } },
      engineeringDocs: { where: { archivedAt: null }, orderBy: { createdAt: "desc" } },
      procurementItems: { where: { archivedAt: null }, orderBy: { createdAt: "desc" } },
      commissioningTests: { where: { archivedAt: null }, orderBy: { createdAt: "desc" } },
    },
  });
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }
  if (!hasProjectAccess(auth.user, project.id) && !hasProjectAccess(auth.user, project.contractNo)) {
    return NextResponse.json({ error: "Forbidden: project not assigned to your account" }, { status: 403 });
  }
  return NextResponse.json({
    ...project,
    floatBuckets: parseFloatBuckets(project.floatBucketsJson),
  });
}

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const body = await req.json();
  const auth = await requireAuth(req, body.restore ? ["ADMIN"] : ["ADMIN", "PROJECT_DIRECTOR"]);
  if ("error" in auth) return auth.error;
  const { actor } = auth;

  if (body.restore) {
    const restored = await prisma.project.update({ where: { id }, data: { archivedAt: null } });
    await logAudit({ ...actor, action: "RESTORE", entityType: "Project", entityId: id, details: `Restored project '${restored.name}'.` });
    return NextResponse.json(restored);
  }

  const updated = await prisma.project.update({
    where: { id },
    data: {
      ...(body.name !== undefined && { name: body.name }),
      ...(body.pmName !== undefined && { pmName: body.pmName }),
      ...(body.peName !== undefined && { peName: body.peName }),
      ...(body.programId !== undefined && { programId: body.programId }),
      ...(body.projectType !== undefined && { projectType: body.projectType }),
      ...(body.summary !== undefined && { summary: body.summary }),
    },
  });
  await logAudit({ ...actor, action: "UPDATE", entityType: "Project", entityId: id, details: `Updated project '${updated.name}'.` });
  return NextResponse.json(updated);
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(req, ["ADMIN"]);
  if ("error" in auth) return auth.error;
  const { actor } = auth;
  const { id } = await context.params;
  const archived = await prisma.project.update({
    where: { id },
    data: { archivedAt: new Date() },
  });
  await logAudit({
    ...actor,
    action: "ARCHIVE",
    entityType: "Project",
    entityId: id,
    details: `Archived project '${archived.name}' (CN ${archived.contractNo}).`,
  });
  return NextResponse.json(archived);
}
