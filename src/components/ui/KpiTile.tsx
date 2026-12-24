import React, { useId } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { AnimatedTextValue } from "@/components/ui/AnimatedTextValue";
import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";

interface KpiTileProps {
  label: string;
  value: string;
  subValue?: string;
  icon?: LucideIcon;
  tone?: "default" | "success" | "warning" | "danger" | "primary";
  badge?: {
    text: string;
    tone?: "success" | "warning" | "danger" | "neutral";
  };
  sparkline?: number[];
  sparklineLabels?: string[];
  sparklineFormatter?: (val: number) => string;
  sparkVariant?: "bars" | "line";
  interactive?: boolean;
  active?: boolean;
  className?: string;
}

const BADGE_DOT_COLORS = {
  success: "bg-[#34d399]",
  warning: "bg-[#fbbf24]",
  danger: "bg-rose-400/80",
  neutral: "bg-zinc-400",
};

const BADGE_TEXT_COLORS = {
  success: "text-emerald-300/90",
  warning: "text-amber-300/90",
  danger: "text-rose-300/90",
  neutral: "text-[#8e8e96]",
};

const SPARK_COLORS: Record<NonNullable<KpiTileProps["tone"]>, string> = {
  default: "#d4d4d8",
  primary: "#d4d4d8",
  success: "#34d399",
  warning: "#fbbf24",
  danger: "#d87a87",
};

