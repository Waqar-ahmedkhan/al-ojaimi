import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { requireAuth } from "@/lib/api-guard";
import { computeRagStatus } from "@/lib/evm";
import type { ParsedUploadResult } from "@/lib/p6-parser";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAuth(req, ["ADMIN", "PROJECT_DIRECTOR"]);
    if ("error" in auth) return auth.error;
    const { actor } = auth;
    const body = await req.json();
    const parsed = body.parsed as ParsedUploadResult;
    const targetProgramId = body.programId as string | undefined;
    const targetProjectId = body.targetProjectId as string | undefined;
    const attachAsBaselineOnly = Boolean(body.attachAsBaselineOnly);

    if (!parsed) {
      return NextResponse.json(
        {
          title: "Nothing ready to import",
          error: "The uploaded file preview is no longer available.",
          hint: "Please upload the file again and click Import once the preview appears.",
        },
        { status: 400 }
      );
    }

    if (parsed.kind === "EXCEL_PORTFOLIO") {
      const prg = await prisma.program.findFirst({ where: { archivedAt: null } });
      if (!prg) {
        return NextResponse.json(
          {
            title: "No active program configured",
            error: "We could not find an active program to place new contracts under.",
            hint: "Ask an Admin to check Settings & Users or create an active program first.",
          },
          { status: 400 }
        );
      }
      let updatedCount = 0;
      for (const row of parsed.rows) {
        const existing = await prisma.project.findFirst({ where: { contractNo: row.contractNo } });
        const ev = Number(((row.budgetBac * row.overallProgressPct) / 100).toFixed(2));
        if (existing) {
          const cpi = row.actualCost > 0 ? Number((existing.earnedValue / row.actualCost).toFixed(3)) : 1;
          await prisma.project.update({
            where: { id: existing.id },
            data: {
              projectValue: row.projectValue,
              budgetBac: row.budgetBac,
              requiredPayments: row.requiredPayments,
              invoicedAmount: row.invoicedAmount,
              invoicedPct: row.invoicedPct,
              lastInvoiceDate: row.lastInvoiceDate,
              actualCost: row.actualCost,
              floatJustified: row.floatJustified,
              floatNotJustified: row.floatNotJustified,
              floatTotal: row.floatTotal,
              cpi,
              archivedAt: null,
            },
          });
        } else {
          await prisma.project.create({
            data: {
              id: row.contractNo,
              programId: targetProgramId || prg.id,
              contractNo: row.contractNo,
              name: row.name,
              projectValue: row.projectValue,
              budgetBac: row.budgetBac,
              earnedValue: ev,
              plannedValue: ev,
              actualCost: row.actualCost,
              requiredPayments: row.requiredPayments,
              invoicedAmount: row.invoicedAmount,
              invoicedPct: row.invoicedPct,
              lastInvoiceDate: row.lastInvoiceDate,
              overallProgressPct: row.overallProgressPct,
              floatJustified: row.floatJustified,
              floatNotJustified: row.floatNotJustified,
              floatTotal: row.floatTotal,
              statusRag: computeRagStatus(1, row.floatTotal),
            },
          });
        }
        updatedCount += 1;
      }

      await prisma.syncRun.create({
        data: {
          fileName: parsed.fileName,
          sourceType: "XLSX",
          fileSha256: parsed.fileSha256,
          status: "SUCCESS",
          recordsParsed: updatedCount,
          warningsJson: JSON.stringify(parsed.warnings),
          summary: `Updated ${updatedCount} projects from Excel portfolio workbook.`,
        },
      });
      await logAudit({
        ...actor,
        action: "IMPORT",
        entityType: "Portfolio",
        entityId: "PORT-DMM-01",
        details: `Committed Excel upload '${parsed.fileName}' (${updatedCount} projects).`,
      });

      return NextResponse.json({ ok: true, updatedCount });
    }

    // P6_PROJECT commit
    const existing = targetProjectId
      ? await prisma.project.findFirst({ where: { id: targetProjectId } })
      : await prisma.project.findFirst({ where: { contractNo: parsed.contractNo } });

    if (attachAsBaselineOnly && existing) {
      await prisma.baseline.create({
        data: {
          projectId: existing.id,
          label: `Attached Baseline (${parsed.p6ProjId})`,
          p6BaseProjId: parsed.p6ProjId,
          dataDate: parsed.dataDate,
          planStart: parsed.planStart,
          finishDate: parsed.forecastFinish,
          totalBudget: existing.budgetBac || parsed.scheduleCValue,
          isPrimary: false,
        },
      });
      await prisma.sCurvePoint.createMany({
        data: parsed.sCurvePoints
          .filter((s) => s.baselineLabel === parsed.baselines[0]?.label)
          .map((s) => ({
            projectId: existing.id,
            baselineLabel: `Attached Baseline (${parsed.p6ProjId})`,
            period: s.period,
            periodType: s.periodType,
            pv: s.pv,
            ev: s.ev,
            ac: s.ac,
            plannedPeriod: s.plannedPeriod,
            actualPeriod: s.actualPeriod,
            sortOrder: s.sortOrder,
          })),
      });
      await logAudit({
        ...actor,
        action: "IMPORT",
        entityType: "Baseline",
        entityId: existing.id,
        details: `Attached baseline '${parsed.fileName}' to '${existing.name}'.`,
      });
      return NextResponse.json({ ok: true, projectId: existing.id, mode: "BASELINE_ATTACHED" });
    }

    let projectId = existing?.id;
    const bac = existing && existing.budgetBac > 0 ? existing.budgetBac : parsed.scheduleCValue;
    const scale = parsed.scheduleCValue > 0 ? bac / parsed.scheduleCValue : 1;
    const ev = Number((parsed.earnedValue * scale).toFixed(2));
    const pv = Number((parsed.plannedValue * scale).toFixed(2));
    const ac = existing && existing.actualCost > 0 ? existing.actualCost : parsed.actualCostFromP6;
    const spi = pv > 0 ? Number((ev / pv).toFixed(3)) : 1;
    const cpi = ac > 0 ? Number((ev / ac).toFixed(3)) : 1;
    const floatTotal = existing && existing.floatTotal !== 0 ? existing.floatTotal : parsed.floatTotalDays;
    const rag = computeRagStatus(spi, floatTotal);

    if (existing) {
      await prisma.project.update({
        where: { id: existing.id },
        data: {
          p6ProjId: parsed.p6ProjId,
          hasP6Schedule: true,
          p6SourceFormat: parsed.sourceType,
          dataDate: parsed.dataDate,
          planStart: parsed.planStart,
          baselineFinish: parsed.baselineFinish,
          forecastFinish: parsed.forecastFinish,
          earnedValue: ev,
          plannedValue: pv,
          p6ActualCost: parsed.actualCostFromP6,
          floatBucketsJson: JSON.stringify(parsed.floatBuckets || []),
          overallProgressPct: parsed.overallProgressPct,
          plannedProgressPct: parsed.plannedProgressPct,
          spi,
          cpi,
          remainDurationDays: parsed.remainDurationDays,
          engPct: parsed.engPct,
          procPct: parsed.procPct,
          constPct: parsed.constPct,
          commPct: parsed.commPct,
          totalActivities: parsed.totalActivities,
          completeActivities: parsed.completeActivities,
          activeActivities: parsed.activeActivities,
          notStartedActivities: parsed.notStartedActivities,
          criticalActivities: parsed.criticalActivities,
          milestoneCount: parsed.milestoneCount,
          tccDate: parsed.tccDate,
          pacDate: parsed.pacDate,
          facDate: parsed.facDate,
          statusRag: rag,
          archivedAt: null,
        },
      });
      // Replace P6 detail tables for clean snapshot update
      await prisma.baseline.deleteMany({ where: { projectId: existing.id } });
      await prisma.wbsNode.deleteMany({ where: { projectId: existing.id } });
      await prisma.p6Activity.deleteMany({ where: { projectId: existing.id } });
      await prisma.sCurvePoint.deleteMany({ where: { projectId: existing.id } });
      projectId = existing.id;
    } else {
      let prgId = targetProgramId;
      if (!prgId) {
        const prg = await prisma.program.findFirst({ where: { archivedAt: null } });
        prgId = prg?.id;
      }
      const created = await prisma.project.create({
        data: {
          id: parsed.contractNo,
          programId: prgId!,
          contractNo: parsed.contractNo,
          p6ProjId: parsed.p6ProjId,
          name: parsed.name,
          hasP6Schedule: true,
          p6SourceFormat: parsed.sourceType,
          dataDate: parsed.dataDate,
          planStart: parsed.planStart,
          baselineFinish: parsed.baselineFinish,
          forecastFinish: parsed.forecastFinish,
          projectValue: parsed.scheduleCValue,
          budgetBac: bac,
          earnedValue: ev,
          plannedValue: pv,
          actualCost: ac,
          p6ActualCost: parsed.actualCostFromP6,
          floatBucketsJson: JSON.stringify(parsed.floatBuckets || []),
          overallProgressPct: parsed.overallProgressPct,
          plannedProgressPct: parsed.plannedProgressPct,
          spi,
          cpi,
          floatTotal,
          remainDurationDays: parsed.remainDurationDays,
          engPct: parsed.engPct,
          procPct: parsed.procPct,
          constPct: parsed.constPct,
          commPct: parsed.commPct,
          totalActivities: parsed.totalActivities,
          completeActivities: parsed.completeActivities,
          activeActivities: parsed.activeActivities,
          notStartedActivities: parsed.notStartedActivities,
          criticalActivities: parsed.criticalActivities,
          milestoneCount: parsed.milestoneCount,
          tccDate: parsed.tccDate,
          pacDate: parsed.pacDate,
          facDate: parsed.facDate,
          statusRag: rag,
        },
      });
      projectId = created.id;
    }

    if (parsed.baselines.length) {
      await prisma.baseline.createMany({
        data: parsed.baselines.map((b) => ({
          projectId: projectId!,
          label: b.label,
          p6BaseProjId: b.p6BaseProjId,
          dataDate: b.dataDate,
          planStart: b.planStart,
          finishDate: b.finishDate,
          totalBudget: Number((b.totalBudget * scale).toFixed(2)),
          isPrimary: b.isPrimary,
        })),
      });
    }

    if (parsed.wbsNodes.length) {
      await prisma.wbsNode.createMany({
        data: parsed.wbsNodes.map((w) => ({
          projectId: projectId!,
          p6WbsId: w.p6WbsId,
          parentWbsId: w.parentWbsId,
          code: w.code,
          name: w.name,
          depth: w.depth,
          plannedPct: w.plannedPct,
          actualPct: w.actualPct,
          budget: Number((w.budget * scale).toFixed(2)),
          earned: Number((w.earned * scale).toFixed(2)),
          activityCount: w.activityCount,
          criticalCount: w.criticalCount,
        })),
      });
    }

    if (parsed.activities.length) {
      await prisma.p6Activity.createMany({
        data: parsed.activities.map((a) => ({
          projectId: projectId!,
          p6TaskId: a.p6TaskId,
          taskCode: a.taskCode,
          taskName: a.taskName,
          wbsName: a.wbsName,
          taskType: a.taskType,
          statusCode: a.statusCode,
          physCompletePct: a.physCompletePct,
          plannedStart: a.plannedStart,
          plannedFinish: a.plannedFinish,
          actualStart: a.actualStart,
          actualFinish: a.actualFinish,
          remainDurationDays: a.remainDurationDays,
          totalFloatDays: a.totalFloatDays,
          targetCost: Number((a.targetCost * scale).toFixed(2)),
          remainCost: Number((a.remainCost * scale).toFixed(2)),
          isCritical: a.isCritical,
          isMilestone: a.isMilestone,
          milestoneCategory: a.milestoneCategory,
        })),
      });
    }

    if (parsed.sCurvePoints.length) {
      await prisma.sCurvePoint.createMany({
        data: parsed.sCurvePoints.map((s) => ({
          projectId: projectId!,
          baselineLabel: s.baselineLabel,
          period: s.period,
          periodType: s.periodType,
          pv: Number((s.pv * scale).toFixed(2)),
          ev: s.ev !== null ? Number((s.ev * scale).toFixed(2)) : null,
          ac: s.ac,
          plannedPeriod: Number((s.plannedPeriod * scale).toFixed(2)),
          actualPeriod: Number((s.actualPeriod * scale).toFixed(2)),
          sortOrder: s.sortOrder,
        })),
      });
    }

    await prisma.syncRun.create({
      data: {
        projectId,
        fileName: parsed.fileName,
        sourceType: parsed.sourceType,
        fileSha256: parsed.fileSha256,
        status: parsed.warnings.length ? "WARNING" : "SUCCESS",
        recordsParsed: parsed.totalActivities,
        warningsJson: JSON.stringify(parsed.warnings),
        summary: `Imported ${parsed.totalActivities} activities & ${parsed.wbsNodes.length} WBS nodes for CN ${parsed.contractNo}.`,
      },
    });

    await logAudit({
      ...actor,
      action: "IMPORT",
      entityType: "Project",
      entityId: projectId!,
      details: `Imported P6 ${parsed.sourceType} file '${parsed.fileName}' (${parsed.totalActivities} activities).`,
    });

    return NextResponse.json({ ok: true, projectId });
  } catch (err) {
    const prismaCode = (err as { code?: string } | null)?.code;
    if (prismaCode === "P2002") {
      return NextResponse.json(
        {
          title: "Contract already exists",
          error: "A project with this Contract Number is already stored in the database.",
          hint: "Select that existing project in 'Target Project' above instead of creating a new one, then click Import again.",
        },
        { status: 409 }
      );
    }
    if (prismaCode === "P1001" || prismaCode === "P2024") {
      return NextResponse.json(
        {
          title: "Database temporarily unavailable",
          error: "Could not reach the project database right now.",
          hint: "Wait a few seconds and click Import again. If it keeps failing, contact your system administrator.",
        },
        { status: 503 }
      );
    }
    return NextResponse.json(
      {
        title: "Could not save your import",
        error: "Your file was readable, but something went wrong while saving the update to the dashboard.",
        hint: "Nothing was lost. Refresh the page and try importing the file once more.",
      },
      { status: 500 }
    );
  }
}
