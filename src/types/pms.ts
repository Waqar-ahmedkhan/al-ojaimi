export type UserRole = "ADMIN" | "DIRECTOR" | "PROJECT_DIRECTOR";

export type RagStatus = "GREEN" | "AMBER" | "RED";

export interface ProgramDto {
  id: string;
  portfolioId: string;
  code: string;
  name: string;
  description: string;
  archivedAt: string | null;
  projectCount?: number;
  totalBudget?: number;
  totalValue?: number;
}

export interface PortfolioDto {
  id: string;
  name: string;
  manager: string;
  currency: string;
  description: string;
  archivedAt: string | null;
  programs?: ProgramDto[];
}

export interface BaselineDto {
  id: string;
  projectId: string;
  label: string;
  p6BaseProjId: string;
  dataDate: string;
  planStart: string;
  finishDate: string;
  totalBudget: number;
  isPrimary: boolean;
}

export interface WbsNodeDto {
  id: string;
  projectId: string;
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

export interface P6ActivityDto {
  id: string;
  projectId: string;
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

export interface SCurvePointDto {
  id: string;
  projectId: string;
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

export interface FloatBucketDto {
  bucket: string;
  count: number;
}

export interface ProjectDto {
  id: string;
  programId: string;
  program?: { id: string; code: string; name: string };
  contractNo: string;
  p6ProjId: string;
  name: string;
  projectType: string;
  pmName: string;
  peName: string;
  summary: string;
  hasP6Schedule: boolean;
  p6SourceFormat: string;
  dataDate: string;
  planStart: string;
  baselineFinish: string;
  forecastFinish: string;
  projectValue: number;
  budgetBac: number;
  earnedValue: number;
  plannedValue: number;
  actualCost: number;
  p6ActualCost: number;
  floatBucketsJson?: string;
  floatBuckets?: FloatBucketDto[];
  invoicedAmount: number;
  invoicedPct: number;
  lastInvoiceDate: string;
  requiredPayments: number;
  overallProgressPct: number;
  plannedProgressPct: number;
  spi: number;
  cpi: number;
  floatJustified: number;
  floatNotJustified: number;
  floatTotal: number;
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
  statusRag: RagStatus;
  tccDate: string;
  pacDate: string;
  facDate: string;
  archivedAt: string | null;
}

export interface ProjectDetailDto extends ProjectDto {
  baselines: BaselineDto[];
  wbsNodes: WbsNodeDto[];
  activities: P6ActivityDto[];
  sCurvePoints: SCurvePointDto[];
  commentaries: PmCommentaryDto[];
  syncRuns: SyncRunDto[];
  risks: RiskItemDto[];
  engineeringDocs?: EngineeringDocDto[];
  procurementItems?: ProcurementItemDto[];
  commissioningTests?: CommissioningTestDto[];
}

export interface EngineeringDocDto {
  id: string;
  projectId: string;
  project?: { id: string; name: string; contractNo: string };
  docCode: string;
  title: string;
  discipline: string;
  revision: string;
  status: string;
  plannedDate: string;
  actualDate: string;
  owner: string;
  archivedAt: string | null;
}

export interface ProcurementItemDto {
  id: string;
  projectId: string;
  project?: { id: string; name: string; contractNo: string };
  itemCode: string;
  name: string;
  vendor: string;
  category: string;
  status: string;
  fatDate: string;
  deliveryDate: string;
  forecastDate: string;
  varianceDays: number;
  costSar: number;
  archivedAt: string | null;
}

export interface CommissioningTestDto {
  id: string;
  projectId: string;
  project?: { id: string; name: string; contractNo: string };
  testCode: string;
  title: string;
  systemName: string;
  milestoneTag: string;
  status: string;
  plannedDate: string;
  actualDate: string;
  engineer: string;
  archivedAt: string | null;
}

export interface RiskItemDto {
  id: string;
  projectId: string;
  project?: { id: string; name: string; contractNo: string };
  title: string;
  category: string;
  severity: string;
  probability: string;
  impact: string;
  owner: string;
  mitigation: string;
  status: string;
  isAutoAlert: boolean;
  archivedAt: string | null;
}

export interface PmCommentaryDto {
  id: string;
  projectId: string;
  authorName: string;
  authorRole: string;
  dataDate: string;
  delayNotes: string;
  recoveryPlan: string;
  floatJustification: string;
  createdAt: string;
}

export interface SyncRunDto {
  id: string;
  projectId: string | null;
  project?: { name: string; contractNo: string } | null;
  fileName: string;
  sourceType: string;
  fileSha256: string;
  status: string;
  recordsParsed: number;
  warningsJson: string;
  summary: string;
  createdAt: string;
}

export interface AuditLogDto {
  id: string;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}

export interface AppSettingDto {
  id: string;
  p6Mode: string;
  p6Endpoint: string;
  syncSchedule: string;
  currency: string;
  spiAmberThreshold: number;
  spiRedThreshold: number;
  cpiAmberThreshold: number;
  cpiRedThreshold: number;
  evmBasis: string;
  lastSyncAt: string;
}
