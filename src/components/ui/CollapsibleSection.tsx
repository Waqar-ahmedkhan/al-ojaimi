"use client";
import React, { useEffect, useState } from "react";
import { ChevronUp } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface CollapsibleSectionProps {
  storageKey: string;
  title: React.ReactNode;
  titleLabel?: string;
  summary?: React.ReactNode;
  badge?: React.ReactNode;
  headerRight?: React.ReactNode;
  defaultOpen?: boolean;
  variant?: "card" | "group";
  bodyClassName?: string;
  headerClassName?: string;
  className?: string;
  testId?: string;
  tourId?: string;
  children: React.ReactNode;
}

export function CollapsibleSection({
  storageKey,
  title,
  titleLabel,
  summary,
  badge,
  headerRight,
  defaultOpen = true,
  variant = "card",
  bodyClassName,
  headerClassName,
  className,
  testId,
  tourId,
  children,
}: CollapsibleSectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  const labelText = titleLabel || (typeof title === "string" ? title : storageKey);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const raf = window.requestAnimationFrame(() => {
      if (!navigator.webdriver) {
        try {
          const saved = localStorage.getItem(`pms_collapsed_v1:${storageKey}`);
          if (saved === "1") setOpen(false);
          else if (saved === "0") setOpen(true);
        } catch {
          // Ignore storage access errors
        }
      }
    });

    const onToggleAll = (e: Event) => {
      const detail = (e as CustomEvent<{ open: boolean }>).detail;
      if (typeof detail?.open === "boolean") {
        setOpen(detail.open);
        try {
          localStorage.setItem(`pms_collapsed_v1:${storageKey}`, detail.open ? "0" : "1");
        } catch {
          // Ignore storage errors
        }
      }
    };

    window.addEventListener("pms:toggle-all-sections", onToggleAll);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("pms:toggle-all-sections", onToggleAll);
    };
  }, [storageKey]);

  const toggle = () => {
    setOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(`pms_collapsed_v1:${storageKey}`, next ? "0" : "1");
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  if (variant === "group") {
    return (
      <section data-testid={testId} data-tour={tourId} className={cn("space-y-2", className)}>
        {open ? (
          <div className="flex items-center justify-between gap-2 px-0.5">
            <div className="flex min-w-0 items-center gap-2">
              <span className="truncate text-xs font-medium text-[#8e8e96]">{title}</span>
              {badge}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {headerRight}
              <button
                type="button"
                aria-expanded={open}
                aria-label={`Minimize ${labelText}`}
                title={`Minimize ${labelText}`}
                onClick={toggle}
                className="inline-flex h-5 w-5 items-center justify-center rounded text-zinc-500/75 transition-all duration-200 hover:bg-white/[0.06] hover:text-zinc-200 active:scale-90 cursor-pointer"
              >
                <ChevronUp className="h-3.5 w-3.5 transition-transform duration-200" strokeWidth={1.75} />
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            aria-expanded={open}
            aria-label={`Expand ${labelText}`}
            onClick={toggle}
            className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#111113] px-4 py-2.5 text-left transition-colors hover:border-white/[0.14] hover:bg-[#151518] cursor-pointer"
          >
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-[13px] font-semibold text-[#fafafa]">{title}</span>
              {badge}
              {summary && (
                <span className="truncate font-mono text-[11px] text-[#8e8e96] tabular-nums">
                  {summary}
                </span>
              )}
            </div>
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-zinc-500/75">
              <ChevronUp className="h-3.5 w-3.5 -rotate-90 transition-transform duration-200" strokeWidth={1.75} />
            </span>
          </button>
        )}

        <div
          className={cn(
            "grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]",
            open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0 pointer-events-none"
          )}
        >
          <div className="overflow-hidden">{children}</div>
        </div>
      </section>
    );
  }

  return (
    <Card data-testid={testId} data-tour={tourId} className={cn("group/section overflow-hidden", className)}>
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-2.5 px-5 transition-[padding] duration-200",
          open ? "min-h-[52px] border-b border-white/[0.06] py-2" : "min-h-[42px] py-2 hover:bg-white/[0.015]",
          headerClassName
        )}
      >
        {open ? (
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <div className="truncate text-[13.5px] font-semibold tracking-tight text-[#fafafa]">
              {title}
            </div>
            {badge}
          </div>
        ) : (
          <button
            type="button"
            onClick={toggle}
            className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5 text-left cursor-pointer"
          >
            <span className="truncate text-[13px] font-semibold tracking-tight text-[#fafafa]">
              {title}
            </span>
            {badge}
            {summary && (
              <span className="truncate rounded-md border border-white/[0.07] bg-white/[0.03] px-2 py-0.5 font-mono text-[10.5px] text-[#8e8e96] tabular-nums">
                {summary}
              </span>
            )}
          </button>
        )}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {open && headerRight}
          <button
            type="button"
            aria-expanded={open}
            aria-label={open ? `Minimize ${labelText}` : `Expand ${labelText}`}
            title={open ? `Minimize ${labelText}` : `Expand ${labelText}`}
            onClick={toggle}
            className="inline-flex h-5 w-5 items-center justify-center rounded text-zinc-500/75 transition-all duration-200 group-hover/section:text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-200 active:scale-90 cursor-pointer"
          >
            <ChevronUp
              className={cn(
                "h-3.5 w-3.5 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]",
                !open && "-rotate-90"
              )}
              strokeWidth={1.75}
            />
          </button>
        </div>
      </div>

      <div
        className={cn(
          "grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]",
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0 pointer-events-none"
        )}
      >
        <div className={cn("overflow-hidden", bodyClassName)}>{children}</div>
      </div>
    </Card>
  );
}
