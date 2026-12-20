"use client";

import { cn } from "@/lib/utils";

const LINE_COUNT = 40;

export function LinesLoader() {
  return (
    <div
      className="absolute inset-0 flex h-full min-h-dvh flex-col justify-between px-layout pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      aria-hidden
    >
      {Array.from({ length: LINE_COUNT }, (_, i) => (
        <div key={i} className="splash-line" style={{ animationDelay: `${i * 45}ms` }} />
      ))}
    </div>
  );
}

export function LinesLoaderScreen({
  className,
  zClassName = "z-[10000]",
}: {
  className?: string;
  zClassName?: string;
}) {
  return (
    <div
      className={cn(
        "fixed inset-0 min-h-dvh bg-background select-none",
        zClassName,
        className,
      )}
      role="status"
      aria-label="Loading"
    >
      <LinesLoader />
    </div>
  );
}
