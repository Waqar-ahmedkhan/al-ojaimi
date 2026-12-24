"use client";
import React, { useState } from "react";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { cn } from "@/lib/utils";
import type { StaffProfile } from "@/lib/staff";

export function StaffDirectoryList({
  members,
  activeContractNo,
  showAllContracts = false,
}: {
  members: StaffProfile[];
  activeContractNo?: string;
  showAllContracts?: boolean;
}) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (member: StaffProfile) => {
    try {
      await navigator.clipboard.writeText(member.email);
      setCopiedId(member.id);
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === member.id ? null : cur));
      }, 1600);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  };

  if (members.length === 0) {
    return (
      <div className="px-5 py-8 text-center text-xs text-[#8e8e96]">
        No team members match this discipline filter.
      </div>
    );
  }

  return (
    <div className="divide-y divide-white/[0.06]">
      {members.map((member) => {
        const cnRef = activeContractNo || member.assignedContracts[0] || "4400022064";
        const cnLabel =
          showAllContracts && member.assignedContracts.length >= 6
            ? "All 6 CNs"
            : member.assignedContracts.map((cn) => `CN ${cn.slice(-4)}`).join(", ");
        const subject = `[CN ${cnRef}] Schedule & Deliverable Plan — ${member.department}`;
        const body = [
          `Hi ${member.name},`,
          ``,
          `Sharing a quick planning follow-up for CN ${cnRef} (${member.department}):`,
          `- Review critical activities and upcoming 2-week lookahead items`,
          `- Confirm forecast dates for open deliverables / milestones`,
          `- Flag any blockers requiring Branch Control escalation`,
          ``,
          `Regards,`,
          `Al-Ojaimi DMM-Branch P6 Control`,
        ].join("\n");
        const mailtoHref = `mailto:${member.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
        const isCopied = copiedId === member.id;

        return (
          <div
            key={member.id}
            className="flex flex-col gap-3 px-5 py-3.5 transition-colors hover:bg-white/[0.025] md:flex-row md:items-center md:justify-between"
          >
            {/* Left: Monogram + Identity */}
            <div className="flex min-w-0 items-center gap-3 md:flex-[1.35]">
              <UserAvatar name={member.name} size="md" />
              <div className="min-w-0">
                <div className="truncate text-[13.5px] font-medium text-[#fafafa]">
                  {member.name}
                </div>
                <div className="truncate text-xs text-[#8e8e96]">
                  {member.title} · {member.certification}
                </div>
              </div>
            </div>

            {/* Middle: Discipline + Scope */}
            <div className="flex items-center pl-12 md:flex-1 md:justify-center md:pl-0">
              <span className="truncate text-xs text-[#8e8e96]">
                {member.department === "Project Management" ? "PM" : member.department}{" "}
                <span className="mx-1 text-zinc-700">·</span>{" "}
                <span className="font-mono text-[11px] tabular-nums">{cnLabel}</span>
              </span>
            </div>

            {/* Right: Click-to-copy Email + Ghost Mail Action */}
            <div className="flex flex-wrap items-center gap-2 pl-12 md:flex-[1.15] md:justify-end md:pl-0">
              <button
                type="button"
                title="Click to copy email"
                onClick={() => handleCopy(member)}
                className={cn(
                  "max-w-[210px] truncate font-mono text-[11.5px] transition-colors cursor-pointer",
                  isCopied ? "text-[#34d399]" : "text-[#8e8e96] hover:text-[#fafafa]"
                )}
              >
                {isCopied ? "Copied ✓" : member.email}
              </button>
              <a
                href={mailtoHref}
                className="inline-flex h-7 items-center rounded-md px-2 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/[0.06] hover:text-[#fafafa]"
              >
                Mail ↗
              </a>
            </div>
          </div>
        );
      })}
    </div>
  );
}
