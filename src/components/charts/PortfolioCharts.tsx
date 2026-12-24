"use client";
import React from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import type { ProjectDto } from "@/types/pms";
import { fmtSAR } from "@/lib/evm";

const PIE_COLORS = ["#0b66db", "#0f9d6c", "#d97706", "#6d28d9", "#dc2626", "#0891b2"];

const TOOLTIP_STYLE = {
  borderRadius: 8,
  backgroundColor: "var(--tooltip-bg)",
  border: "1px solid var(--tooltip-border)",
  color: "var(--tooltip-text)",
  fontSize: 12,
};

function shortMillions(v: number) {
  return `${(v / 1e6).toFixed(0)}M`;
}

export function PortfolioCharts({ projects }: { projects: ProjectDto[] }) {
  const active = projects.filter((p) => !p.archivedAt);

  const valueBudgetData = active.map((p) => ({
    name: p.name.length > 12 ? `${p.name.slice(0, 12)}…` : p.name,
    Value: Math.round(p.projectValue),
    Budget: Math.round(p.budgetBac),
  }));

  const progressCostData = active.map((p) => {
    const actualCostPct = p.budgetBac > 0 ? (p.actualCost / p.budgetBac) * 100 : 0;
    return {
      name: p.name.length > 12 ? `${p.name.slice(0, 12)}…` : p.name,
      "Actual Cost %": Number(actualCostPct.toFixed(2)),
      "Overall Progress %": Number(p.overallProgressPct.toFixed(2)),
    };
  });

  const floatData = active.map((p) => ({
    name: p.name.length > 12 ? `${p.name.slice(0, 12)}…` : p.name,
    Justified: p.floatJustified,
    "Not Justified": p.floatNotJustified,
    "Total Float": p.floatTotal,
  }));

  const paymentsData = active
    .filter((p) => p.requiredPayments > 0)
    .map((p) => ({
      name: p.name,
      value: Math.round(p.requiredPayments),
    }));

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle>Project Value vs. Budget (BAC)</CardTitle>
          <CardDescription>Contract schedule value against internal budget (SAR)</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-[260px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={valueBudgetData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "var(--chart-tick)" }} />
                <YAxis tickFormatter={shortMillions} tick={{ fontSize: 11, fill: "var(--chart-tick)" }} width={46} />
                <Tooltip formatter={(v) => fmtSAR(Number(v ?? 0), true)} contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Value" fill="#0b66db" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Budget" fill="#6d28d9" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle>Actual Cost % vs. Physical Progress %</CardTitle>
          <CardDescription>Financial spend rate compared to P6 / WPR progress</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-[260px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={progressCostData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "var(--chart-tick)" }} />
                <YAxis tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11, fill: "var(--chart-tick)" }} width={42} />
                <Tooltip formatter={(v) => `${Number(v ?? 0).toFixed(2)}%`} contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Actual Cost %" fill="#d97706" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Overall Progress %" fill="#0f9d6c" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle>Total Float Analysis (Days)</CardTitle>
          <CardDescription>Justified vs. Not Justified vs. Overall Critical Float</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-[260px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={floatData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "var(--chart-tick)" }} />
                <YAxis tick={{ fontSize: 11, fill: "var(--chart-tick)" }} width={42} />
                <Tooltip formatter={(v) => `${v} days`} contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Justified" fill="#0b66db" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Not Justified" fill="#d97706" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Total Float" fill="#dc2626" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle>Required Payments Distribution</CardTitle>
          <CardDescription>Pending payment obligations across active projects (SAR)</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-[260px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={paymentsData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={88}
                  paddingAngle={2}
                >
                  {paymentsData.map((entry, idx) => (
                    <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v) => fmtSAR(Number(v ?? 0), true)} contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
