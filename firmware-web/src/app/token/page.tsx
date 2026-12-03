"use client";
// $QUANT, Quantware's platform token: market data, funding, and its agent at work.
import { useEffect } from "react";
import CompanyView from "@/components/CompanyView";
import { FlagshipHero, useFlagship } from "@/components/Flagship";
import { ErrorBox, Skeleton } from "@/components/ui";

export default function PlatformTokenPage() {
  const { data: f, error, reload } = useFlagship();
  useEffect(() => { if (f) document.title = `$${f.ticker} — Quantware's platform token`; }, [f]);
  if (error && !f) return <div className="wrap py-16"><ErrorBox message={error === "no flagship yet" ? "The $QUANT page opens in a moment." : error} onRetry={reload} /></div>;
  if (!f) return <div className="wrap space-y-4 py-10"><Skeleton h={320} /><Skeleton h={420} /></div>;
  return (
    <div className="page-enter">
      <FlagshipHero f={f} />
      <div id="live" className="wrap scroll-mt-20 py-10">
        <CompanyView slug={f.slug} embedded />
      </div>
    </div>
  );
}
