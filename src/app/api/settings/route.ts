import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { requireAuth, safeNumber } from "@/lib/api-guard";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const [settings, syncRuns, auditLogs] = await Promise.all([
    prisma.appSetting.findUnique({ where: { id: "default" } }),
    prisma.syncRun.findMany({
      include: { project: { select: { name: true, contractNo: true } } },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    auth.user.role === "ADMIN"
      ? prisma.auditLog.findMany({
          orderBy: { createdAt: "desc" },
          take: 60,
        })
      : Promise.resolve([]),
  ]);
  return NextResponse.json({ settings, syncRuns, auditLogs });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN"]);
  if ("error" in auth) return auth.error;
  const { actor } = auth;
  const body = await req.json();

  const updated = await prisma.appSetting.upsert({
    where: { id: "default" },
    update: {
      ...(body.p6Mode !== undefined && { p6Mode: body.p6Mode }),
      ...(body.p6Endpoint !== undefined && { p6Endpoint: body.p6Endpoint }),
      ...(body.syncSchedule !== undefined && { syncSchedule: body.syncSchedule }),
      ...(body.currency !== undefined && { currency: body.currency }),
      ...(body.spiAmberThreshold !== undefined && { spiAmberThreshold: safeNumber(body.spiAmberThreshold, 0.95) }),
      ...(body.spiRedThreshold !== undefined && { spiRedThreshold: safeNumber(body.spiRedThreshold, 0.9) }),
      ...(body.cpiAmberThreshold !== undefined && { cpiAmberThreshold: safeNumber(body.cpiAmberThreshold, 0.95) }),
      ...(body.cpiRedThreshold !== undefined && { cpiRedThreshold: safeNumber(body.cpiRedThreshold, 0.9) }),
      ...(body.evmBasis !== undefined && { evmBasis: body.evmBasis }),
    },
    create: {
      id: "default",
      p6Mode: body.p6Mode || "FILE_IMPORT",
    },
  });

  await logAudit({
    ...actor,
    action: "UPDATE",
    entityType: "AppSetting",
    entityId: "default",
    details: `Updated P6 integration / threshold settings (mode=${updated.p6Mode}, schedule=${updated.syncSchedule}).`,
  });

  return NextResponse.json(updated);
}