function buildSmoothSparkPath(sparkline: number[], w: number, h: number) {
  const min = Math.min(...sparkline);
  const max = Math.max(...sparkline);
  const span = max - min || 1;
  const pts = sparkline.map((v, idx) => ({
    x: (idx / (sparkline.length - 1)) * w,
    y: h - 4 - ((v - min) / span) * (h - 9),
  }));

  let line = `M ${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const cx = ((prev.x + curr.x) / 2).toFixed(1);
    line += ` C ${cx},${prev.y.toFixed(1)} ${cx},${curr.y.toFixed(1)} ${curr.x.toFixed(1)},${curr.y.toFixed(1)}`;
  }

  const area = `${line} L ${w},${h} L 0,${h} Z`;
  const last = pts[pts.length - 1];
  return { line, area, last, pts };
}

export function KpiTile({
  label,
  value,
  subValue,
  tone = "default",
  badge,
  sparkline,
  sparklineLabels,
  sparklineFormatter,
  sparkVariant = "bars",
  interactive = false,
  active = false,
  className,
}: KpiTileProps) {
  const gradId = useId();
  const [hoverIdx, setHoverIdx] = React.useState<number | null>(null);
  const sparkStroke = SPARK_COLORS[tone];

  // Standardize bar display to exactly 8 crisp columns while preserving endpoints & labels
  const series = React.useMemo(() => {
    if (!sparkline || sparkline.length < 2) return null;
    if (sparkVariant === "bars" && sparkline.length > 8) {
      const indices: number[] = [];
      for (let i = 0; i < 8; i++) {
        indices.push(Math.round((i / 7) * (sparkline.length - 1)));
      }
      return {
        values: indices.map((i) => sparkline[i]),
        labels: indices.map((i) => sparklineLabels?.[i] ?? ""),
      };
    }
    return {
      values: sparkline,
      labels: sparklineLabels ?? [],
    };
  }, [sparkline, sparklineLabels, sparkVariant]);

  const sparkCoords = React.useMemo(() => {
    if (!series || sparkVariant !== "line") return null;
    return buildSmoothSparkPath(series.values, 112, 30);
  }, [series, sparkVariant]);

  const barRects = React.useMemo(() => {
    if (!series || sparkVariant !== "bars") return null;
    const vals = series.values;
    const w = 78;
    const trackH = 28;
    const gap = 3;
    const barW = (w - gap * (vals.length - 1)) / vals.length;
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const floor = min > 0 && max > 0 && min / max > 0.72 ? min * 0.65 : 0;
    const span = max - floor || 1;
    return vals.map((v, idx) => {
      const ratio = Math.max(0, Math.min(1, (v - floor) / span));
      const h = v <= 0 ? 3 : Math.max(5, ratio * trackH);
      return {
        x: idx * (barW + gap),
        y: trackH - h,
        w: barW,
        h,
      };
    });
  }, [series, sparkVariant]);

  const activePt =
    sparkCoords && hoverIdx !== null && sparkCoords.pts[hoverIdx]
      ? sparkCoords.pts[hoverIdx]
      : sparkCoords?.last ?? null;

  const hoverSummary =
    hoverIdx !== null && series && series.values[hoverIdx] !== undefined
      ? `${series.labels[hoverIdx] ? `${series.labels[hoverIdx]} · ` : ""}${
          sparklineFormatter ? sparklineFormatter(series.values[hoverIdx]) : series.values[hoverIdx]
        }`
      : null;

  const handleSparkMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!series || series.values.length < 2) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const idx = Math.round(ratio * (series.values.length - 1));
    setHoverIdx(idx);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--spot-x", `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty("--spot-y", `${e.clientY - rect.top}px`);
  };

  return (
    <Card
      onMouseMove={handleMouseMove}
      className={cn(
        "group relative overflow-hidden transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
        interactive
          ? "cursor-pointer active:scale-[0.985] hover:-translate-y-[2px] hover:border-white/[0.13] hover:bg-[#151518] hover:shadow-[0_16px_38px_-16px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.06)]"
          : "hover:border-white/[0.11]",
        active &&
          "border-white/[0.2] bg-[#16161a] shadow-[0_14px_34px_-16px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.1)]",
        className
      )}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/[0.11] to-transparent"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{
          background: interactive
            ? "radial-gradient(240px circle at var(--spot-x, 50%) var(--spot-y, 50%), rgba(255,255,255,0.055), transparent 70%)"
            : "radial-gradient(220px circle at var(--spot-x, 50%) var(--spot-y, 50%), rgba(255,255,255,0.04), transparent 70%)",
        }}
      />
      <CardContent className="relative p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-[12.5px] font-medium text-[#a1a1aa] transition-colors duration-200 group-hover:text-zinc-200">
            {tone === "danger" && !badge && (
              <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-400/80" />
            )}
            {label}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            {badge && (
              <span
                className={cn(
                  "inline-flex items-center gap-1 text-[11px] font-medium leading-none",
                  BADGE_TEXT_COLORS[badge.tone ?? "neutral"]
                )}
              >
                <span className={cn("h-1.5 w-1.5 rounded-full", BADGE_DOT_COLORS[badge.tone ?? "neutral"])} />
                {badge.text}
              </span>
            )}
            {interactive && (
              <span
                aria-hidden="true"
                className={cn(
                  "text-xs leading-none text-zinc-400 transition-all duration-200 group-hover:opacity-100 group-hover:translate-x-0",
                  active ? "opacity-80 translate-x-0 text-zinc-200" : "opacity-0 -translate-x-0.5"
                )}
              >
                ↗
              </span>
            )}
          </div>
        </div>

        <div className="mt-2.5 font-sans text-[28px] font-semibold leading-none tracking-[-0.03em] text-[#fafafa] tabular-nums whitespace-nowrap">
          <AnimatedTextValue value={value} />
        </div>

        <div className="mt-3 flex items-end justify-between gap-3">
          {hoverSummary ? (
            <div className="min-w-0 truncate pb-[1px] font-mono text-[11px] font-medium leading-none text-zinc-200 tabular-nums transition-colors">
              {hoverSummary}
            </div>
          ) : subValue ? (
            <div className="min-w-0 truncate pb-[1px] text-[11.5px] leading-none text-[#a1a1aa] tabular-nums transition-colors">
              {subValue}
            </div>
          ) : (
            <span />
          )}

          {barRects && (
            <svg
              viewBox="0 0 78 28"
              onMouseMove={handleSparkMove}
              onMouseLeave={() => setHoverIdx(null)}
              onClick={(e) => {
                if (hoverIdx !== null) e.stopPropagation();
              }}
              className="h-[28px] w-[78px] shrink-0 cursor-crosshair overflow-visible"
              aria-hidden="true"
            >
              {barRects.map((bar, idx) => {
                const isLast = idx === barRects.length - 1;
                const isHovered = hoverIdx === idx;
                const idleOpacity = isLast
                  ? 0.95
                  : 0.3 + (idx / Math.max(1, barRects.length - 2)) * 0.28;
                const opacity =
                  hoverIdx === null ? idleOpacity : isHovered ? 1 : 0.22;
                return (
                  <g key={idx}>
                    <rect
                      x={bar.x.toFixed(2)}
                      y={0}
                      width={bar.w.toFixed(2)}
                      height={28}
                      rx={2.5}
                      fill="rgba(255,255,255,0.045)"
                    />
                    <rect
                      x={bar.x.toFixed(2)}
                      y={bar.y.toFixed(2)}
                      width={bar.w.toFixed(2)}
                      height={bar.h.toFixed(2)}
                      rx={2.5}
                      fill={sparkStroke}
                      fillOpacity={opacity}
                      className="transition-[fill-opacity] duration-150"
                    />
                  </g>
                );
              })}
            </svg>
          )}

          {sparkCoords && activePt && (
            <svg
              viewBox="0 0 112 30"
              onMouseMove={handleSparkMove}
              onMouseLeave={() => setHoverIdx(null)}
              onClick={(e) => {
                if (hoverIdx !== null) e.stopPropagation();
              }}
              className="h-5 w-[64px] shrink-0 cursor-crosshair overflow-visible"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={sparkStroke} stopOpacity={0.22} />
                  <stop offset="100%" stopColor={sparkStroke} stopOpacity={0} />
                </linearGradient>
              </defs>
              <path d={sparkCoords.area} fill={`url(#${gradId})`} />
              <path
                d={sparkCoords.line}
                fill="none"
                stroke={sparkStroke}
                strokeWidth={1.75}
                strokeLinecap="round"
                className="animate-spark-draw"
              />
              {hoverIdx !== null && (
                <line
                  x1={activePt.x}
                  x2={activePt.x}
                  y1={0}
                  y2={30}
                  stroke="rgba(255,255,255,0.2)"
                  strokeWidth={1}
                  strokeDasharray="2 2"
                />
              )}
              <circle
                cx={activePt.x}
                cy={activePt.y}
                r={hoverIdx !== null ? 6 : 5}
                fill={sparkStroke}
                fillOpacity={hoverIdx !== null ? 0.28 : 0.18}
                className="transition-all duration-150 group-hover:fill-opacity-35"
              />
              <circle
                cx={activePt.x}
                cy={activePt.y}
                r={hoverIdx !== null ? 2.8 : 2.5}
                fill={sparkStroke}
              />
            </svg>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
