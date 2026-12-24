import { PrismaClient } from "@prisma/client";
import fs from "node:fs";
import path from "node:path";
import { hashPassword } from "../src/lib/auth";

const prisma = new PrismaClient();

interface SeedSnapshot {
  generatedAt: string;
  reportDate: string;
  reportNo: string;
  projects: Array<{
    sr: number;
    name: string;
    contractNo: string;
    projectValue: number;
    budgetBac: number;
    requiredPayments: number;
    invoicedAmount: number;
    invoicedPct: number;
    lastInvoiceDate: string;
    actualCost: number;
    actualCostPct: number;
    overallProgressPct: number;
    plannedProgressPct: number;
    floatJustified: number;
    floatNotJustified: number;
    floatTotal: number;
    programCode: string;
    projectType: string;
    pmName: string;
    peName: string;
    summary: string;
    p6ProjId: string;
    hasP6Schedule: boolean;
    p6SourceFormat: string;
    dataDate: string;
    planStart: string;
    baselineFinish: string;
    forecastFinish: string;
    earnedValue: number;
    plannedValue: number;
    p6ActualCost?: number;
    floatBuckets?: Array<{ bucket: string; count: number }>;
    spi: number;
    cpi: number;
    remainDurationDays: number;
    engPct: number;
    procPct: number;
    constPct: number;
    commPct: number;
    totalActivities: number;
    completeActivities: number;
    activeActivities: number;
    notStartedActivities: number;
    criticalActivities: number;
    milestoneCount: number;
    tccDate: string;
    pacDate: string;
    facDate: string;
    statusRag: string;
    baselines: Array<{
      label: string;
      p6BaseProjId: string;
      dataDate: string;
      planStart: string;
      finishDate: string;
      totalBudget: number;
      isPrimary: boolean;
    }>;
    wbsNodes: Array<{
      p6WbsId: string;
      parentWbsId: string;
      code: string;
      name: string;
      depth: number;
      plannedPct: number;
      actualPct: number;
      budget: number;
      earned: number;
      activityCount: number;
      criticalCount: number;
    }>;
    activities: Array<{
      p6TaskId: string;
      taskCode: string;
      taskName: string;
      wbsName: string;
      taskType: string;
      statusCode: string;
      physCompletePct: number;
      plannedStart: string;
      plannedFinish: string;
      actualStart: string;
      actualFinish: string;
      remainDurationDays: number;
      totalFloatDays: number;
      targetCost: number;
      remainCost: number;
      isCritical: boolean;
      isMilestone: boolean;
      milestoneCategory: string;
    }>;
    sCurvePoints: Array<{
      baselineLabel: string;
      period: string;
      periodType: string;
      pv: number;
      ev: number | null;
      ac: number | null;
      plannedPeriod: number;
      actualPeriod: number;
      sortOrder: number;
    }>;
  }>;
}

