"use client";
import React, { useState } from "react";
import { Archive } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface ArchiveConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entityType: string;
  entityName: string;
  onConfirm: () => Promise<void>;
}

export function ArchiveConfirmDialog({
  open,
  onOpenChange,
  entityType,
  entityName,
  onConfirm,
}: ArchiveConfirmDialogProps) {
  const [submitting, setSubmitting] = useState(false);

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      await onConfirm();
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <div className="flex items-center gap-2 text-amber-700">
            <Archive className="h-5 w-5" strokeWidth={1.75} />
            <DialogTitle>Archive {entityType}?</DialogTitle>
          </div>
          <DialogDescription className="pt-2 leading-relaxed">
            You clicked <strong>Delete</strong> for <span className="font-medium text-foreground">{entityName}</span>.
            For audit compliance, records are <strong>archived (not permanently deleted)</strong>. It will be hidden
            from active views and can be restored anytime using the <strong>Show Archived</strong> toggle.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="mt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={handleConfirm} disabled={submitting}>
            {submitting ? "Archiving..." : "Archive Record"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
