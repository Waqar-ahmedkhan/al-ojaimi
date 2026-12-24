"use client";
import React from "react";
import { cn } from "@/lib/utils";

function getInitials(name: string): string {
  const clean = name.replace(/^(Eng\.?|Dr\.?|Mr\.?)\s+/i, "").trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "AL";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const SIZE_MAP = {
  xs: "h-5 w-5 text-[9px]",
  sm: "h-7 w-7 text-[10px]",
  md: "h-9 w-9 text-xs",
  lg: "h-10 w-10 text-xs",
};

export function UserAvatar({
  name,
  size = "sm",
  className,
}: {
  name: string;
  username?: string;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <span
      aria-label={name}
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full bg-[#18181c] font-mono font-semibold text-zinc-200 ring-1 ring-inset ring-white/[0.1]",
        SIZE_MAP[size],
        className
      )}
    >
      {getInitials(name)}
    </span>
  );
}
