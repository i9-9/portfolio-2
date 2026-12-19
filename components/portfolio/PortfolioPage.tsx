"use client";

import dynamic from "next/dynamic";

const PortfolioPageInner = dynamic(
  () =>
    import("./PortfolioPageInner").then((mod) => ({
      default: mod.PortfolioPageInner,
    })),
  {
    ssr: true,
    loading: () => (
      <div className="min-h-screen bg-background" aria-busy="true" />
    ),
  },
);

export function PortfolioPage() {
  return <PortfolioPageInner />;
}
