import React from "react";
import { cn } from "@/lib/utils";

const SIZE_MAP = {
  xs: "h-6 w-6",
  sm: "h-8 w-8",
  md: "h-10 w-10",
  lg: "h-12 w-12",
};

export function BrandMark({
  size = "sm",
  className,
}: {
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      aria-label="Al-Ojaimi DMM-Branch Emblem"
      className={cn("shrink-0", SIZE_MAP[size], className)}
    >
      <defs>
        <linearGradient id="bm-bg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#14161f" />
          <stop offset="100%" stopColor="#090a0f" />
        </linearGradient>
        <linearGradient id="bm-amber" x1="16" y1="12" x2="48" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fcd34d" />
          <stop offset="55%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#bm-bg)" stroke="#2c2e3a" strokeWidth="2" />
      <path d="M32 13L18 47H25.2L32 29.8L38.8 47H46L32 13Z" fill="#fafafa" />
      <path d="M35.5 29H29.4L25.5 40.5H31.8L29.6 50L40.5 34.8H33.6L35.5 29Z" fill="url(#bm-amber)" />
    </svg>
  );
}
