"use client";
// StonkFun quote tokens (SOL, tokenized stocks…) with logos, loaded once per page and shared.
import { useEffect, useState } from "react";
import { getJSON } from "./api";
import type { Pair } from "./types";

export const SOL_MINT = "So11111111111111111111111111111111111111112";
export const SOL_PAIR: Pair = { mint: SOL_MINT, symbol: "SOL", name: "Solana", image: null, decimals: 9, category: "crypto", group: "crypto" };

let loading: Promise<Pair[]> | null = null;
let loaded: Pair[] | null = null;

function load(): Promise<Pair[]> {
  if (!loading) {
    loading = getJSON<{ pairs: Pair[] }>("/api/pairs")
      .then((j) => (loaded = j.pairs?.length ? j.pairs : [SOL_PAIR]))
      .catch(() => { loading = null; return [SOL_PAIR]; });
  }
  return loading;
}

/** Every pair StonkFun can launch against (empty while loading). */
export function usePairs(enabled = true): Pair[] {
  const [pairs, setPairs] = useState<Pair[]>(loaded ?? []);
  useEffect(() => {
    if (!enabled || loaded) return;
    let on = true;
    load().then((p) => on && setPairs(p));
    return () => { on = false; };
  }, [enabled]);
  return pairs;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
/** Find a pair by mint, or by symbol ignoring case (NVDAx = NVDAX); APPLX and AAPLx both find Apple. */
export function findPair(pairs: Pair[], q: { mint?: string | null; symbol?: string | null }): Pair | null {
  if (q.mint) { const m = pairs.find((p) => p.mint === q.mint); if (m) return m; }
  if (!q.symbol) return null;
  const s = norm(q.symbol);
  return pairs.find((p) => norm(p.symbol) === s) ?? pairs.find((p) => p.group === "stocks" && norm(p.name).startsWith(s.replace(/x$/, ""))) ?? null;
}

export const fmtUsd = (n: number) => (n >= 1000 ? `$${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}` : n >= 1 ? `$${n.toFixed(2)}` : `$${n.toPrecision(3)}`);
export const fmtPct = (n: number) => `${n >= 0 ? "▲" : "▼"} ${Math.abs(n).toFixed(2)}%`;
