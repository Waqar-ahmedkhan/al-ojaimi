import React from "react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i} className="h-[126px] p-5 flex flex-col justify-between">
            <Skeleton className="h-3 w-24 rounded-md" />
            <Skeleton className="h-7 w-32 rounded-md" />
            <div className="flex items-end justify-between gap-3">
              <Skeleton className="h-3 w-28 rounded-md" />
              <Skeleton className="h-[28px] w-[78px] rounded-md" />
            </div>
          </Card>
        ))}
      </div>

      <Card className="h-[184px] overflow-hidden">
        <div className="flex h-[48px] items-center justify-between border-b border-white/[0.06] px-5">
          <Skeleton className="h-3.5 w-44 rounded-md" />
          <Skeleton className="h-3 w-14 rounded-md" />
        </div>
        <div className="grid h-[136px] grid-cols-1 divide-y divide-white/[0.06] md:grid-cols-4 md:divide-y-0 md:divide-x">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex flex-col justify-between p-5">
              <Skeleton className="h-3 w-28 rounded-md" />
              <Skeleton className="h-6 w-16 rounded-md" />
              <Skeleton className="h-1.5 w-full rounded-full" />
              <Skeleton className="h-3 w-24 rounded-md" />
            </div>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Skeleton className="xl:col-span-8 h-[380px] rounded-2xl" />
        <Skeleton className="xl:col-span-4 h-[380px] rounded-2xl" />
      </div>
    </div>
  );
}
