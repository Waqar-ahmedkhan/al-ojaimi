import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/api-guard";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;
  const q = (req.nextUrl.searchParams.get("q") || "").trim().slice(0, 80);
  const projectId = (req.nextUrl.searchParams.get("projectId") || "").trim();

  if (!q) {
    return NextResponse.json({
      projects: [],
      activities: [],
      milestones: [],
      procurement: [],
      risks: [],
    });
  }

  const projectScope = projectId ? { projectId } : {};

  const [projects, activities, milestones, procurement, risks] = await Promise.all([
    prisma.project.findMany({
      where: {
        archivedAt: null,
        OR: [
          { contractNo: { contains: q } },
          { name: { contains: q } },
          { pmName: { contains: q } },
        ],
      },
      select: {
        id: true,
        contractNo: true,
        name: true,
        pmName: true,
        statusRag: true,
        overallProgressPct: true,
      },
      take: 6,
    }),
    prisma.p6Activity.findMany({
      where: {
        ...projectScope,
        OR: [
          { taskCode: { contains: q } },
          { taskName: { contains: q } },
          { wbsName: { contains: q } },
        ],
      },
      select: {
        id: true,
        projectId: true,
        taskCode: true,
        taskName: true,
        wbsName: true,
        totalFloatDays: true,
        physCompletePct: true,
        isCritical: true,
      },
      orderBy: [{ totalFloatDays: "asc" }],
      take: 8,
    }),
    prisma.p6Activity.findMany({
      where: {
        ...projectScope,
        isMilestone: true,
        OR: [
          { taskCode: { contains: q } },
          { taskName: { contains: q } },
          { milestoneCategory: { contains: q } },
        ],
      },
      select: {
        id: true,
        projectId: true,
        taskCode: true,
        taskName: true,
        milestoneCategory: true,
        plannedFinish: true,
        statusCode: true,
      },
      take: 6,
    }),
    prisma.procurementItem.findMany({
      where: {
        ...projectScope,
        archivedAt: null,
        OR: [
          { itemCode: { contains: q } },
          { name: { contains: q } },
          { vendor: { contains: q } },
        ],
      },
      select: {
        id: true,
        projectId: true,
        itemCode: true,
        name: true,
        vendor: true,
        status: true,
      },
      take: 6,
    }),
    prisma.riskItem.findMany({
      where: {
        ...projectScope,
        archivedAt: null,
        OR: [
          { title: { contains: q } },
          { mitigation: { contains: q } },
          { category: { contains: q } },
        ],
      },
      select: {
        id: true,
        projectId: true,
        title: true,
        severity: true,
        status: true,
      },
      take: 5,
    }),
  ]);

  return NextResponse.json({
    projects,
    activities,
    milestones,
    procurement,
    risks,
  });
}