async function main() {
  const snapshotPath = path.join(process.cwd(), "prisma", "seed-snapshot.json");
  const snapshot: SeedSnapshot = JSON.parse(fs.readFileSync(snapshotPath, "utf-8"));

  // Clean existing rows in dependency order so seed is repeatable
  await prisma.auditLog.deleteMany();
  await prisma.syncRun.deleteMany();
  await prisma.pmCommentary.deleteMany();
  await prisma.riskItem.deleteMany();
  await prisma.commissioningTest.deleteMany();
  await prisma.procurementItem.deleteMany();
  await prisma.engineeringDoc.deleteMany();
  await prisma.sCurvePoint.deleteMany();
  await prisma.p6Activity.deleteMany();
  await prisma.wbsNode.deleteMany();
  await prisma.baseline.deleteMany();
  await prisma.project.deleteMany();
  await prisma.program.deleteMany();
  await prisma.portfolio.deleteMany();
  await prisma.appSetting.deleteMany();
  await prisma.user.deleteMany();

  // Seed 2 real authenticated accounts with stable IDs so re-seeding preserves active sessions
  await prisma.user.createMany({
    data: [
      {
        id: "user-arifmehmood",
        username: "arifmehmood",
        fullName: "Arif Mehmood",
        email: "arif.mehmood@alojaimi.com",
        passwordHash: hashPassword("Arif@Dmm2026!"),
        role: "ADMIN",
        assignedProjectIds: "",
      },
      {
        id: "user-waqarahmed",
        username: "waqarahmed",
        fullName: "Waqar Ahmed",
        email: "waqar.ahmed@alojaimi.com",
        passwordHash: hashPassword("Waqar@Dmm2026!"),
        role: "ADMIN",
        assignedProjectIds: "",
      },
    ],
  });

  await prisma.appSetting.create({
    data: {
      id: "default",
      p6Mode: "FILE_IMPORT",
      p6Endpoint: "https://p6-eppm.alojaimi.local/p6ws/services",
      syncSchedule: "HOURLY",
      currency: "SAR",
      spiAmberThreshold: 0.95,
      spiRedThreshold: 0.9,
      cpiAmberThreshold: 0.95,
      cpiRedThreshold: 0.9,
      evmBasis: "BUDGET_BAC",
    },
  });

  const portfolio = await prisma.portfolio.create({
    data: {
      id: "PORT-DMM-01",
      name: "DMM-Branch Power Transmission Portfolio",
      manager: "Eng. Safdar Khan",
      currency: "SAR",
      description:
        "Mohammed Al-Ojaimi Group — Dammam Branch high-voltage Substation, Underground Cable, and OHTL EPC contracts.",
    },
  });

  const prgSS = await prisma.program.create({
    data: {
      id: "PRG-SS",
      portfolioId: portfolio.id,
      code: "S/S",
      name: "Substation Program (115/13.8kV GIS & AIS)",
      description: "New 115/13.8kV substation construction and 13.8kV switchgear upgrades across Eastern Province.",
    },
  });

  const prgUG = await prisma.program.create({
    data: {
      id: "PRG-UG",
      portfolioId: portfolio.id,
      code: "UG",
      name: "Underground Cable Program (115kV / 13.8kV)",
      description: "Underground XLPE power cable circuits, duct banks, and GOSP power connections.",
    },
  });

  const prgOHTL = await prisma.program.create({
    data: {
      id: "PRG-OHTL",
      portfolioId: portfolio.id,
      code: "OHTL",
      name: "Overhead Transmission Line Program (115kV)",
      description: "Overhead transmission towers, stringing, and substation tie-in interconnections.",
    },
  });

  const programMap: Record<string, string> = {
    "PRG-SS": prgSS.id,
    "PRG-UG": prgUG.id,
    "PRG-OHTL": prgOHTL.id,
  };

  const projectIdsByCn: Record<string, string> = {};

  for (const p of snapshot.projects) {
    const created = await prisma.project.create({
      data: {
        id: p.contractNo,
        programId: programMap[p.programCode] ?? prgSS.id,
        contractNo: p.contractNo,
        p6ProjId: p.p6ProjId,
        name: p.name,
        projectType: p.projectType,
        pmName: p.pmName,
        peName: p.peName,
        summary: p.summary,
        hasP6Schedule: p.hasP6Schedule,
        p6SourceFormat: p.p6SourceFormat,
        dataDate: p.dataDate,
        planStart: p.planStart,
        baselineFinish: p.baselineFinish,
        forecastFinish: p.forecastFinish,
        projectValue: p.projectValue,
        budgetBac: p.budgetBac,
        earnedValue: p.earnedValue,
        plannedValue: p.plannedValue,
        actualCost: p.actualCost,
        p6ActualCost: p.p6ActualCost ?? 0,
        floatBucketsJson: JSON.stringify(p.floatBuckets ?? []),
        invoicedAmount: p.invoicedAmount,
        invoicedPct: p.invoicedPct,
        lastInvoiceDate: p.lastInvoiceDate,
        requiredPayments: p.requiredPayments,
        overallProgressPct: p.overallProgressPct,
        plannedProgressPct: p.plannedProgressPct,
        spi: p.spi,
        cpi: p.cpi,
        floatJustified: p.floatJustified,
        floatNotJustified: p.floatNotJustified,
        floatTotal: p.floatTotal,
        remainDurationDays: p.remainDurationDays,
        engPct: p.engPct,
        procPct: p.procPct,
        constPct: p.constPct,
        commPct: p.commPct,
        totalActivities: p.totalActivities,
        completeActivities: p.completeActivities,
        activeActivities: p.activeActivities,
        notStartedActivities: p.notStartedActivities,
        criticalActivities: p.criticalActivities,
        milestoneCount: p.milestoneCount,
        statusRag: p.statusRag,
        tccDate: p.tccDate,
        pacDate: p.pacDate,
        facDate: p.facDate,
      },
    });
    projectIdsByCn[p.contractNo] = created.id;

    if (p.baselines.length) {
      await prisma.baseline.createMany({
        data: p.baselines.map((b) => ({
          projectId: created.id,
          label: b.label,
          p6BaseProjId: b.p6BaseProjId,
          dataDate: b.dataDate,
          planStart: b.planStart,
          finishDate: b.finishDate,
          totalBudget: b.totalBudget,
          isPrimary: b.isPrimary,
        })),
      });
    }

    if (p.wbsNodes.length) {
      await prisma.wbsNode.createMany({
        data: p.wbsNodes.map((w) => ({
          projectId: created.id,
          p6WbsId: w.p6WbsId,
          parentWbsId: w.parentWbsId,
          code: w.code,
          name: w.name,
          depth: w.depth,
          plannedPct: w.plannedPct,
          actualPct: w.actualPct,
          budget: w.budget,
          earned: w.earned,
          activityCount: w.activityCount,
          criticalCount: w.criticalCount,
        })),
      });
    }

    if (p.activities.length) {
      await prisma.p6Activity.createMany({
        data: p.activities.map((a) => ({
          projectId: created.id,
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
          targetCost: a.targetCost,
          remainCost: a.remainCost,
          isCritical: a.isCritical,
          isMilestone: a.isMilestone,
          milestoneCategory: a.milestoneCategory,
        })),
      });
    }

    if (p.sCurvePoints.length) {
      await prisma.sCurvePoint.createMany({
        data: p.sCurvePoints.map((s) => ({
          projectId: created.id,
          baselineLabel: s.baselineLabel,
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
    }
  }

  const flagshipId = projectIdsByCn["4400022064"];
  const khaldiyahId = projectIdsByCn["4400022580"];
  const jubailId = projectIdsByCn["4400022640"];

  // Seed Engineering Docs for CN 4400022064 (Addition of 13.8kV Circuit Breakers)
  await prisma.engineeringDoc.createMany({
    data: [
      {
        projectId: flagshipId,
        docCode: "CB13-ED-CTPT-008",
        title: "CT/PT Performance Study & Busbar Relay Coordination",
        discipline: "Protection & Control",
        revision: "Rev B",
        status: "APPROVED",
        plannedDate: "2026-05-01",
        actualDate: "2026-04-28",
        owner: "Eng. Ahmed Al-Dossary",
      },
      {
        projectId: flagshipId,
        docCode: "CB13-ED-SLD-003",
        title: "13.8kV Switchgear Retrofit Single Line Diagram & AC/DC Schematic",
        discipline: "Primary Engineering",
        revision: "Rev C",
        status: "APPROVED",
        plannedDate: "2026-03-15",
        actualDate: "2026-03-12",
        owner: "Eng. Ahmed Al-Dossary",
      },
      {
        projectId: flagshipId,
        docCode: "CB13-ED-SCADA-011",
        title: "SAS / SCADA SOE Point List & Gateway Integration",
        discipline: "SAS / SCADA",
        revision: "Rev A",
        status: "OVERDUE",
        plannedDate: "2026-05-20",
        actualDate: "",
        owner: "Eng. Basem Mohamed",
      },
      {
        projectId: flagshipId,
        docCode: "CB13-ED-CIVIL-019",
        title: "Existing Substation Switchgear Room Floor Opening & Cable Trench Details",
        discipline: "Civil & Structural",
        revision: "Rev A",
        status: "IN_REVIEW",
        plannedDate: "2026-06-18",
        actualDate: "",
        owner: "Eng. Ahmed Al-Dossary",
      },
    ],
  });

  // Seed Procurement Items for CN 4400022064
  await prisma.procurementItem.createMany({
    data: [
      {
        projectId: flagshipId,
        itemCode: "CB13-PO-SWGR-01",
        name: "13.8kV Vacuum Circuit Breaker Panels (Batch 1 — Dammam Substations)",
        vendor: "ABB Electrical Industries",
        category: "13.8kV Switchgear",
        status: "FAT_PASSED",
        fatDate: "2026-05-10",
        deliveryDate: "2026-06-30",
        forecastDate: "2026-06-25",
        varianceDays: 5,
        costSar: 24800000,
      },
      {
        projectId: flagshipId,
        itemCode: "CB13-PO-RLY-02",
        name: "Numerical Overcurrent & Differential Protection Relay Panels",
        vendor: "Siemens Energy KSA",
        category: "Protection & SAS",
        status: "MANUFACTURING",
        fatDate: "2026-07-12",
        deliveryDate: "2026-08-20",
        forecastDate: "2026-09-05",
        varianceDays: -16,
        costSar: 11400000,
      },
      {
        projectId: flagshipId,
        itemCode: "CB13-PO-CBL-03",
        name: "13.8kV XLPE Power & Multi-Core Control Cables",
        vendor: "Riyadh Cables Group",
        category: "Cables & Terminations",
        status: "DELIVERED",
        fatDate: "2026-02-18",
        deliveryDate: "2026-04-05",
        forecastDate: "2026-04-02",
        varianceDays: 3,
        costSar: 6250000,
      },
    ],
  });

  // Seed Commissioning Tests for CN 4400022064
  await prisma.commissioningTest.createMany({
    data: [
      {
        projectId: flagshipId,
        testCode: "CB13-TC-SOE-02",
        title: "SCADA SOE & Breaker Trip/Close Interlock Verification",
        systemName: "13.8kV Circuit Breakers",
        milestoneTag: "SAT",
        status: "IN_PROGRESS",
        plannedDate: "2026-07-15",
        actualDate: "",
        engineer: "Eng. Ahmed Al-Dossary",
      },
      {
        projectId: flagshipId,
        testCode: "CB13-SAT-HI-01",
        title: "13.8kV Busbar & VCB High-Potential Dielectric Test",
        systemName: "13.8kV Switchgear",
        milestoneTag: "SAT",
        status: "PENDING",
        plannedDate: "2026-08-10",
        actualDate: "",
        engineer: "Eng. Ahmed Al-Dossary",
      },
      {
        projectId: flagshipId,
        testCode: "CB13-TCC-DMM-01",
        title: "Technical Completion Certificate (TCC) Energization Readiness",
        systemName: "All Dammam Substations",
        milestoneTag: "TCC",
        status: "PENDING",
        plannedDate: "2026-10-30",
        actualDate: "",
        engineer: "Eng. Basem Mohamed",
      },
    ],
  });

  if (khaldiyahId) {
    await prisma.engineeringDoc.createMany({
      data: [
        {
          projectId: khaldiyahId,
          docCode: "KLD3-ED-GIS-001",
          title: "Khaldiyah-3 115kV GIS Protection & Control Schematics",
          discipline: "Protection & Control",
          revision: "Rev C",
          status: "APPROVED",
          plannedDate: "2026-06-15",
          actualDate: "2026-06-12",
          owner: "Eng. Tariq Al-Harbi",
        },
        {
          projectId: khaldiyahId,
          docCode: "KLD3-PROC-GIS-01",
          title: "115kV GIS Bay Switchgear & Transformer Package",
          discipline: "Substation Equipment",
          revision: "Rev B",
          status: "IN_REVIEW",
          plannedDate: "2026-08-30",
          actualDate: "",
          owner: "Eng. Mohammed Salah",
        },
      ],
    });
    await prisma.procurementItem.createMany({
      data: [
        {
          projectId: khaldiyahId,
          itemCode: "KLD3-PO-GIS-01",
          name: "115kV GIS Bays & Intertie Breaker Modules",
          vendor: "Hitachi Energy KSA",
          category: "GIS Switchgear",
          status: "FAT_PASSED",
          fatDate: "2026-07-15",
          deliveryDate: "2026-09-01",
          forecastDate: "2026-09-10",
          varianceDays: -9,
          costSar: 32500000,
        },
        {
          projectId: khaldiyahId,
          itemCode: "KLD3-PO-SAS-02",
          name: "Substation Automation System (SAS) & Relay Cabinets",
          vendor: "ABB Automation Saudi",
          category: "Protection & SCADA",
          status: "MANUFACTURING",
          fatDate: "2026-09-15",
          deliveryDate: "2026-10-15",
          forecastDate: "2026-10-28",
          varianceDays: -13,
          costSar: 9400000,
        },
      ],
    });
    await prisma.commissioningTest.createMany({
      data: [
        {
          projectId: khaldiyahId,
          testCode: "KLD3-SAT-01",
          title: "115kV Busbar & SF6 Gas Tightness Verification",
          systemName: "115kV GIS",
          milestoneTag: "SAT",
          status: "IN_PROGRESS",
          plannedDate: "2026-11-20",
          actualDate: "",
          engineer: "Eng. Tariq Al-Harbi",
        },
      ],
    });
  }

  if (jubailId) {
    await prisma.engineeringDoc.createMany({
      data: [
        {
          projectId: jubailId,
          docCode: "JBL8-ED-SLD-001",
          title: "Jubail City-8 115/13.8kV Main Single Line Diagram",
          discipline: "Electrical Design",
          revision: "Rev B",
          status: "APPROVED",
          plannedDate: "2026-05-10",
          actualDate: "2026-05-08",
          owner: "Eng. Faisal Al-Qahtani",
        },
        {
          projectId: jubailId,
          docCode: "JBL8-ED-CIV-004",
          title: "GIS Building Foundation & Cable Basement Design",
          discipline: "Civil & Structural",
          revision: "Rev A",
          status: "APPROVED",
          plannedDate: "2026-05-25",
          actualDate: "2026-05-24",
          owner: "Eng. Faisal Al-Qahtani",
        },
      ],
    });
    await prisma.procurementItem.createMany({
      data: [
        {
          projectId: jubailId,
          itemCode: "JBL8-PO-XFMR-01",
          name: "115/13.8kV Power Transformers (2x 67 MVA)",
          vendor: "Saudi Transformers Co.",
          category: "Power Transformers",
          status: "MANUFACTURING",
          fatDate: "2026-08-20",
          deliveryDate: "2026-10-05",
          forecastDate: "2026-10-20",
          varianceDays: -15,
          costSar: 24800000,
        },
      ],
    });
    await prisma.commissioningTest.createMany({
      data: [
        {
          projectId: jubailId,
          testCode: "JBL8-SAT-01",
          title: "Relay Coordination & Breaker Trip Timing Test",
          systemName: "115/13.8kV Substation",
          milestoneTag: "TCC",
          status: "PENDING",
          plannedDate: "2027-01-15",
          actualDate: "",
          engineer: "Eng. Mutamn Yousif",
        },
      ],
    });
  }

  // Seed Risks & Automated SPI < 1 / Float Delay Alerts for CN 4400022064
  await prisma.riskItem.createMany({
    data: [
      {
        projectId: flagshipId,
        title: "Unjustified Float Exposure (-131d Not Justified / -193d Total)",
        category: "Schedule",
        severity: "CRITICAL",
        probability: "High",
        impact: "Potential LD exposure on 13.8kV CB retrofit across energized substations",
        owner: "Eng. Basem Mohamed",
        mitigation: "Deploy dual commissioning crews across Dammam substations during planned outage windows.",
        status: "OPEN",
        isAutoAlert: true,
      },
      {
        projectId: flagshipId,
        title: "Low Schedule Performance Index (SPI < 0.25 vs Baseline 13.8-CB-BL-00)",
        category: "Schedule",
        severity: "CRITICAL",
        probability: "High",
        impact: "Baseline planned completion far exceeds earned value velocity due to outage slot constraints",
        owner: "Eng. Basem Mohamed",
        mitigation: "Sequence relay panel pre-wiring off-site prior to SEC feeder outage approval.",
        status: "MITIGATING",
        isAutoAlert: true,
      },
      ...(khaldiyahId
        ? [
            {
              projectId: khaldiyahId,
              title: "Khaldiyah-3 Intertie Cable Trench & Duct Bank Access",
              category: "Site",
              severity: "HIGH",
              probability: "Medium",
              impact: "Delayed civil handover for 115kV intertie duct bank",
              owner: "Eng. Mohammed Salah",
              mitigation: "Parallelize municipal excavation permits with GIS building roof slab.",
              status: "MITIGATING",
              isAutoAlert: true,
            },
          ]
        : []),
      ...(jubailId
        ? [
            {
              projectId: jubailId,
              title: "Jubail-08 Power Transformer FAT Slot Compression",
              category: "Procurement",
              severity: "HIGH",
              probability: "Medium",
              impact: "15-day variance on 67 MVA power transformer FAT window",
              owner: "Eng. Mutamn Yousif",
              mitigation: "Advance witness testing inspection team and ship ancillary bushings early.",
              status: "OPEN",
              isAutoAlert: true,
            },
          ]
        : []),
    ],
  });

  // Seed Initial PM Commentary
  await prisma.pmCommentary.createMany({
    data: [
      {
        projectId: flagshipId,
        authorName: "Eng. Basem Mohamed",
        authorRole: "PROJECT_DIRECTOR",
        dataDate: "2026-06-04",
        delayNotes: "Substation outage window approvals shifted installation sequence across 4 Dammam substations.",
        recoveryPlan: "Pre-test relay panels off-site to compress energized bay outage windows by 35%.",
        floatJustification: "62 days justified (outage rescheduling); 131 days under recovery compression.",
      },
      ...(khaldiyahId
        ? [
            {
              projectId: khaldiyahId,
              authorName: "Eng. Mohammed Salah",
              authorRole: "PROJECT_DIRECTOR",
              dataDate: "2026-08-27",
              delayNotes: "115kV intertie permit approval shifted trenching start across north perimeter.",
              recoveryPlan: "Mobilize second civil crew once municipal permit clears next week.",
              floatJustification: "28 days justified via municipality utility corridor relocation.",
            },
          ]
        : []),
      ...(jubailId
        ? [
            {
              projectId: jubailId,
              authorName: "Eng. Mutamn Yousif",
              authorRole: "PROJECT_DIRECTOR",
              dataDate: "2026-06-04",
              delayNotes: "GIS building foundation dewatering extended curing sequence by 10 days.",
              recoveryPlan: "Overlap steel truss erection with transformer pad curing.",
              floatJustification: "Schedule-C physical progress tracking 14% ahead of billing milestone.",
            },
          ]
        : []),
    ],
  });

  // Seed Sync History & Audit Trail for DMM-Branch Contracts
  await prisma.syncRun.createMany({
    data: [
      {
        projectId: flagshipId,
        fileName: "cn-4400022064-13.8kv-cb-wpr-2026-06-04.zip",
        sourceType: "ZIP",
        fileSha256: "fadd826ab6eb65b6",
        status: "SUCCESS",
        recordsParsed: 3317,
        warningsJson: JSON.stringify([]),
        summary: "Extracted 46.6 MB PMXML (3,317 activities) with Primary Baseline (13.8-CB-BL-00).",
      },
      ...(khaldiyahId
        ? [
            {
              projectId: khaldiyahId,
              fileName: "cn-4400022580-khaldiyah-3-update-2026-08-27.xer",
              sourceType: "XER",
              fileSha256: "",
              status: "SUCCESS",
              recordsParsed: 3915,
              warningsJson: JSON.stringify([]),
              summary: "Extracted Khaldiyah-3 115/13.8kV Substation XER (3,915 activities).",
            },
          ]
        : []),
      ...(jubailId
        ? [
            {
              projectId: jubailId,
              fileName: "cn-4400022640-jubail-08-update-2026-06-04.xer",
              sourceType: "XER",
              fileSha256: "",
              status: "SUCCESS",
              recordsParsed: 2316,
              warningsJson: JSON.stringify([]),
              summary: "Extracted Jubail-08 115/13.8kV Substation XER (2,316 activities).",
            },
          ]
        : []),
      {
        projectId: null,
        fileName: "dmm-branch-projects-status-report-r008-2026-04-30.xlsx",
        sourceType: "XLSX",
        fileSha256: "587f1bec5db419d5",
        status: "SUCCESS",
        recordsParsed: snapshot.projects.length,
        warningsJson: JSON.stringify([]),
        summary: `Synced DMM-Branch Report No. 008 commercials across all ${snapshot.projects.length} contracts.`,
      },
    ],
  });

  await prisma.auditLog.createMany({
    data: [
      {
        actorName: "System Seeder",
        actorRole: "ADMIN",
        action: "IMPORT",
        entityType: "Project",
        entityId: flagshipId,
        details: "Initialized flagship project CN 4400022064 (Addition of 13.8kV Circuit Breakers) from Primavera P6 PMXML & Report No. 008.",
      },
      {
        actorName: "Arif Mehmood",
        actorRole: "ADMIN",
        action: "SYNC",
        entityType: "Project",
        entityId: flagshipId,
        details: "Evaluated CPM Total Float distribution and SPI delay alerts across 3,317 P6 activities.",
      },
    ],
  });

  console.log(`Database seeded successfully with ${snapshot.projects.length} DMM-Branch projects.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
