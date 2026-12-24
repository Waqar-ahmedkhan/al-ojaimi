import type { RagStatus } from "@/types/pms";

export function fmtSAR(value: number | null | undefined, compact = false): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  if (compact) {
    const abs = Math.abs(value);
    if (abs >= 1e9) return `SAR ${(value / 1e9).toFixed(2)}B`;
    if (abs >= 1e6) return `SAR ${(value / 1e6).toFixed(2)}M`;
    if (abs >= 1e3) return `SAR ${(value / 1e3).toFixed(0)}K`;
    return `SAR ${Math.round(value).toLocaleString("en-US")}`;
  }
  return `SAR ${new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.round(value))}`;
}

export function fmtSARPrecise(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `SAR ${new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)}`;
}

export function fmtPct(value: number | null | undefined, decimals = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${value.toFixed(decimals)}%`;
}

export function fmtIndex(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value) || !Number.isFinite(value)) {
    return "—";
  }
  return value.toFixed(2);
}

export function computeEvm(bac: number, ev: number, pv: number, ac: number) {
  const sv = ev - pv;
  const cv = ev - ac;
  const spi = pv > 0 ? ev / pv : null;
  const cpi = ac > 0 ? ev / ac : null;
  const accrualLagDetected = Boolean(cpi && cpi > 2.0);
  const eac = accrualLagDetected
    ? ac + Math.max(0, bac - ev)
    : cpi && cpi > 0
      ? bac / cpi
      : null;
  const etc = eac !== null ? Math.max(0, eac - ac) : null;
  const vac = eac !== null ? bac - eac : null;
  const tcpi = bac - ac > 0 ? (bac - ev) / (bac - ac) : null;
  return { sv, cv, spi, cpi, eac, etc, vac, tcpi, accrualLagDetected };
}

export function computeRagStatus(
  spi: number,
  floatTotal: number,
  spiAmber = 0.95,
  spiRed = 0.9
): RagStatus {
  if (spi < spiRed || floatTotal < -150) return "RED";
  if (spi < spiAmber || floatTotal < 0) return "AMBER";
  return "GREEN";
}

export function ragLabel(rag: string): string {
  if (rag === "RED") return "Delayed";
  if (rag === "AMBER") return "At Risk";
  return "On Track";
}

export function parseSafeDate(str: string | null | undefined): Date | null {
  if (!str || str === "—") return null;
  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function daysDiff(fromIso: string, toIso: string): number | null {
  const a = parseSafeDate(fromIso);
  const b = parseSafeDate(toIso);
  if (!a || !b) return null;
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}
