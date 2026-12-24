import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { parseFloatBuckets, requireAuth } from "@/lib/api-guard";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const includeArchived = req.nextUrl.searchParams.get("includeArchived") === "true";
  const requestedProjectId = req.nextUrl.searchParams.get("projectId");

  const [portfolios, programs, projects, risks, settings] = await Promise.all([
    prisma.portfolio.findMany({
      where: includeArchived ? {} : { archivedAt: null },
      orderBy: { createdAt: "asc" },
    }),
    prisma.program.findMany({
      where: includeArchived ? {} : { archivedAt: null },
      orderBy: { code: "asc" },
    }),
    prisma.project.findMany({
      where: includeArchived ? {} : { archivedAt: null },
      include: { program: { select: { id: true, code: true, name: true } } },
      orderBy: { contractNo: "asc" },
    }),
    prisma.riskItem.findMany({
      where: { archivedAt: null, status: { not: "CLOSED" } },
      include: { project: { select: { id: true, name: true, contractNo: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.appSetting.findUnique({ where: { id: "default" } }),
  ]);

  const activeProjects = projects.filter((p) => !p.archivedAt);
  const totalValue = activeProjects.reduce((s, p) => s + p.projectValue, 0);
  const totalBudget = activeProjects.reduce((s, p) => s + p.budgetBac, 0);
  const totalEarned = activeProjects.reduce((s, p) => s + p.earnedValue, 0);
  const totalPlanned = activeProjects.reduce((s, p) => s + p.plannedValue, 0);
  const totalActualCost = activeProjects.reduce((s, p) => s + p.actualCost, 0);
  const totalInvoiced = activeProjects.reduce((s, p) => s + p.invoicedAmount, 0);
  const totalRequiredPayments = activeProjects.reduce((s, p) => s + p.requiredPayments, 0);
  const weightedProgress = totalBudget > 0 ? (totalEarned / totalBudget) * 100 : 0;
  const avgProgress = activeProjects.length
    ? activeProjects.reduce((s, p) => s + p.overallProgressPct, 0) / activeProjects.length
    : 0;
  const portfolioSpi = totalPlanned > 0 ? totalEarned / totalPlanned : 1;
  const portfolioCpi = totalActualCost > 0 ? totalEarned / totalActualCost : 1;

  const delayAlerts = activeProjects.filter(
    (p) => p.spi < (settings?.spiAmberThreshold ?? 1) || p.floatTotal < 0 || p.statusRag !== "GREEN"
  );

  const targetProject =
    (requestedProjectId
      ? activeProjects.find((p) => p.id === requestedProjectId || p.contractNo === requestedProjectId)
      : null) ??
    activeProjects.find((p) => p.contractNo === "4400022064") ??
    activeProjects[0] ??
    null;

  let primaryProject = null;
  if (targetProject) {
    const rawPrimary = await prisma.project.findUnique({
      where: { id: targetProject.id },
      include: {
        program: { select: { id: true, code: true, name: true } },
        baselines: { orderBy: { isPrimary: "desc" } },
        wbsNodes: { orderBy: { budget: "desc" } },
        sCurvePoints: { orderBy: { sortOrder: "asc" } },
        commentaries: { orderBy: { createdAt: "desc" } },
        syncRuns: { orderBy: { createdAt: "desc" }, take: 5 },
        risks: { where: { archivedAt: null }, orderBy: { createdAt: "desc" } },
        engineeringDocs: { where: { archivedAt: null }, orderBy: { createdAt: "desc" }, take: 5 },
        procurementItems: { where: { archivedAt: null }, orderBy: { createdAt: "desc" }, take: 5 },
        commissioningTests: { where: { archivedAt: null }, orderBy: { createdAt: "desc" }, take: 5 },
      },
    });
    if (rawPrimary) {
      primaryProject = {
        ...rawPrimary,
        floatBuckets: parseFloatBuckets(rawPrimary.floatBucketsJson),
      };
    }
  }

  return NextResponse.json({
    portfolios,
    programs,
    projects: projects.map((p) => ({
      ...p,
      floatBuckets: parseFloatBuckets(p.floatBucketsJson),
    })),
    primaryProject,
    delayAlerts,
    openRisksCount: risks.length,
    settings,
    kpis: {
      projectCount: activeProjects.length,
      totalValue,
      totalBudget,
      totalEarned,
      totalPlanned,
      totalActualCost,
      totalInvoiced,
      invoicedPct: totalBudget > 0 ? (totalInvoiced / totalBudget) * 100 : 0,
      totalRequiredPayments,
      weightedProgress,
      avgProgress,
      portfolioSpi,
      portfolioCpi,
    },
  });
}
