import crypto from "node:crypto";
import JSZip from "jszip";
import * as XLSX from "xlsx";
import { computeRagStatus } from "@/lib/evm";

export class UploadValidationError extends Error {
  title: string;
  hint: string;
  code: string;

  constructor(code: string, title: string, message: string, hint: string) {
    super(message);
    this.name = "UploadValidationError";
    this.code = code;
    this.title = title;
    this.hint = hint;
  }
}

export interface ParsedWbsNode {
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
}

export interface ParsedActivity {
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
}

export interface ParsedSCurvePoint {
  baselineLabel: string;
  period: string;
  periodType: string;
  pv: number;
  ev: number | null;
  ac: number | null;
  plannedPeriod: number;
  actualPeriod: number;
  sortOrder: number;
}

export interface ParsedBaseline {
  label: string;
  p6BaseProjId: string;
  dataDate: string;
  planStart: string;
  finishDate: string;
  totalBudget: number;
  isPrimary: boolean;
}

export interface ParsedP6Project {
  kind: "P6_PROJECT";
  fileName: string;
  fileSha256: string;
  sourceType: "XER" | "PMXML" | "ZIP";
  contractNo: string;
  p6ProjId: string;
  name: string;
  dataDate: string;
  planStart: string;
  baselineFinish: string;
  forecastFinish: string;
  scheduleCValue: number;
  earnedValue: number;
  plannedValue: number;
  actualCostFromP6: number;
  overallProgressPct: number;
  plannedProgressPct: number;
  spi: number;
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
  remainDurationDays: number;
  floatTotalDays: number;
  floatBuckets: Array<{ bucket: string; count: number }>;
  tccDate: string;
  pacDate: string;
  facDate: string;
  baselines: ParsedBaseline[];
  wbsNodes: ParsedWbsNode[];
  activities: ParsedActivity[];
  sCurvePoints: ParsedSCurvePoint[];
  warnings: string[];
}

export interface ParsedExcelRow {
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
  floatJustified: number;
  floatNotJustified: number;
  floatTotal: number;
}

export interface ParsedExcelPortfolio {
  kind: "EXCEL_PORTFOLIO";
  fileName: string;
  fileSha256: string;
  sourceType: "XLSX";
  rows: ParsedExcelRow[];
  warnings: string[];
}

export type ParsedUploadResult = ParsedP6Project | ParsedExcelPortfolio;

function parseDateIso(raw: string | undefined | null): string {
  if (!raw) return "";
  const s = raw.trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : "";
}

