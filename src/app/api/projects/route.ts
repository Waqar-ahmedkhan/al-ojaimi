import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { requireAuth, safeNumber } from "@/lib/api-guard";
import { computeRagStatus } from "@/lib/evm";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const includeArchived = req.nextUrl.searchParams.get("includeArchived") === "true";
  const projects = await prisma.project.findMany({
    where: includeArchived ? {} : { archivedAt: null },
    include: { program: { select: { id: true, code: true, name: true } } },
    orderBy: { contractNo: "asc" },
  });
  return NextResponse.json(projects);
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN", "PROJECT_DIRECTOR"]);
  if ("error" in auth) return auth.error;
  const { actor } = auth;
  const body = await req.json();
  const cn = String(body.contractNo || "").trim() || `CN-${Date.now().toString().slice(-6)}`;
  const existing = await prisma.project.findFirst({
    where: { OR: [{ id: cn }, { contractNo: cn }] },
    select: { id: true },
  });
  if (existing) {
    return NextResponse.json({ error: `Contract CN ${cn} already exists.` }, { status: 409 });
  }
  let programId = body.programId;
  if (!programId) {
    const prg = await prisma.program.findFirst({ where: { archivedAt: null } });
    programId = prg?.id;
  }

  const budgetBac = safeNumber(body.budgetBac, 0);
  const projectValue = safeNumber(body.projectValue, budgetBac);
  const progress = Math.min(100, Math.max(0, safeNumber(body.overallProgressPct, 0)));
  const ev = Number(((budgetBac * progress) / 100).toFixed(2));
  const pv = safeNumber(body.plannedValue, ev);
  const ac = safeNumber(body.actualCost, 0);
  const spi = pv > 0 ? Number((ev / pv).toFixed(3)) : 1;
  const cpi = ac > 0 ? Number((ev / ac).toFixed(3)) : 1;
  const floatTotal = Math.trunc(safeNumber(body.floatTotal, 0));

  const created = await prisma.project.create({
    data: {
      id: cn,
      programId,
      contractNo: cn,
      name: body.name || "Untitled Substation Project",
      projectType: body.projectType || "115/13.8kV Substation",
      pmName: body.pmName || "Assigned Project Manager",
      peName: body.peName || "Assigned Project Engineer",
      summary: body.summary || "",
      dataDate: body.dataDate || new Date().toISOString().slice(0, 10),
      planStart: body.planStart || new Date().toISOString().slice(0, 10),
      baselineFinish: body.baselineFinish || "",
      forecastFinish: body.forecastFinish || body.baselineFinish || "",
      projectValue,
      budgetBac,
      earnedValue: ev,
      plannedValue: pv,
      actualCost: ac,
      overallProgressPct: progress,
      spi,
      cpi,
      floatTotal,
      tccDate: body.tccDate || "",
      pacDate: body.pacDate || "",
      facDate: body.facDate || "",
      statusRag: computeRagStatus(spi, floatTotal),
    },
    include: { program: { select: { id: true, code: true, name: true } } },
  });

  await logAudit({
    ...actor,
    action: "CREATE",
    entityType: "Project",
    entityId: created.id,
    details: `Created project '${created.name}' (CN ${created.contractNo}).`,
  });

  return NextResponse.json(created, { status: 201 });
}
