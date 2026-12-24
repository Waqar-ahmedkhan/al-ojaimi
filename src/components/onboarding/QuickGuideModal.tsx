"use client";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { useRole } from "@/context/RoleContext";
import { fetchProjectDetail } from "@/lib/projectCache";
import { cn } from "@/lib/utils";

interface TourConfigurePayload {
  expandRoom?: string | null;
  openSwitcher?: boolean;
  openMobileSidebar?: boolean;
  forceExpandSidebar?: boolean;
}

interface TourStepDef {
  id: string;
  highlightLabel: string;
  route: string;
  target?: string;
  targetSelector?: string;
  fallbackTarget?: string;
  includeMenuSelector?: string;
  cfg: TourConfigurePayload;
  title: string;
  summary: string;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
}

type CaretSide = "left" | "right" | "top" | "bottom" | "none";

interface PopoverLayout {
  isMobile: boolean;
  top?: number;
  left?: number;
  right?: number;
  bottom?: number;
  width: number;
  caretSide: CaretSide;
  caretOffset: number;
}

const TOUR_STORAGE_KEY = "pms_tour_v2_done";
const TOUR_ACTIVE_STEP_KEY = "pms_tour_active_step";
const AUTO_PLAY_MS = 4500;
const POPOVER_W = 420;
const POPOVER_EST_H = 246;
const POPOVER_GAP = 16;
const VIEWPORT_MARGIN = 16;

const PREFETCH_ROUTES = ["/", "/schedule", "/delivery", "/finance", "/updates?tab=upload"];

const TOUR_STEPS: TourStepDef[] = [
  {
    id: "contracts",
    highlightLabel: "Contract Switcher",
    route: "/",
    target: "project-switcher",
    includeMenuSelector: '[data-testid="project-switcher-menu"]',
    cfg: { expandRoom: null, openSwitcher: true, openMobileSidebar: true, forceExpandSidebar: true },
    title: "Switch or add any contract",
    summary:
      "Pick any of the 6 SEC contracts from this menu and every KPI, chart, and schedule table updates live. Click any contract row to preview its data instantly.",
  },
  {
    id: "kpis",
    highlightLabel: "Key Metrics",
    route: "/",
    target: "overview-kpis",
    fallbackTarget: "topbar-tools",
    cfg: { expandRoom: null, openSwitcher: false, openMobileSidebar: false },
    title: "Read live P6 health at a glance",
    summary:
      "Budget, earned work, schedule delay, and spend sit side by side with 8-month trend bars. Hover any mini-bar graph to scrub monthly values or click a card to drill in.",
  },
  {
    id: "pipeline",
    highlightLabel: "Delivery Pipeline",
    route: "/",
    targetSelector: '[data-testid="delivery-pipeline-flow"]',
    fallbackTarget: "topbar-tools",
    cfg: { expandRoom: null, openSwitcher: false, openMobileSidebar: false },
    title: "Track all 4 delivery stages",
    summary:
      "Follow Engineering, Materials & FAT, Construction, and Testing progress with each assigned owner. Hover any stage to reveal approvals, FAT readiness, and task counts.",
  },
  {
    id: "analytics",
    highlightLabel: "S-Curve & Completion",
    route: "/",
    targetSelector: '[data-testid="single-project-charts-grid"]',
    fallbackTarget: "topbar-tools",
    cfg: { expandRoom: null, openSwitcher: false, openMobileSidebar: false },
    title: "Compare plan vs. actuals live",
    summary:
      "Switch baselines, toggle Budget vs. Contract value, and compare monthly or weekly S-Curves. Hover the radial gauge or Done, Active, and Open rows to highlight tasks.",
  },
  {
    id: "schedule",
    highlightLabel: "Delay Breakdown",
    route: "/schedule",
    targetSelector: '[data-testid="chart-float-distribution"]',
    fallbackTarget: "topbar-tools",
    cfg: { expandRoom: "/schedule", openSwitcher: false, openMobileSidebar: false },
    title: "Diagnose & filter critical delays",
    summary:
      "See how Primavera P6 activities distribute across late, on-time, and completed buckets. Click any delay bar to isolate the exact bottleneck tasks in the table below.",
  },
  {
    id: "delivery",
    highlightLabel: "Work Done by Area",
    route: "/delivery",
    targetSelector: '[data-testid="dotted-phase-bars"]',
    fallbackTarget: "topbar-tools",
    cfg: { expandRoom: "/delivery", openSwitcher: false, openMobileSidebar: false },
    title: "Monitor site phases & leads",
    summary:
      "Compare actual vs. target completion across each WBS area with clear target markers. Scroll below to inspect deliverables, FAT status, or email project leads directly.",
  },
  {
    id: "finance",
    highlightLabel: "Budget Usage",
    route: "/finance",
    targetSelector: '[data-testid="segmented-budget-bar"]',
    fallbackTarget: "topbar-tools",
    cfg: { expandRoom: "/finance", openSwitcher: false, openMobileSidebar: false },
    title: "Reconcile budget, cash & ERP",
    summary:
      "Review Contract Value, earned progress, actual cost, and required payments in one place. Toggle Budget or Contract Value and hover segments to read exact SAR totals.",
  },
  {
    id: "updates",
    highlightLabel: "P6 & Excel Upload",
    route: "/updates?tab=upload",
    targetSelector: '[data-tour="upload-hub"] [role="tablist"][aria-label="Import Channels"]',
    fallbackTarget: "upload-hub",
    cfg: { expandRoom: "/updates", openSwitcher: false, openMobileSidebar: false },
    title: "Upload live P6 & Excel updates",
    summary:
      "Choose Primavera P6, Excel & CSV, or live connectors to bring in fresh progress files. Every chart across all contracts refreshes immediately after committing an import.",
  },
];

