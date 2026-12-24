"use client";
import React, { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CollapsibleSection } from "@/components/ui/CollapsibleSection";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ProgramBadge, RagBadge } from "@/components/ui/Badges";
import { fmtIndex, fmtPct, fmtSAR } from "@/lib/evm";
import type { ProjectDto } from "@/types/pms";

export default function ReportsPage() {
  const [projects, setProjects] = useState<ProjectDto[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("ALL");

  useEffect(() => {
    fetch("/api/projects")
      .then((r) => (r.ok ? r.json() : []))
      .then(setProjects);
  }, []);

  const scopedProjects =
    selectedProjectId === "ALL" ? projects : projects.filter((p) => p.id === selectedProjectId);

  const exportUrl = (type: string, format: "xlsx" | "csv") => {
    const pid = selectedProjectId !== "ALL" ? `&projectId=${selectedProjectId}` : "";
    return `/api/export?type=${type}&format=${format}${pid}`;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-end gap-2 no-print">
        <Select value={selectedProjectId} onValueChange={setSelectedProjectId}>
          <SelectTrigger className="h-8 w-[240px] text-xs" aria-label="Scope Project">
            <SelectValue placeholder="All Portfolio Projects" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Portfolio Projects</SelectItem>
            {projects.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.name} ({p.contractNo})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button size="sm" onClick={() => window.print()}>
          Print / Export PDF
        </Button>
      </div>

      {/* Export Actions Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4 no-print">
        {[
          {
            title: "Portfolio Status Report",
            desc: "DMM-Branch financial & float summary across all active contracts",
            type: "portfolio",
            dot: "bg-[#fafafa]",
          },
          {
            title: "Critical Path Activities",
            desc: "Filtered P6 activities with Total Float <= 0 days",
            type: "critical",
            dot: "bg-[#fb7185]",
          },
          {
            title: "Key Milestones (TCC/PAC/FAC)",
            desc: "Contractual and FAT milestones with baseline vs. forecast dates",
            type: "milestones",
            dot: "bg-[#fbbf24]",
          },
          {
            title: "Risks & Delay Register",
            desc: "Active risk log and automated SPI < 1 delay alerts",
            type: "risks",
            dot: "bg-[#34d399]",
          },
        ].map((card) => (
          <Card key={card.type} className="transition-colors hover:border-white/[0.14]">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm">
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${card.dot}`} />
                <span>{card.title}</span>
              </CardTitle>
              <CardDescription>{card.desc}</CardDescription>
            </CardHeader>
            <CardContent className="flex gap-2">
              <Button size="sm" variant="outline" className="flex-1" asChild>
                <a href={exportUrl(card.type, "xlsx")}>
                  Excel (.xlsx)
                </a>
              </Button>
              <Button size="sm" variant="ghost" className="flex-1" asChild>
                <a href={exportUrl(card.type, "csv")}>CSV</a>
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Printable Executive Summary Sheet */}
      <CollapsibleSection
        storageKey="reports-summary"
        title="Mohammed Al-Ojaimi Group — DMM-Branch Executive Status Summary"
        summary={`${scopedProjects.length} contracts · SAR`}
        headerRight={<span className="font-mono text-xs text-muted-foreground">Currency: SAR</span>}
      >
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Contract No.</TableHead>
                <TableHead>Project Name</TableHead>
                <TableHead>Program</TableHead>
                <TableHead>RAG</TableHead>
                <TableHead className="text-right">Value</TableHead>
                <TableHead className="text-right">Budget (BAC)</TableHead>
                <TableHead className="text-right">Actual Cost</TableHead>
                <TableHead className="text-right">Progress %</TableHead>
                <TableHead className="text-right">SPI / CPI</TableHead>
                <TableHead className="text-right">Float</TableHead>
                <TableHead>TCC / FAC</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {scopedProjects.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-mono text-xs">{p.contractNo}</TableCell>
                  <TableCell className="font-medium">{p.name}</TableCell>
                  <TableCell><ProgramBadge code={p.program?.code || "S/S"} /></TableCell>
                  <TableCell><RagBadge status={p.statusRag} /></TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums">{fmtSAR(p.projectValue, true)}</TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums">{fmtSAR(p.budgetBac, true)}</TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums">{fmtSAR(p.actualCost, true)}</TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums">{fmtPct(p.overallProgressPct, 2)}</TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums">{fmtIndex(p.spi)} / {fmtIndex(p.cpi)}</TableCell>
                  <TableCell className="text-right font-mono text-xs text-red-600 tabular-nums">{p.floatTotal}d</TableCell>
                  <TableCell className="font-mono text-xs tabular-nums">{p.tccDate || "—"} / {p.facDate || "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CollapsibleSection>
    </div>
  );
}
