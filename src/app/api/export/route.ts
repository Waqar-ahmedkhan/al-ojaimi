import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { hasProjectAccess, requireAuth } from "@/lib/api-guard";

export const maxDuration = 60;

function neutralizeFormula(s: string): string {
  if (/^[=+@\t\r]/.test(s) || /^-[^\d.\s]/.test(s)) {
    return `'${s}`;
  }
  return s;
}

function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]);
  const esc = (v: unknown) => {
    const s = neutralizeFormula(String(v ?? ""));
    return s.includes(",") || s.includes('"') || s.includes("\n") ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.join(","), ...rows.map((r) => headers.map((h) => esc(r[h])).join(","))].join("\n");
}

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const { actor, user } = auth;

  const type = req.nextUrl.searchParams.get("type") || "portfolio";
  const format = req.nextUrl.searchParams.get("format") || "xlsx";
  const projectId = req.nextUrl.searchParams.get("projectId") || "";
  if (projectId && !hasProjectAccess(user, projectId)) {
    return NextResponse.json({ error: "Forbidden: project not assigned to your account" }, { status: 403 });
  }

  let rows: Record<string, unknown>[] = [];
  let filename = `dmm-${type}-export`;

  if (type === "portfolio") {
    const projects = await prisma.project.findMany({
      where: { archivedAt: null },
      include: { program: true },
      orderBy: { contractNo: "asc" },
    });
    rows = projects.map((p, idx) => ({
      SR: idx + 1,
      ContractNo: p.contractNo,
      ProjectName: p.name,
      Program: p.program.code,
      PM: p.pmName,
      Status: p.statusRag,
      ProjectValueSAR: p.projectValue,
      BudgetBAC_SAR: p.budgetBac,
      EarnedValue_SAR: p.earnedValue,
      PlannedValue_SAR: p.plannedValue,
      ActualCost_SAR: p.actualCost,
      Invoiced_SAR: p.invoicedAmount,
      RequiredPayments_SAR: p.requiredPayments,
      ProgressPct: p.overallProgressPct,
      SPI: p.spi,
      CPI: p.cpi,
      FloatJustifiedDays: p.floatJustified,
      FloatNotJustifiedDays: p.floatNotJustified,
      TotalFloatDays: p.floatTotal,
      DataDate: p.dataDate,
    }));
  } else if (type === "activities" || type === "critical" || type === "lookahead" || type === "milestones") {
    const where: Record<string, unknown> = {};
    if (projectId) where.projectId = projectId;
    if (type === "critical") where.isCritical = true;
    if (type === "milestones") where.isMilestone = true;

    const acts = await prisma.p6Activity.findMany({
      where,
      include: { project: { select: { contractNo: true, name: true } } },
      orderBy: { plannedStart: "asc" },
    });
    rows = acts.map((a) => ({
      ContractNo: a.project.contractNo,
      Project: a.project.name,
      ActivityCode: a.taskCode,
      ActivityName: a.taskName,
      WBS: a.wbsName,
      Status: a.statusCode,
      PhysicalPct: a.physCompletePct,
      PlannedStart: a.plannedStart,
      PlannedFinish: a.plannedFinish,
      ActualStart: a.actualStart,
      ActualFinish: a.actualFinish,
      RemainingDays: a.remainDurationDays,
      TotalFloatDays: a.totalFloatDays,
      Critical: a.isCritical ? "Yes" : "No",
      Milestone: a.milestoneCategory || (a.isMilestone ? "Yes" : "No"),
      TargetCostSAR: a.targetCost,
    }));
    filename = `p6-${type}-${projectId || "all"}`;
  } else if (type === "risks") {
    const risks = await prisma.riskItem.findMany({
      where: { archivedAt: null },
      include: { project: { select: { contractNo: true, name: true } } },
    });
    rows = risks.map((r) => ({
      ContractNo: r.project.contractNo,
      Project: r.project.name,
      Title: r.title,
      Category: r.category,
      Severity: r.severity,
      Status: r.status,
      AutoDelayAlert: r.isAutoAlert ? "Yes" : "No",
      Owner: r.owner,
      Impact: r.impact,
      Mitigation: r.mitigation,
    }));
  }

  await logAudit({
    ...actor,
    action: "EXPORT",
    entityType: type.toUpperCase(),
    entityId: projectId || "PORTFOLIO",
    details: `Exported ${rows.length} rows (${type}.${format}).`,
  });

  const safeFilename = filename.replace(/[^a-zA-Z0-9._-]/g, "_");

  if (format === "csv") {
    const csv = toCsv(rows);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeFilename}.csv"`,
      },
    });
  }

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ Message: "No records found" }]);
  XLSX.utils.book_append_sheet(wb, ws, type.slice(0, 30));
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;

  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${safeFilename}.xlsx"`,
    },
  });
}
