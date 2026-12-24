import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        default: "border-white/[0.09] bg-white/[0.06] text-zinc-200",
        secondary: "border-white/[0.06] bg-white/[0.03] text-zinc-400",
        destructive: "border-rose-400/20 bg-rose-400/10 text-rose-300",
        success: "border-emerald-400/20 bg-emerald-400/10 text-emerald-300",
        warning: "border-amber-300/20 bg-amber-300/10 text-amber-200",
        outline: "border-white/[0.09] bg-transparent text-zinc-300",
        archived: "border-white/[0.08] bg-white/[0.04] text-zinc-400",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
