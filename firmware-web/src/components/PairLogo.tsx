"use client";
// A pair token's logo (from its token metadata), with a lettered badge when there's no image or it fails to load.
import { useState } from "react";
import type { Pair } from "@/lib/types";

const HUES = ["#38d9ff", "#2f8bff", "#9b7bff", "#3ee6a8", "#ffb84d", "#ff6b9a"];
const hue = (s: string) => HUES[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % HUES.length];

export default function PairLogo({ pair, symbol, size = 24, className = "" }: { pair?: Pair | null; symbol?: string | null; size?: number; className?: string }) {
  const [broken, setBroken] = useState(false);
  const sym = pair?.symbol ?? symbol ?? "?";
  const img = pair?.image && !broken ? pair.image : null;
  const style = { width: size, height: size };
  if (img) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={img} alt="" width={size} height={size} loading="lazy" onError={() => setBroken(true)}
        className={`pair-logo shrink-0 rounded-full bg-ink object-cover ${className}`} style={style} />
    );
  }
  const letters = sym.replace(/^\$/, "").replace(/x$/, "").slice(0, sym.length > 4 ? 2 : 3).toUpperCase();
  const c = hue(sym);
  return (
    <span aria-hidden className={`pair-logo grid shrink-0 place-items-center rounded-full font-mono font-bold ${className}`}
      style={{ ...style, fontSize: Math.max(7, size * 0.34), color: c, background: `${c}22`, boxShadow: `inset 0 0 0 1.5px ${c}88` }}>
      {letters}
    </span>
  );
}

/** Your coin's badge with the paired token's logo tucked in the corner. */
export function PairedBadge({ ticker, image, pair, size = 40 }: { ticker: string; image?: string | null; pair?: Pair | null; size?: number }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      {image && !broken
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={image} alt="" onError={() => setBroken(true)} className="h-full w-full border-2 border-line object-cover" />
        : <span className="grid h-full w-full place-items-center border-2 border-line bg-raise font-pixel text-cream" style={{ fontSize: size * 0.22 }}>{(ticker || "?").slice(0, 4)}</span>}
      {pair && <PairLogo pair={pair} size={Math.round(size * 0.48)} className="absolute -bottom-1.5 -right-1.5 ring-2 ring-ink" />}
    </span>
  );
}
