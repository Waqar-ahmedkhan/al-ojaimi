"use client";
import React, { useState } from "react";
import { useRole } from "@/context/RoleContext";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { fmtIndex, fmtPct, fmtSAR } from "@/lib/evm";
import { cn } from "@/lib/utils";

const FRIENDLY_NAMES: Record<string, string> = {
  "4400022064": "13.8kV Circuit Breakers",
  "4400022580": "Khaldiyah 3 Substation",
  "4400022640": "Jubail 08 Substation",
  "400044092": "Avenue R-5 Substation",
  "4400021356": "GOSP Underground Cable",
  "4400021719": "Uthmaniyah OHTL Link",
};

export function ExportShareModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { activeProject, activeProjectId } = useRole();
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [downloadedId, setDownloadedId] = useState<string | null>(null);

  const cnNo = activeProject?.contractNo || activeProjectId || "4400022064";
  const projectLabel =
    FRIENDLY_NAMES[cnNo] || activeProject?.name || `CN ${cnNo}`;
  const pmShort = (activeProject?.pmName || "Assigned PM")
    .replace(/^(Eng\.?|Dr\.?|Mr\.?)\s+/i, "")
    .trim();
  const cutOff = activeProject?.dataDate || "—";
  const progress = fmtPct(activeProject?.overallProgressPct ?? 0, 1);
  const spi = fmtIndex(activeProject?.spi ?? 1);
  const budget = fmtSAR(activeProject?.budgetBac ?? 0, true);
  const delayLine =
    (activeProject?.floatTotal ?? 0) < 0
      ? `${Math.abs(activeProject?.floatTotal ?? 0)}d behind (${Math.abs(activeProject?.floatJustified ?? 0)}d EOT / ${Math.abs(activeProject?.floatNotJustified ?? 0)}d recovery)`
      : "On schedule";

  const briefText = [
    `Al-Ojaimi DMM-Branch — Executive Status Brief`,
    `Project: ${projectLabel} (CN ${cnNo})`,
    `Manager: ${pmShort} | Cut-Off: ${cutOff}`,
    `Progress: ${progress} | SPI: ${spi}`,
    `Budget (BAC): ${budget}`,
    `Schedule: ${delayLine}`,
  ].join("\n");

  const downloads = [
    {
      id: "activities-xlsx",
      title: "Full P6 Activities",
      sub: "WBS, dates & float",
      ext: ".XLSX",
      dot: "bg-[#34d399]",
      href: `/api/export?type=activities&format=xlsx&projectId=${encodeURIComponent(activeProjectId)}`,
    },
    {
      id: "portfolio-xlsx",
      title: "Portfolio Commercials",
      sub: "All 6 DMM contracts",
      ext: ".XLSX",
      dot: "bg-[#fafafa]",
      href: "/api/export?type=portfolio&format=xlsx",
    },
    {
      id: "critical-csv",
      title: "Critical Path (≤ 0d)",
      sub: "Delayed activities",
      ext: ".CSV",
      dot: "bg-[#fb7185]",
      href: `/api/export?type=critical&format=csv&projectId=${encodeURIComponent(activeProjectId)}`,
    },
    {
      id: "milestones-csv",
      title: "Key Milestones",
      sub: "TCC, PAC, FAC & FAT",
      ext: ".CSV",
      dot: "bg-[#fbbf24]",
      href: `/api/export?type=milestones&format=csv&projectId=${encodeURIComponent(activeProjectId)}`,
    },
  ];

  const handleCopyBrief = async () => {
    try {
      await navigator.clipboard.writeText(briefText);
      setCopiedBrief(true);
      setTimeout(() => setCopiedBrief(false), 1800);
    } catch {
      // Fallback ignored in restricted clipboard contexts
    }
  };

  const handleDownloadMark = (id: string) => {
    setDownloadedId(id);
    setTimeout(() => {
      setDownloadedId((cur) => (cur === id ? null : cur));
    }, 1600);
  };

  const mailtoHref = `mailto:?subject=${encodeURIComponent(
    `${projectLabel} (CN ${cnNo}) — Status Brief (${cutOff})`
  )}&body=${encodeURIComponent(briefText)}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        hideCloseButton
        aria-label="Export and Share"
        className="max-w-lg rounded-2xl border border-white/[0.1] bg-[#111113]/96 p-6 gap-5 backdrop-blur-2xl shadow-[0_32px_100px_-16px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.08)]"
      >
        <DialogTitle className="sr-only">Export and Share</DialogTitle>

        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <h2 className="text-base font-semibold tracking-tight text-[#fafafa]">
              Export &amp; Share
            </h2>
            <span className="rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 font-mono text-[10.5px] text-zinc-300 tabular-nums">
              CN {cnNo}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="rounded-md border border-white/[0.1] bg-white/[0.04] px-2 py-1 font-mono text-[10px] font-medium text-zinc-400 transition-colors hover:bg-white/[0.09] hover:text-white cursor-pointer"
          >
            ESC
          </button>
        </div>

        <div className="space-y-2.5">
          <div className="text-[11px] font-medium text-[#8e8e96]">
            Primavera P6 &amp; Commercial Files
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {downloads.map((d) => {
              const done = downloadedId === d.id;
              return (
                <a
                  key={d.id}
                  href={d.href}
                  onClick={() => handleDownloadMark(d.id)}
                  className={cn(
                    "group flex flex-col justify-between gap-2.5 rounded-2xl border p-3.5 transition-all duration-150 active:scale-[0.98]",
                    done
                      ? "border-emerald-400/30 bg-emerald-400/10"
                      : "border-white/[0.07] bg-white/[0.025] hover:border-white/[0.15] hover:bg-white/[0.055]"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-xs font-medium text-[#fafafa]">
                      <span className={cn("h-1.5 w-1.5 rounded-full", done ? "bg-[#34d399]" : d.dot)} />
                      <span className="truncate">{done ? "Downloading ✓" : d.title}</span>
                    </span>
                    <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 font-mono text-[9.5px] text-zinc-300 shrink-0">
                      {d.ext}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#8e8e96]">{d.sub}</div>
                </a>
              );
            })}
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="text-[11px] font-medium text-[#8e8e96]">
            Executive Status Brief
          </div>
          <pre className="whitespace-pre-wrap rounded-2xl border border-white/[0.07] bg-[#09090b] p-3.5 font-mono text-[11px] leading-relaxed text-zinc-300 tabular-nums">
            {briefText}
          </pre>
          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <a
              href={mailtoHref}
              className="inline-flex h-9 items-center rounded-lg border border-white/[0.1] bg-white/[0.035] px-4 text-xs font-medium text-zinc-200 transition-all duration-150 hover:border-white/[0.2] hover:bg-white/[0.08] active:scale-[0.98]"
            >
              Share via Email
            </a>
            <button
              type="button"
              onClick={handleCopyBrief}
              className={cn(
                "inline-flex h-9 items-center rounded-lg px-4 text-xs font-semibold transition-all duration-150 active:scale-[0.98] cursor-pointer",
                copiedBrief
                  ? "bg-[#34d399] text-[#09090b]"
                  : "bg-[#fafafa] text-[#09090b] hover:bg-white"
              )}
            >
              {copiedBrief ? "Brief Copied ✓" : "Copy Executive Brief"}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