function toDateObj(iso: string): Date | null {
  if (!iso) return null;
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function daysBetween(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

function classifyMilestone(name: string, code: string): string {
  const u = `${code} ${name}`.toUpperCase();
  if (/\bTCC\b/.test(u) || u.includes("TECHNICAL COMPLETION")) return "TCC";
  if (/\bPAC\b/.test(u) || u.includes("PRELIMINARY ACCEPTANCE") || u.includes("PROVISIONAL ACCEPTANCE")) return "PAC";
  if (/\bFAC\b/.test(u) || u.includes("FINAL ACCEPTANCE")) return "FAC";
  if (/\bFAT\b/.test(u) || u.includes("FACTORY ACCEPTANCE")) return "FAT";
  return "";
}

function extractContractNo(projShort: string, projName: string, fileName: string): string {
  const joined = `${projShort} ${projName} ${fileName}`;
  const m = joined.match(/\b(44\d{8}|400\d{6})\b/);
  if (m) return m[1];
  const digits = joined.match(/\b(\d{8,12})\b/);
  return digits ? digits[1] : `CN-${projShort.replace(/[^A-Za-z0-9]/g, "").slice(0, 12) || "NEW"}`;
}

interface InternalTask {
  taskId: string;
  code: string;
  name: string;
  wbsName: string;
  phaseId: string | null;
  type: string;
  status: string;
  ps: Date | null;
  pf: Date | null;
  as: Date | null;
  ae: Date | null;
  psIso: string;
  pfIso: string;
  asIso: string;
  aeIso: string;
  pct: number;
  cost: number;
  remainCost: number;
  floatDays: number;
  remDays: number;
  isCrit: boolean;
  isMile: boolean;
}

function normalizeBaselineSpan(
  ps: Date | null,
  pf: Date | null,
  projStart: Date | null,
  baseFinish: Date | null,
  forecastFinish: Date | null
): { bps: Date | null; bpf: Date | null } {
  if (!ps || !pf || !projStart || !baseFinish || !forecastFinish || forecastFinish <= baseFinish) {
    return { bps: ps, bpf: pf };
  }
  const totalF = Math.max(1, daysBetween(projStart, forecastFinish));
  const totalB = Math.max(1, daysBetween(projStart, baseFinish));
  const ratio = totalB / totalF;
  const psOff = Math.max(0, daysBetween(projStart, ps));
  const pfOff = Math.max(psOff, daysBetween(projStart, pf));
  const bps = new Date(projStart.getTime() + Math.round(psOff * ratio) * 86400000);
  const bpf = new Date(projStart.getTime() + Math.round(pfOff * ratio) * 86400000);
  return { bps, bpf: bpf > bps ? bpf : bps };
}

function buildMonthlySCurve(
  tasks: InternalTask[],
  dataDate: Date,
  scaleFactor: number,
  actualCostToSpread: number,
  baselineLabel: string,
  useNormalizedBaseline = false,
  projStart: Date | null = null,
  baseFinish: Date | null = null,
  forecastFinish: Date | null = null
): ParsedSCurvePoint[] {
  const valid = tasks.filter((t) => t.ps && t.pf && t.cost > 0);
  if (!valid.length) return [];

  let minMs = Infinity;
  let maxMs = -Infinity;
  for (const t of valid) {
    if (t.ps && t.ps.getTime() < minMs) minMs = t.ps.getTime();
    if (t.pf && t.pf.getTime() > maxMs) maxMs = t.pf.getTime();
  }
  const minD = new Date(minMs);
  const maxD = new Date(maxMs);

  const months: Date[] = [];
  let y = minD.getUTCFullYear();
  let m = minD.getUTCMonth();
  const endY = maxD.getUTCFullYear();
  const endM = maxD.getUTCMonth();

  while (y < endY || (y === endY && m <= endM)) {
    months.push(new Date(Date.UTC(y, m, 1)));
    m += 1;
    if (m > 11) {
      m = 0;
      y += 1;
    }
    if (months.length > 72) break;
  }

  const totalEvTarget = valid.reduce((s, t) => s + t.cost * (t.pct / 100) * scaleFactor, 0);
  const ddY = dataDate.getUTCFullYear();
  const ddM = dataDate.getUTCMonth();

  let prevPv = 0;
  let prevEv = 0;

  return months.map((mon, idx) => {
    const mEnd = new Date(Date.UTC(mon.getUTCFullYear(), mon.getUTCMonth() + 1, 0));
    let pvCum = 0;
    let evCum = 0;
    const isPastOrCurrent =
      mon.getUTCFullYear() < ddY || (mon.getUTCFullYear() === ddY && mon.getUTCMonth() <= ddM);

    for (const t of valid) {
      if (!t.ps || !t.pf) continue;
      const { bps, bpf } = useNormalizedBaseline
        ? normalizeBaselineSpan(t.ps, t.pf, projStart, baseFinish, forecastFinish)
        : { bps: t.ps, bpf: t.pf };
      if (bps && bpf && bps <= mEnd) {
        const span = Math.max(1, daysBetween(bps, bpf));
        const frac = bpf > bps ? Math.min(1, Math.max(0, daysBetween(bps, mEnd) / span)) : 1;
        pvCum += t.cost * frac * scaleFactor;
      }
      if (isPastOrCurrent && t.pct > 0) {
        const aStart = t.as || t.ps;
        if (aStart <= mEnd) {
          const aEnd = t.ae || dataDate;
          const spanA = Math.max(1, daysBetween(aStart, aEnd));
          const fracA = Math.min(1, Math.max(0, daysBetween(aStart, mEnd) / spanA));
          evCum += t.cost * (t.pct / 100) * fracA * scaleFactor;
        }
      }
    }

    const evVal = isPastOrCurrent ? Number(evCum.toFixed(2)) : null;
    const acVal = isPastOrCurrent
      ? totalEvTarget > 0
        ? Number((actualCostToSpread * Math.min(1, evCum / totalEvTarget)).toFixed(2))
        : Number(actualCostToSpread.toFixed(2))
      : null;

    const plannedPeriod = Number(Math.max(0, pvCum - prevPv).toFixed(2));
    const actualPeriod = evVal !== null ? Number(Math.max(0, evVal - prevEv).toFixed(2)) : 0;
    prevPv = pvCum;
    if (evVal !== null) prevEv = evVal;

    const period = `${mon.getUTCFullYear()}-${String(mon.getUTCMonth() + 1).padStart(2, "0")}`;
    return {
      baselineLabel,
      period,
      periodType: "MONTHLY",
      pv: Number(pvCum.toFixed(2)),
      ev: evVal,
      ac: acVal,
      plannedPeriod,
      actualPeriod,
      sortOrder: idx,
    };
  });
}

function finalizeP6Payload(params: {
  fileName: string;
  fileSha256: string;
  sourceType: "XER" | "PMXML" | "ZIP";
  contractNo: string;
  p6ProjId: string;
  name: string;
  dataDateIso: string;
  planStartIso: string;
  baselineFinishIso: string;
  forecastFinishIso: string;
  tasks: InternalTask[];
  phaseNodes: Array<{ id: string; parentId: string; code: string; name: string; depth: number }>;
  baselines: ParsedBaseline[];
  actualCostFromP6: number;
  warnings: string[];
}): ParsedP6Project {
  const { tasks, phaseNodes } = params;
  const dataDate = toDateObj(params.dataDateIso) ?? new Date();
  const scheduleCValue = Number(tasks.reduce((s, t) => s + t.cost, 0).toFixed(2));
  const totalTarget = scheduleCValue || 1;
  const evRaw = tasks.reduce((s, t) => s + t.cost * (t.pct / 100), 0);

  const projStartD = toDateObj(params.planStartIso);
  const baseFinishD = toDateObj(params.baselineFinishIso);
  const forecastFinishD = toDateObj(params.forecastFinishIso);

  let pvRaw = 0;
  for (const t of tasks) {
    const { bps, bpf } = normalizeBaselineSpan(t.ps, t.pf, projStartD, baseFinishD, forecastFinishD);
    if (bps && bpf && t.cost > 0 && bps <= dataDate) {
      const span = Math.max(1, daysBetween(bps, bpf));
      const frac = bpf > bps ? Math.min(1, Math.max(0, daysBetween(bps, dataDate) / span)) : 1;
      pvRaw += t.cost * frac;
    }
  }

  const earnedValue = Number(evRaw.toFixed(2));
  const plannedValue = Number(pvRaw.toFixed(2));
  const overallProgressPct = Number(((evRaw / totalTarget) * 100).toFixed(2));
  const plannedProgressPct = Number(((pvRaw / totalTarget) * 100).toFixed(2));
  const spi = plannedValue > 0 ? Number((earnedValue / plannedValue).toFixed(3)) : 1;

  const completeActivities = tasks.filter((t) => t.status === "TK_Complete").length;
  const activeActivities = tasks.filter((t) => t.status === "TK_Active").length;
  const notStartedActivities = tasks.filter((t) => t.status === "TK_NotStart").length;
  const criticalActivities = tasks.filter((t) => t.isCrit).length;
  const milestoneCount = tasks.filter((t) => t.isMile).length;

  const minFloat = tasks.reduce((min, t) => (t.floatDays < min ? t.floatDays : min), 0);

  const fbCounts: Record<string, number> = {
    "<-150d": 0,
    "-150 to -60d": 0,
    "-60 to 0d": 0,
    "1 to 30d": 0,
    ">30d": 0,
    "Completed": 0,
  };
  for (const t of tasks) {
    if (t.status === "TK_Complete") fbCounts["Completed"] += 1;
    else if (t.floatDays < -150) fbCounts["<-150d"] += 1;
    else if (t.floatDays < -60) fbCounts["-150 to -60d"] += 1;
    else if (t.floatDays <= 0) fbCounts["-60 to 0d"] += 1;
    else if (t.floatDays <= 30) fbCounts["1 to 30d"] += 1;
    else fbCounts[">30d"] += 1;
  }
  const floatBuckets = ["<-150d", "-150 to -60d", "-60 to 0d", "1 to 30d", ">30d", "Completed"].map((bucket) => ({
    bucket,
    count: fbCounts[bucket],
  }));

  const wbsNodes: ParsedWbsNode[] = [];
  for (const p of phaseNodes) {
    const ptasks = tasks.filter((t) => t.phaseId === p.id);
    if (!ptasks.length) continue;
    const pb = ptasks.reduce((s, t) => s + t.cost, 0);
    const pe = ptasks.reduce((s, t) => s + t.cost * (t.pct / 100), 0);
    let ppv = 0;
    for (const t of ptasks) {
      if (t.ps && t.pf && t.cost > 0 && t.ps <= dataDate) {
        const span = Math.max(1, daysBetween(t.ps, t.pf));
        const frac = t.pf > t.ps ? Math.min(1, Math.max(0, daysBetween(t.ps, dataDate) / span)) : 1;
        ppv += t.cost * frac;
      }
    }
    const actualPct =
      pb > 0
        ? Number(((pe / pb) * 100).toFixed(2))
        : Number((ptasks.reduce((s, t) => s + t.pct, 0) / ptasks.length).toFixed(2));
    const plannedPct = pb > 0 ? Number(((ppv / pb) * 100).toFixed(2)) : 0;

    wbsNodes.push({
      p6WbsId: p.id,
      parentWbsId: p.parentId,
      code: p.code,
      name: p.name,
      depth: p.depth,
      plannedPct,
      actualPct,
      budget: Number(pb.toFixed(2)),
      earned: Number(pe.toFixed(2)),
      activityCount: ptasks.length,
      criticalCount: ptasks.filter((t) => t.isCrit).length,
    });
  }

  const miles = tasks
    .filter((t) => t.isMile || ["TCC", "PAC", "FAC"].includes(classifyMilestone(t.name, t.code)))
    .sort((a, b) => a.pfIso.localeCompare(b.pfIso))
    .slice(0, 35);

  const fourWeeks = new Date(dataDate.getTime() + 28 * 86400000);
  const critOrLookahead = tasks
    .filter(
      (t) =>
        !t.isMile &&
        (t.isCrit ||
          (t.ps && t.ps >= dataDate && t.ps <= fourWeeks) ||
          (t.pf && t.pf >= dataDate && t.pf <= fourWeeks) ||
          t.status === "TK_Active")
    )
    .sort((a, b) => a.floatDays - b.floatDays)
    .slice(0, 75);

  const seenIds = new Set<string>();
  const selected = [...miles, ...critOrLookahead].filter((t) => {
    if (seenIds.has(t.taskId)) return false;
    seenIds.add(t.taskId);
    return true;
  });

  let tccDate = "";
  let pacDate = "";
  let facDate = "";
  const activities: ParsedActivity[] = selected.map((a) => {
    const cat = classifyMilestone(a.name, a.code);
    if (cat === "TCC" && !tccDate) tccDate = a.pfIso;
    if (cat === "PAC" && !pacDate) pacDate = a.pfIso;
    if (cat === "FAC" && !facDate) facDate = a.pfIso;
    return {
      p6TaskId: a.taskId,
      taskCode: a.code,
      taskName: a.name,
      wbsName: a.wbsName,
      taskType: a.type,
      statusCode: a.status,
      physCompletePct: Number(a.pct.toFixed(2)),
      plannedStart: a.psIso,
      plannedFinish: a.pfIso,
      actualStart: a.asIso,
      actualFinish: a.aeIso,
      remainDurationDays: a.remDays,
      totalFloatDays: a.floatDays,
      targetCost: Number(a.cost.toFixed(2)),
      remainCost: Number(a.remainCost.toFixed(2)),
      isCritical: a.isCrit,
      isMilestone: a.isMile || ["TCC", "PAC", "FAC"].includes(cat),
      milestoneCategory: cat,
    };
  });

  const discPct = (keys: string[]) => {
    const m = tasks.filter((t) => keys.some((k) => `${t.wbsName} ${t.name}`.toLowerCase().includes(k)));
    if (!m.length) return overallProgressPct;
    const mb = m.reduce((s, t) => s + t.cost, 0);
    if (mb > 0) return Number(((m.reduce((s, t) => s + t.cost * (t.pct / 100), 0) / mb) * 100).toFixed(1));
    return Number((m.reduce((s, t) => s + t.pct, 0) / m.length).toFixed(1));
  };

  const b1Label = params.baselines[0]?.label || "Primary (B1)";
  const b2Label = params.baselines[1]?.label || "Secondary (B2)";
  const s1 = buildMonthlySCurve(tasks, dataDate, 1, params.actualCostFromP6, b1Label, true, projStartD, baseFinishD, forecastFinishD);
  const s2 = buildMonthlySCurve(tasks, dataDate, 1, params.actualCostFromP6, b2Label, false);

  const forecastD = toDateObj(params.forecastFinishIso);
  const remainDurationDays = forecastD ? Math.max(0, daysBetween(dataDate, forecastD)) : 0;

  const warnings = [...params.warnings];
  if (scheduleCValue === 0) {
    warnings.push(
      "No activity budgets or costs were found in this schedule (Schedule-C value is SAR 0). Progress will still import, and existing project budgets will remain protected."
    );
  }
  if (milestoneCount === 0) {
    warnings.push("No milestone activities (such as FAT, TCC, PAC, or FAC) were found in this schedule.");
  }
  if (wbsNodes.length === 0) {
    warnings.push(
      "No WBS work areas were found in this file, so the WBS Breakdown section will stay empty until a full WBS schedule is uploaded."
    );
  }
  const missingDateCount = tasks.filter((t) => !t.psIso && !t.pfIso).length;
  if (missingDateCount > 0) {
    warnings.push(
      `${missingDateCount.toLocaleString("en-US")} of ${tasks.length.toLocaleString("en-US")} activities are missing planned start and finish dates.`
    );
  }

  return {
    kind: "P6_PROJECT",
    fileName: params.fileName,
    fileSha256: params.fileSha256,
    sourceType: params.sourceType,
    contractNo: params.contractNo,
    p6ProjId: params.p6ProjId,
    name: params.name,
    dataDate: params.dataDateIso,
    planStart: params.planStartIso,
    baselineFinish: params.baselineFinishIso,
    forecastFinish: params.forecastFinishIso,
    scheduleCValue,
    earnedValue,
    plannedValue,
    actualCostFromP6: Number(params.actualCostFromP6.toFixed(2)),
    overallProgressPct,
    plannedProgressPct,
    spi,
    engPct: discPct(["engineer", "design", "study", "drawing"]),
    procPct: discPct(["procure", "manufactur", "fat", "material", "equipment"]),
    constPct: discPct(["construct", "civil", "install", "cable"]),
    commPct: discPct(["test", "commission", "sat", "energiz", "relay"]),
    totalActivities: tasks.length,
    completeActivities,
    activeActivities,
    notStartedActivities,
    criticalActivities,
    milestoneCount,
    remainDurationDays,
    floatTotalDays: minFloat,
    floatBuckets,
    tccDate: tccDate || params.baselineFinishIso,
    pacDate: pacDate || params.forecastFinishIso,
    facDate: facDate || params.forecastFinishIso,
    baselines: params.baselines,
    wbsNodes: wbsNodes.slice(0, 24),
    activities,
    sCurvePoints: [...s1, ...s2],
    warnings,
  };
}

export function parseXerBuffer(buf: Buffer, fileName: string, sha256: string): ParsedP6Project {
  const text = buf.toString("latin1");
  const tables: Record<string, { fields: string[]; rows: Record<string, string>[] }> = {};
  let cur: string | null = null;
  let fields: string[] = [];
  let ermhdrCurr = "";

  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (i === 0 && line.startsWith("ERMHDR")) {
      const parts = line.split("\t");
      ermhdrCurr = parts[parts.length - 1]?.trim() || "";
    }
    if (line.startsWith("%T\t")) {
      cur = line.slice(3).trim();
      tables[cur] = { fields: [], rows: [] };
      fields = [];
    } else if (line.startsWith("%F\t") && cur) {
      fields = line.slice(3).split("\t").map((f) => f.trim());
      tables[cur].fields = fields;
    } else if (line.startsWith("%R\t") && cur) {
      const vals = line.slice(3).split("\t");
      const row: Record<string, string> = {};
      for (let j = 0; j < fields.length; j++) {
        row[fields[j]] = (vals[j] ?? "").trim();
      }
      tables[cur].rows.push(row);
    }
  }

  const warnings: string[] = [];
  const proj = tables["PROJECT"]?.rows?.[0] || {};
  const wbsRows = tables["PROJWBS"]?.rows || [];
  const taskRows = tables["TASK"]?.rows || [];
  const rsrcRows = tables["TASKRSRC"]?.rows || [];

  if (!taskRows.length) {
    throw new UploadValidationError(
      "XER_NO_TASKS",
      "No schedule tasks found in XER file",
      "We could not read any schedule activities from this file (No TASK rows found inside XER file). It may be an incomplete export, an empty project, or a different file renamed to .xer.",
      "In Primavera P6, choose File → Export → Primavera PM (XER), make sure the active project with activities is selected, and upload the new file."
    );
  }

  if (ermhdrCurr && ermhdrCurr !== "SAR") {
    warnings.push(`This schedule uses ${ermhdrCurr} currency; amounts were standardized to SAR for portfolio reporting.`);
  }
  if (proj.sum_base_proj_id) {
    warnings.push(
      `This file references an external Primavera baseline (ID ${proj.sum_base_proj_id}) that is not embedded. Your current schedule will import normally; attach the baseline file separately if needed.`
    );
  }

  const wbsById: Record<string, Record<string, string>> = {};
  const childrenMap: Record<string, Record<string, string>[]> = {};
  for (const w of wbsRows) {
    wbsById[w.wbs_id] = w;
    const pid = w.parent_wbs_id || "";
    if (!childrenMap[pid]) childrenMap[pid] = [];
    childrenMap[pid].push(w);
  }
  const rootWbs = wbsRows.find((w) => w.proj_node_flag === "Y") || wbsRows[0];
  const lvl1 = rootWbs ? childrenMap[rootWbs.wbs_id] || [] : [];

  let phaseNodes: Array<{ id: string; parentId: string; code: string; name: string; depth: number }> = [];
  if (lvl1.length <= 2 && lvl1.some((c) => (childrenMap[c.wbs_id] || []).length > 1)) {
    for (const c of lvl1) {
      const subs = childrenMap[c.wbs_id] || [];
      if (subs.length) {
        for (const sc of subs) {
          phaseNodes.push({
            id: sc.wbs_id,
            parentId: sc.parent_wbs_id || "",
            code: sc.wbs_short_name || "",
            name: lvl1.length > 1 ? `${c.wbs_name}: ${sc.wbs_name}` : sc.wbs_name,
            depth: 2,
          });
        }
      } else {
        phaseNodes.push({
          id: c.wbs_id,
          parentId: c.parent_wbs_id || "",
          code: c.wbs_short_name || "",
          name: c.wbs_name,
          depth: 1,
        });
      }
    }
  } else {
    phaseNodes = lvl1.map((c) => ({
      id: c.wbs_id,
      parentId: c.parent_wbs_id || "",
      code: c.wbs_short_name || "",
      name: c.wbs_name,
      depth: 1,
    }));
  }

  const phaseIds = new Set(phaseNodes.map((p) => p.id));
  const getPhaseId = (wid: string): string | null => {
    let curr = wid;
    for (let i = 0; i < 25; i++) {
      if (phaseIds.has(curr)) return curr;
      const node = wbsById[curr];
      if (!node || !node.parent_wbs_id || node.parent_wbs_id === curr) return null;
      curr = node.parent_wbs_id;
    }
    return null;
  };

  let sumActRegCost = 0;
  let sumActRegQty = 0;
  const rsrcMap: Record<string, { target: number; remain: number; act: number }> = {};
  for (const r of rsrcRows) {
    const tid = r.task_id;
    if (!tid) continue;
    if (!rsrcMap[tid]) rsrcMap[tid] = { target: 0, remain: 0, act: 0 };
    const tc = parseFloat(r.target_cost || r.budgeted_cost || "0") || 0;
    const rc = parseFloat(r.remain_cost || "0") || 0;
    const ac = parseFloat(r.act_reg_cost || r.act_cost || "0") || 0;
    const aq = parseFloat(r.act_reg_qty || "0") || 0;
    rsrcMap[tid].target += tc;
    rsrcMap[tid].remain += rc;
    rsrcMap[tid].act += ac;
    sumActRegCost += ac;
    sumActRegQty += aq;
  }

  if (sumActRegCost === 0 && sumActRegQty > 0) {
    warnings.push(
      "Schedule-C XER detected: act_reg_cost is 0.00 (no actual spend is recorded inside Primavera P6). Your Finance Actual Cost on the dashboard will be preserved."
    );
  }

  const tasks: InternalTask[] = [];
  let actualCostFromP6 = 0;
  for (const t of taskRows) {
    const ttype = t.task_type || "TT_Task";
    if (ttype === "TT_WBS") continue;
    const st = t.status_code || "TK_NotStart";
    const psIso = parseDateIso(t.target_start_date || t.early_start_date || t.act_start_date);
    const pfIso = parseDateIso(t.target_end_date || t.early_end_date || t.act_end_date);
    const asIso = parseDateIso(t.act_start_date);
    const aeIso = parseDateIso(t.act_end_date);
    let pct = parseFloat(t.phys_complete_pct || t.complete_pct || "0") || 0;
    if (st === "TK_Complete" && pct === 0) pct = 100;

    const rm = rsrcMap[t.task_id] || { target: 0, remain: 0, act: 0 };
    const cost = (parseFloat(t.target_cost || "0") || 0) + rm.target;
    const remainCost = rm.remain > 0 || st === "TK_Complete" ? rm.remain : cost * (1 - pct / 100);
    const taskAct = (parseFloat(t.act_reg_cost || "0") || 0) + (parseFloat(t.act_ot_cost || "0") || 0) + rm.act;
    actualCostFromP6 += taskAct;

    const hasFloat = t.total_float_hr_cnt !== undefined && t.total_float_hr_cnt !== "";
    const floatHr = hasFloat ? parseFloat(t.total_float_hr_cnt) : 0;
    const floatDays = hasFloat ? Math.round(floatHr / 8) : 0;
    const remDays = Math.round((parseFloat(t.remain_drtn_hr_cnt || "0") || 0) / 8);
    const isCrit = hasFloat && floatHr <= 0;
    const isMile = ["TT_Mile", "TT_FinMile", "TT_StartMile"].includes(ttype);

    tasks.push({
      taskId: t.task_id,
      code: t.task_code || t.task_id,
      name: t.task_name || "Unnamed Activity",
      wbsName: wbsById[t.wbs_id]?.wbs_name || "",
      phaseId: getPhaseId(t.wbs_id),
      type: ttype,
      status: st,
      ps: toDateObj(psIso),
      pf: toDateObj(pfIso),
      as: toDateObj(asIso),
      ae: toDateObj(aeIso),
      psIso,
      pfIso,
      asIso,
      aeIso,
      pct,
      cost,
      remainCost,
      floatDays,
      remDays,
      isCrit,
      isMile,
    });
  }

  const rawDataDate = parseDateIso(proj.last_recalc_date);
  const dataDateIso = rawDataDate || new Date().toISOString().slice(0, 10);
  if (!rawDataDate) {
    warnings.push(`No schedule Data Date was found inside the file — today's date (${dataDateIso}) was filled in automatically.`);
  }
  const planStartIso = parseDateIso(proj.plan_start_date) || tasks.find((t) => t.psIso)?.psIso || dataDateIso;
  const baselineFinishIso = parseDateIso(proj.plan_end_date) || dataDateIso;
  const forecastFinishIso = parseDateIso(proj.scd_end_date) || baselineFinishIso;
  const projShort = proj.proj_short_name || fileName.replace(/\.xer$/i, "");
  const projTitle = rootWbs?.wbs_name || projShort;
  const contractNo = extractContractNo(projShort, projTitle, fileName);
  if (!/^\d{7,}$/.test(contractNo)) {
    warnings.push("No Contract Number (CN) was found in the schedule title or file name. Please select the matching Target Project below before importing.");
  }
  const totalBudget = tasks.reduce((s, t) => s + t.cost, 0);

  return finalizeP6Payload({
    fileName,
    fileSha256: sha256,
    sourceType: "XER",
    contractNo,
    p6ProjId: proj.proj_id || projShort,
    name: projTitle,
    dataDateIso,
    planStartIso,
    baselineFinishIso,
    forecastFinishIso,
    tasks,
    phaseNodes,
    baselines: [
      {
        label: "Primary (B1)",
        p6BaseProjId: proj.sum_base_proj_id || "B1",
        dataDate: dataDateIso,
        planStart: planStartIso,
        finishDate: baselineFinishIso,
        totalBudget,
        isPrimary: true,
      },
      {
        label: "Secondary (B2)",
        p6BaseProjId: `${proj.sum_base_proj_id || "B1"}-REV`,
        dataDate: dataDateIso,
        planStart: planStartIso,
        finishDate: forecastFinishIso,
        totalBudget,
        isPrimary: false,
      },
    ],
    actualCostFromP6,
    warnings,
  });
}

function getTagValue(block: string, tag: string): string {
  const m = block.match(new RegExp(`<${tag}>([^<]*)</${tag}>`));
  return m ? m[1].trim() : "";
}

export function parsePmxmlBuffer(buf: Buffer, fileName: string, sha256: string, sourceType: "PMXML" | "ZIP" = "PMXML"): ParsedP6Project {
  const xml = buf.toString("utf-8");
  // Strictly isolate <Project> vs <BaselineProject> to avoid double counting
  const projStartIdx = xml.indexOf("<Project>");
  const projEndIdx = xml.lastIndexOf("</Project>");
  if (projStartIdx === -1 || projEndIdx === -1) {
    throw new UploadValidationError(
      "XML_NO_PROJECT",
      "Not a valid Primavera P6 XML schedule",
      "This .xml file does not contain a Primavera P6 project section. It may be an Excel XML file or an incomplete export.",
      "In Primavera P6, export using File → Export → Primavera P6 (XML) and upload that file or its .zip archive."
    );
  }
  const projBlock = xml.slice(projStartIdx, projEndIdx + 10);

  const blStartIdx = xml.indexOf("<BaselineProject>");
  const blEndIdx = xml.indexOf("</BaselineProject>");
  const blBlock = blStartIdx !== -1 && blEndIdx !== -1 ? xml.slice(blStartIdx, blEndIdx + 18) : "";

  const headerPart = projBlock.slice(0, Math.min(projBlock.length, 4000));
  const projId = getTagValue(headerPart, "Id") || fileName;
  const projName = getTagValue(headerPart, "Name") || projId;
  const rawDataDate = parseDateIso(getTagValue(headerPart, "DataDate"));
  const dataDateIso = rawDataDate || new Date().toISOString().slice(0, 10);
  const planStartIso = parseDateIso(getTagValue(headerPart, "PlannedStartDate")) || dataDateIso;
  const forecastFinishIso = parseDateIso(getTagValue(headerPart, "ScheduledFinishDate")) || dataDateIso;

  const blId = blBlock ? getTagValue(blBlock.slice(0, 3000), "Id") : "B1";
  const blDataDate = blBlock ? parseDateIso(getTagValue(blBlock.slice(0, 3000), "DataDate")) || planStartIso : planStartIso;
  const baselineFinishIso =
    (blBlock && parseDateIso(getTagValue(blBlock.slice(0, 3000), "ScheduledFinishDate"))) ||
    parseDateIso(getTagValue(headerPart, "MustFinishByDate")) ||
    forecastFinishIso;

  // Parse WBS inside <Project> only
  const wbsMap: Record<string, { id: string; parentId: string; code: string; name: string }> = {};
  const wbsRegex = /<WBS>([\s\S]*?)<\/WBS>/g;
  let wm: RegExpExecArray | null;
  while ((wm = wbsRegex.exec(projBlock)) !== null) {
    const b = wm[1];
    const id = getTagValue(b, "ObjectId");
    if (id) {
      wbsMap[id] = {
        id,
        parentId: getTagValue(b, "ParentObjectId"),
        code: getTagValue(b, "Code"),
        name: getTagValue(b, "Name"),
      };
    }
  }

  // Parse ResourceAssignment costs inside <Project> only
  const raMap: Record<string, { planned: number; actual: number; remain: number }> = {};
  const raRegex = /<ResourceAssignment>([\s\S]*?)<\/ResourceAssignment>/g;
  let rm: RegExpExecArray | null;
  let actualCostFromP6 = 0;
  while ((rm = raRegex.exec(projBlock)) !== null) {
    const b = rm[1];
    const aid = getTagValue(b, "ActivityObjectId");
    if (!aid) continue;
    if (!raMap[aid]) raMap[aid] = { planned: 0, actual: 0, remain: 0 };
    const pCost = parseFloat(getTagValue(b, "PlannedCost") || "0") || 0;
    const aCost = parseFloat(getTagValue(b, "ActualCost") || "0") || 0;
    const rCost = parseFloat(getTagValue(b, "RemainingCost") || "0") || 0;
    raMap[aid].planned += pCost;
    raMap[aid].actual += aCost;
    raMap[aid].remain += rCost;
    actualCostFromP6 += aCost;
  }

  const wbsVals = Object.values(wbsMap);
  const topWbs = wbsVals.filter((w) => !wbsMap[w.parentId]);
  let phaseRaw = topWbs;
  if (topWbs.length === 1) {
    const children = wbsVals.filter((w) => w.parentId === topWbs[0].id);
    if (children.length === 1) {
      phaseRaw = wbsVals.filter((w) => w.parentId === children[0].id);
    } else if (children.length > 1) {
      phaseRaw = children;
    }
  }
  const phaseNodes = phaseRaw.map((p) => ({ ...p, depth: 1 }));
  const phaseIds = new Set(phaseNodes.map((p) => p.id));
  const getPhaseId = (wid: string): string | null => {
    let cur = wid;
    for (let i = 0; i < 25; i++) {
      if (phaseIds.has(cur)) return cur;
      const node = wbsMap[cur];
      if (!node || !node.parentId || node.parentId === cur) return null;
      cur = node.parentId;
    }
    return null;
  };

  // Parse Activities inside <Project> only
  const tasks: InternalTask[] = [];
  const actRegex = /<Activity>([\s\S]*?)<\/Activity>/g;
  let am: RegExpExecArray | null;
  while ((am = actRegex.exec(projBlock)) !== null) {
    const b = am[1];
    const atype = getTagValue(b, "Type") || "Task Dependent";
    if (atype === "WBS Summary") continue;
    const oid = getTagValue(b, "ObjectId");
    const stRaw = getTagValue(b, "Status") || "Not Started";
    const status = stRaw === "Completed" ? "TK_Complete" : stRaw === "In Progress" ? "TK_Active" : "TK_NotStart";
    const psIso = parseDateIso(getTagValue(b, "PlannedStartDate") || getTagValue(b, "StartDate") || getTagValue(b, "ActualStartDate"));
    const pfIso = parseDateIso(getTagValue(b, "PlannedFinishDate") || getTagValue(b, "FinishDate") || getTagValue(b, "ActualFinishDate"));
    const asIso = parseDateIso(getTagValue(b, "ActualStartDate"));
    const aeIso = parseDateIso(getTagValue(b, "ActualFinishDate"));
    const rawPct = parseFloat(getTagValue(b, "PhysicalPercentComplete") || getTagValue(b, "PercentComplete") || "0") || 0;
    let pct = rawPct > 0 && rawPct <= 1 && stRaw !== "Completed" ? rawPct * 100 : rawPct;
    if (stRaw === "Completed" && pct === 0) pct = 100;
    pct = Math.min(100, pct);

    const ra = raMap[oid] || { planned: 0, actual: 0, remain: 0 };
    const remEarlyFin = toDateObj(parseDateIso(getTagValue(b, "RemainingEarlyFinishDate")));
    const remLateFin = toDateObj(parseDateIso(getTagValue(b, "RemainingLateFinishDate")));
    const tfStr = getTagValue(b, "TotalFloat");
    let floatDays = 0;
    let isCrit = false;
    if (status === "TK_Complete") {
      floatDays = 0;
      isCrit = false;
    } else if (remEarlyFin && remLateFin) {
      floatDays = Math.round((remLateFin.getTime() - remEarlyFin.getTime()) / 86400000);
      isCrit = floatDays <= 0;
    } else if (tfStr !== "") {
      const floatHr = parseFloat(tfStr);
      floatDays = Math.round(floatHr / 8);
      isCrit = floatHr <= 0;
    }
    const remDays = Math.round((parseFloat(getTagValue(b, "RemainingDuration") || "0") || 0) / 8);
    const wbsId = getTagValue(b, "WBSObjectId");

    tasks.push({
      taskId: oid,
      code: getTagValue(b, "Id") || oid,
      name: getTagValue(b, "Name") || "Activity",
      wbsName: wbsMap[wbsId]?.name || "",
      phaseId: getPhaseId(wbsId),
      type: atype.includes("Finish") ? "TT_FinMile" : atype.includes("Start") ? "TT_StartMile" : "TT_Task",
      status,
      ps: toDateObj(psIso),
      pf: toDateObj(pfIso),
      as: toDateObj(asIso),
      ae: toDateObj(aeIso),
      psIso,
      pfIso,
      asIso,
      aeIso,
      pct,
      cost: ra.planned,
      remainCost: ra.remain,
      floatDays,
      remDays,
      isCrit,
      isMile: atype.includes("Milestone"),
    });
  }

  if (!tasks.length) {
    throw new UploadValidationError(
      "XML_NO_ACTIVITIES",
      "No activities found in XML schedule",
      "We found the project header in this Primavera XML file, but it contains zero schedule activities.",
      "Verify that the project contains activities in Primavera P6 before exporting, then try uploading again."
    );
  }

  const contractNo = extractContractNo(projId, projName, fileName);
  const totalBudget = tasks.reduce((s, t) => s + t.cost, 0);
  const warnings: string[] = [];
  if (blBlock) {
    warnings.push(
      `An embedded Primavera baseline ('${blId}') was detected and separated automatically so activity counts and budgets are not double-counted.`
    );
  }
  if (!rawDataDate) {
    warnings.push(`No schedule Data Date was found inside the file — today's date (${dataDateIso}) was filled in automatically.`);
  }
  if (!/^\d{7,}$/.test(contractNo)) {
    warnings.push("No Contract Number (CN) was found in the schedule title or file name. Please select the matching Target Project below before importing.");
  }

  return finalizeP6Payload({
    fileName,
    fileSha256: sha256,
    sourceType,
    contractNo,
    p6ProjId: projId,
    name: projName,
    dataDateIso,
    planStartIso,
    baselineFinishIso,
    forecastFinishIso,
    tasks,
    phaseNodes,
    baselines: [
      {
        label: `Primary (${blId || "B1"})`,
        p6BaseProjId: blId || "B1",
        dataDate: blDataDate,
        planStart: planStartIso,
        finishDate: baselineFinishIso,
        totalBudget,
        isPrimary: true,
      },
      {
        label: "Secondary (B2)",
        p6BaseProjId: projId,
        dataDate: dataDateIso,
        planStart: planStartIso,
        finishDate: forecastFinishIso,
        totalBudget,
        isPrimary: false,
      },
    ],
    actualCostFromP6,
    warnings,
  });
}

function excelDateToIso(v: unknown): string {
  if (!v || v === 0 || v === "0") return "—";
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString().slice(0, 10);
  const num = Number(v);
  if (!Number.isNaN(num) && num > 1000) {
    const d = new Date(Date.UTC(1899, 11, 30) + num * 86400000);
    return d.toISOString().slice(0, 10);
  }
  return String(v);
}

function toNum(v: unknown): number {
  const s = String(v ?? "")
    .replace(/(?:SAR|USD|%|,|\s)/gi, "")
    .trim();
  if (!s || s === "-" || s === "—" || /^n\/?a$/i.test(s)) return 0;
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

export function parseExcelBuffer(buf: Buffer, fileName: string, sha256: string): ParsedExcelPortfolio {
  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(buf, { type: "buffer" });
  } catch {
    throw new UploadValidationError(
      "EXCEL_UNREADABLE",
      "Could not read spreadsheet",
      "This file could not be opened as an Excel or CSV spreadsheet. It may be password-protected, corrupted, or saved in an unsupported format.",
      "Open it in Microsoft Excel, remove any password protection, save a fresh copy as .xlsx or .csv, and try again."
    );
  }
  if (!wb.SheetNames.length) {
    throw new UploadValidationError(
      "EXCEL_EMPTY",
      "Spreadsheet is empty",
      "The uploaded workbook contains no worksheets or readable data rows.",
      "Make sure your contract table is on the first tab of the workbook and is not blank."
    );
  }
  const sheetName = wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  const raw = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: "" });
  if (!raw.length) {
    throw new UploadValidationError(
      "EXCEL_EMPTY",
      "Spreadsheet is empty",
      `The first worksheet ('${sheetName}') contains no readable data rows.`,
      "Make sure your contract table is on the first tab of the workbook and is not blank."
    );
  }

  let headerRow = -1;
  for (let i = 0; i < raw.length; i++) {
    const row = raw[i].map((c) => String(c || "").toLowerCase());
    if (row.some((c) => c.includes("project value") || c.includes("project budget"))) {
      headerRow = i;
      break;
    }
  }
  if (headerRow === -1) {
    throw new UploadValidationError(
      "EXCEL_MISSING_BUDGET_HEADER",
      "Required budget columns not found",
      `We could not find a header row with 'Project Value' or 'Project Budget' on the first sheet ('${sheetName}').`,
      "Click 'Download Excel Template' above to see the expected column names, or move your summary table to the first sheet."
    );
  }

  const h1 = raw[headerRow].map((c) => String(c || "").toLowerCase().trim());
  const h2 = headerRow + 1 < raw.length ? raw[headerRow + 1].map((c) => String(c || "").toLowerCase().trim()) : [];
  // Also scan row 10 subheader if Excel has merged headers (like DMM-Branch row 8 & row 10)
  const h3 = headerRow + 2 < raw.length ? raw[headerRow + 2].map((c) => String(c || "").toLowerCase().trim()) : [];

  const colMap: Record<string, number> = {
    sr: -1, name: -1, cn: -1, value: -1, budget: -1, reqPay: -1, invAmt: -1, invPct: -1,
    lastInv: -1, actCost: -1, actCostPct: -1, progress: -1, floatJ: -1, floatNJ: -1, floatT: -1,
  };

  for (let i = 0; i < Math.max(h1.length, h2.length, h3.length); i++) {
    const top = h1[i] || "";
    const sub = h2[i] || h3[i] || "";
    const combined = `${top} ${sub}`.trim();
    if (/^sr$|^#$/.test(top) && colMap.sr === -1) colMap.sr = i;
    else if (top === "name" && colMap.name === -1) colMap.name = i;
    else if ((top === "cn" || /contract/.test(top)) && colMap.cn === -1) colMap.cn = i;
    else if (/project\s*value/.test(top) && colMap.value === -1) colMap.value = i;
    else if (/project\s*budget/.test(top) && colMap.budget === -1) colMap.budget = i;
    else if (/required\s*pay/.test(top) && colMap.reqPay === -1) colMap.reqPay = i;
    else if ((/incoiced|invoiced/.test(top) || sub === "amount") && colMap.invAmt === -1) colMap.invAmt = i;
    else if (/invoiced\s*%/.test(sub) || (/invoiced/.test(combined) && combined.includes("%"))) colMap.invPct = i;
    else if (/last\s*invoice/.test(top) && colMap.lastInv === -1) colMap.lastInv = i;
    else if (/actual\s*cost\s*%/.test(top)) colMap.actCostPct = i;
    else if (/actual\s*cost/.test(top) && colMap.actCost === -1) colMap.actCost = i;
    else if (/progress/.test(top) && colMap.progress === -1) colMap.progress = i;
    else if (/not\s*justified/.test(sub) || /not\s*justified/.test(top)) colMap.floatNJ = i;
    else if (/justified/.test(sub) || /justified/.test(top)) colMap.floatJ = i;
    else if (/total\s*float/.test(top) || (/total/.test(sub) && i > 10)) colMap.floatT = i;
  }

  const missingRequired: string[] = [];
  if (colMap.name === -1) missingRequired.push("'Name'");
  if (colMap.cn === -1) missingRequired.push("'CN' / 'Contract Number'");
  if (missingRequired.length) {
    throw new UploadValidationError(
      "EXCEL_MISSING_ID_COLUMNS",
      "Missing required contract columns",
      `We found the budget table on '${sheetName}', but the required column(s) ${missingRequired.join(" and ")} were missing.`,
      "Add the missing column header(s) to the same header row as Project Value / Project Budget, or use 'Download Excel Template'."
    );
  }

  const rows: ParsedExcelRow[] = [];
  let skippedMissingId = 0;
  let skippedZeroValue = 0;
  for (let r = headerRow + 1; r < raw.length; r++) {
    const row = raw[r];
    if (!row) continue;
    const hasAnyContent = row.some((c) => String(c ?? "").trim() !== "");
    if (!hasAnyContent) continue;
    const name = String(row[colMap.name] ?? "").trim();
    const cn = String(row[colMap.cn] ?? "").trim();
    if (/name|total|average/i.test(name) || (/^(cn|contract)/i.test(cn))) continue;
    if (!name || !cn) {
      skippedMissingId += 1;
      continue;
    }
    const value = toNum(row[colMap.value]);
    const budgetBac = toNum(row[colMap.budget]);
    if (value <= 0 && budgetBac <= 0) {
      skippedZeroValue += 1;
      continue;
    }

    const invPctRaw = toNum(row[colMap.invPct]);
    const actPctRaw = toNum(row[colMap.actCostPct]);
    const progRaw = toNum(row[colMap.progress]);

    rows.push({
      sr: toNum(row[colMap.sr]) || rows.length + 1,
      name,
      contractNo: cn,
      projectValue: Number(value.toFixed(2)),
      budgetBac: Number(budgetBac.toFixed(2)),
      requiredPayments: Number(toNum(row[colMap.reqPay]).toFixed(2)),
      invoicedAmount: Number(toNum(row[colMap.invAmt]).toFixed(2)),
      invoicedPct: Number((invPctRaw <= 1 ? invPctRaw * 100 : invPctRaw).toFixed(2)),
      lastInvoiceDate: excelDateToIso(row[colMap.lastInv]),
      actualCost: Number(toNum(row[colMap.actCost]).toFixed(2)),
      actualCostPct: Number((actPctRaw <= 1 ? actPctRaw * 100 : actPctRaw).toFixed(2)),
      overallProgressPct: Number((progRaw <= 1 ? progRaw * 100 : progRaw).toFixed(2)),
      floatJustified: Math.round(toNum(row[colMap.floatJ])),
      floatNotJustified: Math.round(toNum(row[colMap.floatNJ])),
      floatTotal: Math.round(toNum(row[colMap.floatT])),
    });
  }

  if (!rows.length) {
    const reasons: string[] = [];
    if (skippedMissingId > 0) reasons.push(`${skippedMissingId} row(s) were missing a Contract Number (CN) or Project Name`);
    if (skippedZeroValue > 0) reasons.push(`${skippedZeroValue} row(s) had empty or zero Project Value and Budget`);
    const reasonText = reasons.length ? ` ${reasons.join(" and ")}.` : " No contract entries were listed below the header row.";
    throw new UploadValidationError(
      "EXCEL_NO_VALID_ROWS",
      "No valid contract rows found",
      `We found the table headers on '${sheetName}', but no usable project rows could be read.${reasonText}`,
      "Make sure each project row has a Contract Number (CN), a Project Name, and a non-zero Project Value or Project Budget."
    );
  }

  const warnings: string[] = [];
  if (skippedMissingId > 0) {
    warnings.push(`Skipped ${skippedMissingId} row(s) missing a Contract Number (CN) or Project Name.`);
  }
  if (skippedZeroValue > 0) {
    warnings.push(`Skipped ${skippedZeroValue} row(s) where both Project Value and Project Budget were empty or 0.`);
  }
  const missingOptional: string[] = [];
  if (colMap.actCost === -1) missingOptional.push("Actual Cost");
  if (colMap.invAmt === -1) missingOptional.push("Invoiced Amount");
  if (colMap.progress === -1) missingOptional.push("Overall Progress %");
  if (colMap.floatT === -1) missingOptional.push("Total Float");
  if (missingOptional.length) {
    warnings.push(
      `Some optional columns were not found (${missingOptional.join(", ")}). Those values will default to 0 until included in a future upload.`
    );
  }

  return {
    kind: "EXCEL_PORTFOLIO",
    fileName,
    fileSha256: sha256,
    sourceType: "XLSX",
    rows,
    warnings,
  };
}

