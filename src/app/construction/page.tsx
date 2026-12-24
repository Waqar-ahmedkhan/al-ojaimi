"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ProgramBadge, RagBadge } from "@/components/ui/Badges";
import { fmtPct } from "@/lib/evm";
import type { ProjectDto } from "@/types/pms";

export default function ConstructionPage() {
  const [projects, setProjects] = useState<ProjectDto[]>([]);

  useEffect(() => {
    fetch("/api/projects")
      .then((r) => (r.ok ? r.json() : []))
      .then(setProjects);
  }, []);

  const chartData = projects.map((p) => ({
    name: p.name.length > 12 ? `${p.name.slice(0, 12)}…` : p.name,
    "Construction %": Number(p.constPct.toFixed(1)),
    "Overall %": Number(p.overallProgressPct.toFixed(1)),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Construction &amp; Site Execution</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Civil works, GIS hall erection, cable trenching, and site installation progress across projects
        </p>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle>Construction Progress by Project</CardTitle>
          <CardDescription>Site construction &amp; installation % compared against overall project progress</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-[280px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "var(--chart-tick)" }} />
                <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11, fill: "var(--chart-tick)" }} width={42} />
                <Tooltip formatter={(v) => `${Number(v ?? 0).toFixed(1)}%`} contentStyle={{ borderRadius: 8, backgroundColor: "var(--tooltip-bg)", border: "1px solid var(--tooltip-border)", color: "var(--tooltip-text)", fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Construction %" fill="#0b66db" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Overall %" fill="#0f9d6c" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Contract No.</TableHead>
                <TableHead>Project</TableHead>
                <TableHead>Program</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Engineering %</TableHead>
                <TableHead>Procurement %</TableHead>
                <TableHead>Construction %</TableHead>
                <TableHead>Total Float</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {projects.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-mono text-xs">{p.contractNo}</TableCell>
                  <TableCell>
                    <Link href={`/projects/${p.id}`} className="font-medium text-primary hover:underline">
                      {p.name}
                    </Link>
                  </TableCell>
                  <TableCell><ProgramBadge code={p.program?.code || "S/S"} /></TableCell>
                  <TableCell><RagBadge status={p.statusRag} /></TableCell>
                  <TableCell className="font-mono text-xs tabular-nums">{fmtPct(p.engPct, 1)}</TableCell>
                  <TableCell className="font-mono text-xs tabular-nums">{fmtPct(p.procPct, 1)}</TableCell>
                  <TableCell className="min-w-[160px]">
                    <div className="flex items-center gap-2">
                      <Progress value={p.constPct} className="w-24" />
                      <span className="font-mono text-xs tabular-nums">{fmtPct(p.constPct, 1)}</span>
                    </div>
                  </TableCell>
                  <TableCell className={`font-mono text-xs tabular-nums ${p.floatTotal < 0 ? "text-red-600" : "text-emerald-700"}`}>
                    {p.floatTotal}d
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
