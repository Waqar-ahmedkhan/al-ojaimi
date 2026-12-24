import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { requireAuth } from "@/lib/api-guard";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const includeArchived = req.nextUrl.searchParams.get("includeArchived") === "true";
  const items = await prisma.program.findMany({
    where: includeArchived ? {} : { archivedAt: null },
    include: {
      portfolio: { select: { id: true, name: true } },
      projects: { where: { archivedAt: null } },
    },
    orderBy: { code: "asc" },
  });
  return NextResponse.json(items);
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN", "PROJECT_DIRECTOR"]);
  if ("error" in auth) return auth.error;
  const { actor } = auth;
  const body = await req.json();
  let portfolioId = body.portfolioId;
  if (!portfolioId) {
    const first = await prisma.portfolio.findFirst({ where: { archivedAt: null } });
    portfolioId = first?.id;
  }
  const created = await prisma.program.create({
    data: {
      portfolioId,
      code: body.code || "S/S",
      name: body.name || "New Program",
      description: body.description || "",
    },
  });
  await logAudit({ ...actor, action: "CREATE", entityType: "Program", entityId: created.id, details: `Created program '${created.code} — ${created.name}'.` });
  return NextResponse.json(created, { status: 201 });
}