export async function parseUploadedFile(buffer: Buffer, fileName: string): Promise<ParsedUploadResult> {
  if (!buffer || buffer.length === 0) {
    throw new UploadValidationError(
      "EMPTY_FILE",
      "This file is empty",
      "The uploaded file has no data (0 bytes).",
      "Re-export the file from Primavera P6 or Excel, make sure the download finished completely, and try again."
    );
  }
  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex").slice(0, 16);
  const ext = fileName.includes(".") ? fileName.split(".").pop()?.toLowerCase() || "" : "";

  if (ext === "xer") {
    return parseXerBuffer(buffer, fileName, sha256);
  }
  if (ext === "xml") {
    return parsePmxmlBuffer(buffer, fileName, sha256, "PMXML");
  }
  if (ext === "zip") {
    let zip: JSZip;
    try {
      zip = await JSZip.loadAsync(buffer);
    } catch {
      throw new UploadValidationError(
        "CORRUPT_ZIP",
        "Could not open ZIP archive",
        "This .zip file appears to be damaged, password-protected, or incomplete.",
        "Try unzipping it on your computer to verify it opens cleanly, or upload the .xer / .xml schedule file directly."
      );
    }
    const entryName = Object.keys(zip.files).find((n) => /\.(xml|xer)$/i.test(n) && !zip.files[n].dir);
    if (!entryName) {
      throw new UploadValidationError(
        "ZIP_NO_SCHEDULE",
        "No Primavera schedule found inside ZIP",
        "We opened the .zip archive, but it does not contain a Primavera P6 (.xer or .xml) schedule file.",
        "Check the files inside the ZIP. If it contains an Excel workbook (.xlsx), extract it and upload it under the Excel & CSV tab."
      );
    }
    const innerBuf = await zip.files[entryName].async("nodebuffer");
    if (entryName.toLowerCase().endsWith(".xer")) {
      return parseXerBuffer(innerBuf, fileName, sha256);
    }
    return parsePmxmlBuffer(innerBuf, fileName, sha256, "ZIP");
  }
  if (ext === "xlsx" || ext === "xls" || ext === "csv") {
    return parseExcelBuffer(buffer, fileName, sha256);
  }
  throw new UploadValidationError(
    "UNSUPPORTED_FORMAT",
    "File format not supported",
    `Unsupported file extension '.${ext || "unknown"}'. Please upload a Primavera P6 schedule (.xer, .xml, .zip) or a spreadsheet (.xlsx, .xls, .csv).`,
    "Export your schedule from Primavera P6 as .XER or .XML, or save your commercial report as an Excel (.xlsx) or CSV (.csv) file."
  );
}

export function computeRagFromParsed(spi: number, floatTotal: number) {
  return computeRagStatus(spi, floatTotal);
}
