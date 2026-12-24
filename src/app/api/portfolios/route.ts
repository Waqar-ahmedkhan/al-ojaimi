import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { requireAuth } from "@/lib/api-guard";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const includeArchived = req.nextUrl.searchParams.get("includeArchived") === "true";
  const items = await prisma.portfolio.findMany({
    where: includeArchived ? {} : { archivedAt: null },
    include: {
      programs: {
        where: { archivedAt: null },
        include: { projects: { where: { archivedAt: null } } },
      },
    },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json(items);
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN"]);
  if ("error" in auth) return auth.error;
  const { actor } = auth;
  const body = await req.json();
  const created = await prisma.portfolio.create({
    data: {
      name: body.name || "New Portfolio",
      manager: body.manager || "Eng. Safdar Khan",
      currency: body.currency || "SAR",
      description: body.description || "",
    },
  });
  await logAudit({
    ...actor,
    action: "CREATE",
    entityType: "Portfolio",
    entityId: created.id,
    details: `Created portfolio '${created.name}'.`,
  });
  return NextResponse.json(created, { status: 201 });
}
