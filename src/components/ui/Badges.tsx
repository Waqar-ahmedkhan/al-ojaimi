import { Badge } from "@/components/ui/badge";
import { ragLabel } from "@/lib/evm";

export function RagBadge({ status }: { status: string }) {
  if (status === "RED") return <Badge variant="destructive">{ragLabel(status)}</Badge>;
  if (status === "AMBER") return <Badge variant="warning">{ragLabel(status)}</Badge>;
  return <Badge variant="success">{ragLabel(status)}</Badge>;
}

export function ProgramBadge({ code }: { code: string }) {
  return (
    <Badge variant="outline" className="font-mono text-[10.5px]">
      {code}
    </Badge>
  );
}

export function ArchivedBadge() {
  return <Badge variant="archived">Archived</Badge>;
}

export function SeverityBadge({ severity }: { severity: string }) {
  if (severity === "CRITICAL") return <Badge variant="destructive">Critical</Badge>;
  if (severity === "HIGH") return <Badge variant="warning">High</Badge>;
  if (severity === "MEDIUM") return <Badge variant="default">Medium</Badge>;
  return <Badge variant="secondary">Low</Badge>;
}

const STATUS_LABELS: Record<string, string> = {
  TK_COMPLETE: "Completed",
  TK_ACTIVE: "In Progress",
  TK_NOTSTART: "Not Started",
};

export function StatusPill({ status }: { status: string }) {
  const s = status.toUpperCase();
  const label = STATUS_LABELS[s] ?? s.replaceAll("_", " ");
  if (["APPROVED", "DELIVERED", "FAT_PASSED", "PASSED", "CLOSED", "SUCCESS", "TK_COMPLETE"].includes(s)) {
    return <Badge variant="success">{label}</Badge>;
  }
  if (["IN_REVIEW", "MANUFACTURING", "IN_PROGRESS", "MITIGATING", "WARNING", "TK_ACTIVE", "PO_ISSUED"].includes(s)) {
    return <Badge variant="warning">{label}</Badge>;
  }
  if (["OVERDUE", "DELAYED", "FAILED", "OPEN"].includes(s)) {
    return <Badge variant="destructive">{label}</Badge>;
  }
  return <Badge variant="secondary">{label}</Badge>;
}
