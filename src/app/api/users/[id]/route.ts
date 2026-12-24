import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { requireAuth } from "@/lib/api-guard";

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(req, ["ADMIN"]);
  if ("error" in auth) return auth.error;
  const { actor } = auth;

  const { id } = await context.params;
  const body = await req.json();

  if (body.restore) {
    const restored = await prisma.user.update({
      where: { id },
      data: { archivedAt: null },
      select: { id: true, username: true, fullName: true, role: true, archivedAt: true },
    });
    await logAudit({
      ...actor,
      action: "RESTORE",
      entityType: "User",
      entityId: id,
      details: `Restored user '${restored.username}'.`,
    });
    return NextResponse.json(restored);
  }

  const updated = await prisma.user.update({
    where: { id },
    data: {
      ...(body.fullName !== undefined && { fullName: body.fullName }),
      ...(body.email !== undefined && { email: body.email }),
      ...(body.role !== undefined && { role: body.role }),
      ...(body.assignedProjectIds !== undefined && { assignedProjectIds: body.assignedProjectIds }),
      ...(body.password && String(body.password).length >= 6 && { passwordHash: hashPassword(String(body.password)) }),
    },
    select: {
      id: true,
      username: true,
      fullName: true,
      email: true,
      role: true,
      assignedProjectIds: true,
      archivedAt: true,
    },
  });

  await logAudit({
    ...actor,
    action: "UPDATE",
    entityType: "User",
    entityId: id,
    details: `Updated user '${updated.username}' (role=${updated.role}).`,
  });
  return NextResponse.json(updated);
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth(req, ["ADMIN"]);
  if ("error" in auth) return auth.error;
  const { user, actor } = auth;

  const { id } = await context.params;
  if (user.id === id) {
    return NextResponse.json({ error: "You cannot archive your own active administrator account." }, { status: 400 });
  }

  const archived = await prisma.user.update({
    where: { id },
    data: { archivedAt: new Date() },
    select: { id: true, username: true, fullName: true, archivedAt: true },
  });

  await logAudit({
    ...actor,
    action: "ARCHIVE",
    entityType: "User",
    entityId: id,
    details: `Archived user '${archived.username}'.`,
  });
  return NextResponse.json(archived);
}
