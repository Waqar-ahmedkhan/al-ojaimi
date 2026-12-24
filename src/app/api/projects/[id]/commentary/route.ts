import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { requireAuth } from "@/lib/api-guard";

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(req, ["ADMIN", "PROJECT_DIRECTOR"]);
  if ("error" in auth) return auth.error;
  const { actor } = auth;
  const { id } = await context.params;
  const body = await req.json();

  const project = await prisma.project.findFirst({
    where: { OR: [{ id }, { contractNo: id }] },
    select: { id: true, name: true, dataDate: true },
  });
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const created = await prisma.pmCommentary.create({
    data: {
      projectId: project.id,
      authorName: body.authorName || actor.actorName,
      authorRole: body.authorRole || actor.actorRole,
      dataDate: body.dataDate || project.dataDate,
      delayNotes: body.delayNotes || "",
      recoveryPlan: body.recoveryPlan || "",
      floatJustification: body.floatJustification || "",
    },
  });

  await logAudit({
    ...actor,
    action: "COMMENT",
    entityType: "PmCommentary",
    entityId: created.id,
    details: `Added executive delay commentary on '${project.name}'.`,
  });

  return NextResponse.json(created, { status: 201 });
}