function getRoutePathname(route: string): string {
  const qIdx = route.indexOf("?");
  return qIdx === -1 ? route : route.slice(0, qIdx);
}

function findVisibleElement(selector: string): Element | null {
  const nodes = Array.from(document.querySelectorAll(selector));
  for (const el of nodes) {
    const r = el.getBoundingClientRect();
    if (r.width >= 24 && r.height >= 24) return el;
  }
  return null;
}

function measurePrimaryElement(stepDef: TourStepDef): Element | null {
  if (stepDef.targetSelector) {
    const bySel = findVisibleElement(stepDef.targetSelector);
    if (bySel) return bySel;
  }
  if (stepDef.target) {
    const byTour = findVisibleElement(`[data-tour="${stepDef.target}"]`);
    if (byTour) return byTour;
  }
  return null;
}

function measureRectFromElement(el: Element, includeMenuSelector?: string): SpotlightRect | null {
  const r1 = el.getBoundingClientRect();
  let top = r1.top;
  let left = r1.left;
  let right = r1.right;
  let bottom = r1.bottom;

  if (includeMenuSelector) {
    const menuEl = findVisibleElement(includeMenuSelector);
    if (menuEl) {
      const r2 = menuEl.getBoundingClientRect();
      top = Math.min(top, r2.top);
      left = Math.min(left, r2.left);
      right = Math.max(right, r2.right);
      bottom = Math.max(bottom, r2.bottom);
    }
  }

  const pad = 6;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const clampedTop = Math.max(6, top - pad);
  const clampedLeft = Math.max(6, left - pad);
  const clampedRight = Math.min(vw - 6, right + pad);
  const clampedBottom = Math.min(vh - 6, bottom + pad);

  if (clampedBottom - clampedTop < 24 || clampedRight - clampedLeft < 24) {
    return null;
  }

  return {
    top: clampedTop,
    left: clampedLeft,
    width: clampedRight - clampedLeft,
    height: clampedBottom - clampedTop,
    right: clampedRight,
    bottom: clampedBottom,
  };
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function computePopoverLayout(
  rect: SpotlightRect | null,
  vw: number,
  vh: number,
  cardH = POPOVER_EST_H
): PopoverLayout {
  if (vw < 768) {
    return {
      isMobile: true,
      bottom: 74,
      width: Math.min(400, vw - 24),
      caretSide: "none",
      caretOffset: 0,
    };
  }

  const cardW = Math.min(POPOVER_W, vw - VIEWPORT_MARGIN * 2);

  if (!rect) {
    return {
      isMobile: false,
      bottom: 24,
      right: 24,
      width: cardW,
      caretSide: "none",
      caretOffset: 0,
    };
  }

  const targetCx = rect.left + rect.width / 2;
  const targetCy = rect.top + rect.height / 2;

  // 1. Right (ideal for Step 1 Contract Switcher)
  if (rect.right + POPOVER_GAP + cardW <= vw - VIEWPORT_MARGIN) {
    const top = clamp(rect.top + 36, VIEWPORT_MARGIN, vh - cardH - VIEWPORT_MARGIN);
    const caretOffset = clamp(Math.min(targetCy, top + 84) - top, 28, cardH - 28);
    return {
      isMobile: false,
      left: rect.right + POPOVER_GAP,
      top,
      width: cardW,
      caretSide: "left",
      caretOffset,
    };
  }

  // 2. Below (ideal for KPIs, Pipeline, Phase bars, Budget bar, Upload hub)
  if (rect.bottom + POPOVER_GAP + cardH <= vh - VIEWPORT_MARGIN) {
    const left = clamp(targetCx - cardW / 2, VIEWPORT_MARGIN, vw - cardW - VIEWPORT_MARGIN);
    const caretOffset = clamp(targetCx - left, 28, cardW - 28);
    return {
      isMobile: false,
      top: rect.bottom + POPOVER_GAP,
      left,
      width: cardW,
      caretSide: "top",
      caretOffset,
    };
  }

  // 3. Above (ideal for lower sections like S-Curve & Delay chart)
  if (rect.top - POPOVER_GAP - cardH >= VIEWPORT_MARGIN) {
    const left = clamp(targetCx - cardW / 2, VIEWPORT_MARGIN, vw - cardW - VIEWPORT_MARGIN);
    const caretOffset = clamp(targetCx - left, 28, cardW - 28);
    return {
      isMobile: false,
      top: Math.max(VIEWPORT_MARGIN, rect.top - POPOVER_GAP - cardH),
      left,
      width: cardW,
      caretSide: "bottom",
      caretOffset,
    };
  }

  // 4. Left
  if (rect.left - POPOVER_GAP - cardW >= VIEWPORT_MARGIN) {
    const top = clamp(targetCy - cardH / 2, VIEWPORT_MARGIN, vh - cardH - VIEWPORT_MARGIN);
    const caretOffset = clamp(targetCy - top, 28, cardH - 28);
    return {
      isMobile: false,
      left: rect.left - POPOVER_GAP - cardW,
      top,
      width: cardW,
      caretSide: "right",
      caretOffset,
    };
  }

  // 5. Fallback bottom-right corner
  return {
    isMobile: false,
    bottom: 24,
    right: 24,
    width: cardW,
    caretSide: "none",
    caretOffset: 0,
  };
}

export function QuickGuideModal({
  open,
  onOpenChange,
  onOpenCommandPalette,
  onConfigureStep,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onOpenCommandPalette: () => void;
  onConfigureStep?: (cfg: TourConfigurePayload) => void;
}) {
  void onOpenCommandPalette;
  const router = useRouter();
  const pathname = usePathname();
  const { activeProjectId, refreshKey } = useRole();
  const [step, setStep] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);
  const [rect, setRect] = useState<SpotlightRect | null>(null);
  const [viewport, setViewport] = useState({ vw: 1440, vh: 900 });
  const [popoverHeight, setPopoverHeight] = useState(POPOVER_EST_H);
  const popoverRef = useRef<HTMLDivElement>(null);
  const lastRoutePathRef = useRef<string | null>(null);

  const current = TOUR_STEPS[step];
  const isLast = step === TOUR_STEPS.length - 1;

  const finishTour = useCallback(
    (returnHome = false) => {
      try {
        localStorage.setItem(TOUR_STORAGE_KEY, "1");
        sessionStorage.removeItem(TOUR_ACTIVE_STEP_KEY);
      } catch {
        // Ignore storage errors in restricted contexts
      }
      setAutoPlay(false);
      setStep(0);
      setRect(null);
      lastRoutePathRef.current = null;
      onConfigureStep?.({ expandRoom: null, openSwitcher: false, openMobileSidebar: false });
      onOpenChange(false);
      if (returnHome && pathname !== "/") {
        router.push("/");
      }
    },
    [onConfigureStep, onOpenChange, pathname, router]
  );

  // Auto-launch once for first-time human visitors, and resume mid-tour if dev reload occurs
  useEffect(() => {
    if (typeof window === "undefined") return;
    const forceTour = window.location.search.includes("tour=1");
    let seen = false;
    let savedStep: number | null = null;
    try {
      seen = Boolean(localStorage.getItem(TOUR_STORAGE_KEY));
      const raw = sessionStorage.getItem(TOUR_ACTIVE_STEP_KEY);
      if (raw !== null) {
        const parsed = Number(raw);
        if (Number.isInteger(parsed) && parsed >= 0 && parsed < TOUR_STEPS.length) {
          savedStep = parsed;
        }
      }
    } catch {
      seen = false;
    }

    if (savedStep !== null && !seen && (!navigator.webdriver || forceTour)) {
      const tResume = window.setTimeout(() => {
        setStep(savedStep!);
        onOpenChange(true);
      }, 0);
      return () => window.clearTimeout(tResume);
    }

    if (!forceTour && (seen || navigator.webdriver)) return;
    const t = window.setTimeout(() => {
      setStep(0);
      onOpenChange(true);
    }, 380);
    return () => window.clearTimeout(t);
  }, [onOpenChange]);

  // Persist current step so an unexpected reload resumes smoothly
  useEffect(() => {
    if (!open) return;
    try {
      sessionStorage.setItem(TOUR_ACTIVE_STEP_KEY, String(step));
    } catch {
      // Ignore storage errors
    }
  }, [open, step]);

  // Prefetch all tour routes & warm project detail cache as soon as tour opens
  useEffect(() => {
    if (!open) return;
    for (const r of PREFETCH_ROUTES) {
      router.prefetch(r);
    }
    void fetchProjectDetail(activeProjectId || "4400022064", refreshKey);
  }, [open, router, activeProjectId, refreshKey]);

  // Smooth, flicker-free spotlight tracking (no fallback teleport while route loads)
  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    let rafId: number | null = null;
    let didScrollToTarget = false;
    let observedEl: Element | null = null;
    let resizeObs: ResizeObserver | null = null;
    let safetyTimer: number | null = null;

    const targetPathname = getRoutePathname(current.route);
    const curLoc = `${window.location.pathname}${window.location.search}`;
    const routeChanging = window.location.pathname !== targetPathname;

    if (routeChanging || curLoc !== current.route) {
      if (lastRoutePathRef.current !== targetPathname) {
        window.scrollTo({ top: 0, behavior: "instant" });
      }
      router.push(current.route);
    }
    lastRoutePathRef.current = targetPathname;

    // Immediately configure sidebar rooms cleanly without competing with pathname resets
    onConfigureStep?.(current.cfg);

    const updateViewport = () => {
      setViewport({ vw: window.innerWidth, vh: window.innerHeight });
    };
    updateViewport();

    const attachResizeObserver = (el: Element) => {
      if (observedEl === el || typeof ResizeObserver === "undefined") return;
      resizeObs?.disconnect();
      observedEl = el;
      resizeObs = new ResizeObserver(() => scheduleMeasure());
      resizeObs.observe(el);
    };

    const measureNow = (allowFallback = false) => {
      if (cancelled) return;
      if (window.location.pathname !== targetPathname) return;

      const primary = measurePrimaryElement(current);
      if (primary) {
        if (safetyTimer !== null) {
          window.clearTimeout(safetyTimer);
          safetyTimer = null;
        }
        attachResizeObserver(primary);
        if (!didScrollToTarget) {
          const r = primary.getBoundingClientRect();
          if (r.bottom > window.innerHeight - 32 || r.top < 56) {
            didScrollToTarget = true;
            primary.scrollIntoView({ behavior: "smooth", block: "nearest" });
          }
        }
        const nextRect = measureRectFromElement(primary, current.includeMenuSelector);
        if (nextRect) {
          setRect((prev) => {
            if (
              prev &&
              Math.abs(prev.top - nextRect.top) < 1 &&
              Math.abs(prev.left - nextRect.left) < 1 &&
              Math.abs(prev.width - nextRect.width) < 1 &&
              Math.abs(prev.height - nextRect.height) < 1
            ) {
              return prev;
            }
            return nextRect;
          });
        }
        return;
      }

      if (allowFallback && current.fallbackTarget) {
        const fb = findVisibleElement(`[data-tour="${current.fallbackTarget}"]`);
        if (fb) {
          const fbRect = measureRectFromElement(fb);
          if (fbRect) setRect(fbRect);
        }
      }
    };

    const scheduleMeasure = () => {
      if (cancelled || rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        measureNow(false);
      });
    };

    // Initial pass for cached/same-route elements
    scheduleMeasure();

    // Observe DOM mounts (e.g., route page rendering or switcher menu opening)
    const mutationObs = new MutationObserver(() => {
      if (window.location.pathname === targetPathname) {
        scheduleMeasure();
      }
    });
    mutationObs.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "style", "data-tour", "data-testid"],
    });

    // Safety fallback only if the primary target genuinely does not exist (e.g., empty project)
    safetyTimer = window.setTimeout(() => {
      if (!cancelled) measureNow(true);
    }, 2400);

    const onResize = () => {
      updateViewport();
      scheduleMeasure();
    };

    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", scheduleMeasure, true);

    return () => {
      cancelled = true;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (safetyTimer !== null) window.clearTimeout(safetyTimer);
      mutationObs.disconnect();
      resizeObs?.disconnect();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", scheduleMeasure, true);
    };
  }, [open, current, router, onConfigureStep]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        finishTour(false);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        if (isLast) finishTour(true);
        else setStep((s) => Math.min(TOUR_STEPS.length - 1, s + 1));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setStep((s) => Math.max(0, s - 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, isLast, finishTour]);

  useEffect(() => {
    if (!open || !autoPlay) return;
    const timer = window.setTimeout(() => {
      if (isLast) finishTour(true);
      else setStep((s) => s + 1);
    }, AUTO_PLAY_MS);
    return () => window.clearTimeout(timer);
  }, [open, autoPlay, step, isLast, finishTour]);

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      const h = popoverRef.current?.offsetHeight;
      if (h && h > 100 && Math.abs(h - popoverHeight) > 2) {
        setPopoverHeight(h);
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open, step, popoverHeight]);

  if (!open || typeof document === "undefined") return null;

  const progressPct = ((step + 1) / TOUR_STEPS.length) * 100;
  const stepNum = String(step + 1).padStart(2, "0");
  const totalNum = String(TOUR_STEPS.length).padStart(2, "0");
  const layout = computePopoverLayout(rect, viewport.vw, viewport.vh, popoverHeight);

  const popoverStyle: React.CSSProperties = layout.isMobile
    ? {
        width: layout.width,
        bottom: layout.bottom,
      }
    : {
        width: layout.width,
        ...(layout.top !== undefined ? { top: layout.top } : {}),
        ...(layout.left !== undefined ? { left: layout.left } : {}),
        ...(layout.right !== undefined ? { right: layout.right } : {}),
        ...(layout.bottom !== undefined ? { bottom: layout.bottom } : {}),
      };

  const caretStyle: React.CSSProperties | null =
    layout.caretSide === "left"
      ? { left: -7, top: layout.caretOffset - 7 }
      : layout.caretSide === "right"
        ? { right: -7, top: layout.caretOffset - 7 }
        : layout.caretSide === "top"
          ? { top: -7, left: layout.caretOffset - 7 }
          : layout.caretSide === "bottom"
            ? { bottom: -7, left: layout.caretOffset - 7 }
            : null;

  return createPortal(
    <>
      {/* 4 non-blocking dimming panels around the target cutout */}
      {rect ? (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-x-0 top-0 z-[75] bg-black/55 backdrop-blur-[1px] transition-all duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ height: rect.top }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-x-0 bottom-0 z-[75] bg-black/55 backdrop-blur-[1px] transition-all duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ top: rect.bottom }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed left-0 z-[75] bg-black/55 backdrop-blur-[1px] transition-all duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ top: rect.top, width: rect.left, height: rect.height }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed right-0 z-[75] bg-black/55 backdrop-blur-[1px] transition-all duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ top: rect.top, left: rect.right, height: rect.height }}
          />

          {/* Crisp luminous white focus frame + floating high-contrast badge */}
          <div
            aria-hidden="true"
            className="pointer-events-none fixed z-[80] rounded-2xl border-2 border-white/95 transition-all duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              top: rect.top,
              left: rect.left,
              width: rect.width,
              height: rect.height,
              boxShadow:
                "0 0 0 4px rgba(255, 255, 255, 0.16), 0 0 42px rgba(255, 255, 255, 0.22)",
            }}
          >
            <div
              data-tour-highlight-badge
              style={rect.top > 32 ? { top: -13, left: 12 } : { bottom: -13, left: 12 }}
              className="absolute inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#fafafa] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#09090b] shadow-lg"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-status-pulse" />
              <span>
                {stepNum} · {current.highlightLabel}
              </span>
            </div>
          </div>
        </>
      ) : null}

      {/* Bigger, longer, high-contrast Apple-style alabaster single-slide popover */}
      <div
        ref={popoverRef}
        data-tour-dock
        style={popoverStyle}
        className={cn(
          "pointer-events-auto fixed z-[90] transition-[top,left,opacity] duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)]",
          layout.isMobile && "inset-x-3 mx-auto"
        )}
      >
        {caretStyle && (
          <div
            aria-hidden="true"
            style={caretStyle}
            className="pointer-events-none absolute z-0 h-3.5 w-3.5 rotate-45 rounded-[2px] border border-black/[0.1] bg-[#f7f7f8]"
          />
        )}

        <div
          role="dialog"
          aria-modal="false"
          aria-label="Interactive Product Tour"
          className="relative z-10 overflow-hidden rounded-2xl border border-black/[0.12] bg-[#f7f7f8]/98 text-[#09090b] shadow-[0_28px_68px_rgba(0,0,0,0.68),inset_0_0_0_1px_rgba(255,255,255,0.65)] backdrop-blur-2xl animate-modal-in"
        >
          {/* Top hairline progress bar */}
          <div className="h-[2.5px] w-full overflow-hidden bg-black/[0.08]">
            {autoPlay ? (
              <div
                key={`${step}-auto`}
                className="h-full w-full bg-[#09090b] animate-tour-progress"
              />
            ) : (
              <div
                className="h-full bg-[#09090b] transition-[width] duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{ width: `${progressPct}%` }}
              />
            )}
          </div>

          {/* High-contrast header */}
          <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-2">
            <span className="inline-flex min-w-0 items-center gap-2 font-mono text-[12px] font-semibold text-[#18181b] tabular-nums">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600" />
              <span className="truncate">
                {stepNum} / {totalNum} · {current.highlightLabel}
              </span>
            </span>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                aria-pressed={autoPlay}
                onClick={() => setAutoPlay((v) => !v)}
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[12px] font-medium transition-colors cursor-pointer",
                  autoPlay
                    ? "bg-[#09090b] text-[#fafafa]"
                    : "text-[#27272a] hover:bg-black/[0.06] hover:text-[#09090b]"
                )}
              >
                <svg viewBox="0 0 12 12" className="h-2.5 w-2.5 fill-current" aria-hidden="true">
                  {autoPlay ? (
                    <>
                      <rect x="2.5" y="2" width="2.4" height="8" rx="0.5" />
                      <rect x="7.1" y="2" width="2.4" height="8" rx="0.5" />
                    </>
                  ) : (
                    <path d="M2.5 1.75v8.5L10 6 2.5 1.75Z" />
                  )}
                </svg>
                <span>{autoPlay ? "Pause" : "Auto"}</span>
              </button>
              <button
                type="button"
                aria-label="Skip tour"
                title="Skip tour (Esc)"
                onClick={() => finishTour(false)}
                className="inline-flex h-7 items-center rounded-md px-2.5 text-[12px] font-medium text-[#3f3f46] transition-colors hover:bg-black/[0.06] hover:text-[#09090b] cursor-pointer"
              >
                Skip
              </button>
            </div>
          </div>

          {/* Spacious, crisp single-slide body */}
          <div key={current.id} className="px-5 pb-4 animate-fade-in">
            <h2 className="text-[17px] font-semibold leading-snug tracking-[-0.02em] text-[#09090b]">
              {current.title}
            </h2>
            <p className="mt-1.5 text-[14px] leading-[1.55] text-[#27272a]">
              {current.summary}
            </p>
          </div>

          {/* Clear progress dots & generous pill actions */}
          <div className="flex items-center justify-between gap-3 border-t border-black/[0.07] px-5 py-3">
            <div className="flex items-center gap-1.5" aria-label="Tour progress">
              {TOUR_STEPS.map((s, idx) => {
                const isActive = idx === step;
                const isPast = idx < step;
                return (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={`Go to step ${idx + 1}: ${s.highlightLabel}`}
                    aria-current={isActive ? "step" : undefined}
                    onClick={() => setStep(idx)}
                    className={cn(
                      "h-2 rounded-full transition-all duration-200 cursor-pointer",
                      isActive
                        ? "w-6 bg-[#09090b]"
                        : isPast
                          ? "w-2 bg-black/40 hover:bg-black/60"
                          : "w-2 bg-black/15 hover:bg-black/35"
                    )}
                  />
                );
              })}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {step > 0 && (
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.max(0, s - 1))}
                  className="inline-flex h-8 items-center rounded-full px-3 text-[13px] font-semibold text-[#27272a] transition-colors hover:bg-black/[0.06] hover:text-[#09090b] cursor-pointer"
                >
                  Back
                </button>
              )}
              <button
                type="button"
                onClick={() => (isLast ? finishTour(true) : setStep((s) => s + 1))}
                className="inline-flex h-8 items-center rounded-full bg-[#09090b] px-4 text-[13px] font-semibold text-[#fafafa] transition-colors hover:bg-[#18181b] active:scale-[0.98] cursor-pointer"
              >
                {isLast ? "Finish" : "Next →"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>,
    document.body
  );
}
