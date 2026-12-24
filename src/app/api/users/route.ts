import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { requireAuth } from "@/lib/api-guard";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN"]);
  if ("error" in auth) return auth.error;
  const includeArchived = req.nextUrl.searchParams.get("includeArchived") === "true";
  const users = await prisma.user.findMany({
    where: includeArchived ? {} : { archivedAt: null },
    select: {
      id: true,
      username: true,
      fullName: true,
      email: true,
      role: true,
      assignedProjectIds: true,
      lastLoginAt: true,
      archivedAt: true,
      createdAt: true,
    },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json(users);
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN"]);
  if ("error" in auth) return auth.error;
  const { actor } = auth;

  const body = await req.json();
  const username = String(body.username || "").trim().toLowerCase();
  const fullName = String(body.fullName || "").trim();
  const password = String(body.password || "");
  if (!username || !fullName || password.length < 6) {
    return NextResponse.json(
      { error: "Username, full name, and a password (min 6 characters) are required." },
      { status: 400 }
    );
  }

  const existing = await prisma.user.findUnique({ where: { username } });
  if (existing) {
    return NextResponse.json({ error: `Username '${username}' already exists.` }, { status: 409 });
  }

  const created = await prisma.user.create({
    data: {
      username,
      fullName,
      email: String(body.email || "").trim(),
      passwordHash: hashPassword(password),
      role: body.role || "PROJECT_DIRECTOR",
      assignedProjectIds: String(body.assignedProjectIds || "").trim(),
    },
    select: {
      id: true,
      username: true,
      fullName: true,
      email: true,
      role: true,
      assignedProjectIds: true,
      lastLoginAt: true,
      archivedAt: true,
      createdAt: true,
    },
  });

  await logAudit({
    ...actor,
    action: "CREATE",
    entityType: "User",
    entityId: created.id,
    details: `Created user '${created.username}' (${created.role}).`,
  });

  return NextResponse.json(created, { status: 201 });
}
