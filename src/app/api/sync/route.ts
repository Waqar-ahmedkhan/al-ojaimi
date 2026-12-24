import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { requireAuth } from "@/lib/api-guard";
import { computeRagStatus } from "@/lib/evm";

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN", "PROJECT_DIRECTOR"]);
  if ("error" in auth) return auth.error;
  const { actor } = auth;
  const settings = await prisma.appSetting.findUnique({ where: { id: "default" } });
  const projects = await prisma.project.findMany({ where: { archivedAt: null } });

  let alertsTriggered = 0;
  for (const p of projects) {
    const rag = computeRagStatus(
      p.spi,
      p.floatTotal,
      settings?.spiAmberThreshold ?? 0.95,
      settings?.spiRedThreshold ?? 0.9
    );
    if (rag !== p.statusRag) {
      await prisma.project.update({ where: { id: p.id }, data: { statusRag: rag } });
    }
    if (p.spi < 1 || p.floatTotal < 0) alertsTriggered += 1;
  }

  const now = new Date();
  await prisma.appSetting.upsert({
    where: { id: "default" },
    update: { lastSyncAt: now },
    create: { id: "default", lastSyncAt: now },
  });

  await prisma.syncRun.create({
    data: {
      fileName: settings?.p6Mode === "EPPM_API" ? "P6 EPPM REST Sync" : "Portfolio Re-Evaluation Sync",
      sourceType: settings?.p6Mode === "EPPM_API" ? "API" : "DB",
      status: "SUCCESS",
      recordsParsed: projects.length,
      warningsJson: "[]",
      summary: `Synchronized ${projects.length} active projects; ${alertsTriggered} delay alerts active.`,
    },
  });

  await logAudit({
    ...actor,
    action: "SYNC",
    entityType: "Portfolio",
    entityId: "PORT-DMM-01",
    details: `Triggered manual Sync Now (${projects.length} projects evaluated, ${alertsTriggered} delay alerts).`,
  });

  return NextResponse.json({ ok: true, syncedAt: now.toISOString(), projectsEvaluated: projects.length, alertsTriggered });
}
