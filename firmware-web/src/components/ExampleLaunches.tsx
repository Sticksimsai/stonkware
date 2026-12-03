"use client";
// Six example launches. Each starts sealed (its details are noise), then one by one they collapse into their real
// name, ticker, pair and job, flip to "live · signed" and draw a little chart. When all six are live they re-seal
// and the loop starts again. Clicking a card opens the launch form pre-filled with that idea.
import Link from "next/link";
import { useEffect, useState } from "react";
import { useReducedMotion } from "@/lib/hooks";
import { findPair, usePairs } from "@/lib/pairs";
import PairLogo from "@/components/PairLogo";

type Ex = { name: string; ticker: string; pair: string; aim: string; line: number[] };
const EXAMPLES: Ex[] = [
  { name: "Exposure Scanner", ticker: "QSCAN", pair: "MSTRx", line: [3, 4, 4, 6, 5, 8, 9, 12],
    aim: "A Telegram bot that checks whether a Bitcoin or Solana wallet's public key is already exposed on-chain, and so at risk once quantum computers can break today's keys. Free /scan for anyone. Sell a Pro tier (0.1 SOL/month) that watches up to 10 wallets and alerts on new exposure. Spend 20% of revenue on buybacks." },
  { name: "Q-Notary", ticker: "SIGIL", pair: "COINx", line: [4, 3, 5, 5, 7, 6, 8, 10],
    aim: "A website that stamps any file with a post-quantum, hash-based signature anchored on Solana, so anyone can prove later what a document said and when. Files are hashed in the browser and never uploaded. Charge 0.01 SOL per stamp and 2 SOL for a 500-stamp team plan. Publish a free verify page." },
  { name: "Q-Day Desk", ticker: "QDAY", pair: "GOOGLx", line: [2, 4, 3, 6, 8, 7, 10, 11],
    aim: "A research desk tracking the race to Q-Day. Publish a free weekly report on quantum hardware progress (logical qubits, error rates, big announcements) and sell paid deep-dives (0.3 SOL) on which chains and coins are most exposed. Buy back $QDAY whenever a report sells out." },
  { name: "Lattice Watch", ticker: "LATTICE", pair: "MSFTx", line: [5, 5, 6, 5, 7, 9, 8, 11],
    aim: "A public readiness board that scores crypto wallets, exchanges and chains on their post-quantum migration. Free scores and a daily brief on the site. Projects pay 1.5 SOL for a full readiness audit and a verified badge." },
  { name: "Qubit Daily", ticker: "QBIT", pair: "NVDAx", line: [3, 5, 4, 7, 6, 9, 11, 10],
    aim: "A daily quantum news site written for crypto people: one short post each morning explaining the biggest quantum headline in plain English and whether it matters for wallets. Free to read. Sell a 0.05 SOL monthly email digest and sponsored slots to quantum-security projects." },
  { name: "Seed Vault Guide", ticker: "VAULT", pair: "SOL", line: [4, 4, 5, 7, 6, 7, 9, 12],
    aim: "A site that sells step-by-step guides for moving crypto to fresh, never-used addresses and quantum-safer setups (one guide per wallet: Phantom, Ledger, Sparrow, etc.). The first guide is free; the rest cost 0.05 SOL each. Update them whenever wallets ship post-quantum features." },
];
const GLYPHS = "▓▒░█▚▞01#%@?";
const STEP = 1500;          // ms between launches going live
const HOLD = 4;             // extra beats with all six live before re-sealing

function noise(text: string, seed: number) {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(i + 1, 0xc2b2ae35);
    h = Math.imul(h ^ (h >>> 16), 0x7feb352d); h ^= h >>> 15;
    out += text[i] === " " ? " " : GLYPHS[(h >>> 24) % GLYPHS.length];
  }
  return out;
}

/** Text that settles left to right from noise once `since` (a tick count) is set. */
function Collapse({ text, since, tick, speed = 3, className = "" }: { text: string; since: number | null; tick: number; speed?: number; className?: string }) {
  const n = since == null ? 0 : Math.min(text.length, (tick - since) * speed);
  const rest = noise(text.slice(n), tick + text.length);
  return <span className={className}><span>{text.slice(0, n)}</span><span className="text-lime/70">{rest}</span></span>;
}

function Spark({ pts, draw }: { pts: number[]; draw: boolean }) {
  const max = Math.max(...pts), w = 100, h = 28;
  const d = pts.map((v, i) => `${i ? "L" : "M"}${(i / (pts.length - 1)) * w},${h - (v / max) * (h - 4) - 2}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-7 w-full" preserveAspectRatio="none" aria-hidden>
      <path d={d} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" pathLength={1}
        style={{ strokeDasharray: 1, strokeDashoffset: draw ? 0 : 1, transition: draw ? "stroke-dashoffset 1.2s ease-out" : "none" }} />
    </svg>
  );
}

export default function ExampleLaunches() {
  const reduced = useReducedMotion();
  const pairs = usePairs(true);
  const [beat, setBeat] = useState(0);   // which card goes live next
  const [tick, setTick] = useState(0);   // fast clock for the noise
  const [liveAt, setLiveAt] = useState<(number | null)[]>(EXAMPLES.map(() => null));

  useEffect(() => {
    if (reduced) return;
    const t = setInterval(() => setTick((n) => n + 1), 60);
    return () => clearInterval(t);
  }, [reduced]);

  useEffect(() => {
    if (reduced) return;
    const t = setTimeout(() => setBeat((b) => (b + 1) % (EXAMPLES.length + HOLD)), STEP);
    return () => clearTimeout(t);
  }, [beat, reduced]);

  useEffect(() => {
    if (reduced) return;
    if (beat === 0) setLiveAt(EXAMPLES.map(() => null));
    else if (beat <= EXAMPLES.length) setLiveAt((l) => l.map((v, i) => (i === beat - 1 ? tick : v)));
  }, [beat]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {EXAMPLES.map((e, i) => {
        const since = reduced ? -999 : liveAt[i];
        const live = since != null;
        const scanning = !reduced && beat - 1 === i;
        const p = findPair(pairs, { symbol: e.pair });
        const href = `/launch?${new URLSearchParams({ name: e.name, ticker: e.ticker, aim: e.aim, pair: e.pair })}`;
        return (
          <Link key={e.ticker} href={href} aria-label={`Launch one like ${e.name}`}
            className={`card group relative block overflow-hidden p-4 transition-colors duration-500 ${live ? "border-cyan/40" : ""} hover:border-cream/50`}>
            {scanning && <span className="ex-scan pointer-events-none absolute inset-x-0 top-0 h-full" aria-hidden />}
            <div className="flex items-center justify-between">
              <span className={`font-pixel text-[9px] uppercase tracking-wider ${live ? "text-cyan" : "text-mute"}`}>{live ? "✓ live · signed" : "sealed"}</span>
              <span className="font-pixel text-[9px] uppercase text-mute">example</span>
            </div>
            <div className="mt-3 flex items-center gap-3">
              <div className={`grid h-11 w-11 shrink-0 place-items-center border-2 font-pixel text-[11px] transition-colors duration-500 ${live ? "border-cyan/60 bg-cyan/10 text-cream" : "border-line bg-ink text-lime/60"}`}>
                {live ? e.ticker.slice(0, 2) : noise("QQ", tick + i)}
              </div>
              <div className="min-w-0">
                <div className="truncate font-display text-[17px] text-cream"><Collapse text={e.name} since={since} tick={reduced ? 999 : tick} /></div>
                <div className="flex items-center gap-1.5 font-mono text-[12px]">
                  <Collapse text={`$${e.ticker}`} since={since} tick={reduced ? 999 : tick} className="text-cream" />
                  <span className="text-mute">/</span>
                  {live && <PairLogo pair={p} symbol={e.pair} size={14} />}
                  <Collapse text={e.pair} since={since} tick={reduced ? 999 : tick} className="text-cyan" />
                </div>
              </div>
            </div>
            <p className="mt-3 line-clamp-3 min-h-[3.9em] text-[12px] leading-[1.3em] text-soft">
              <Collapse text={e.aim} since={since} tick={reduced ? 999 : tick} speed={24} />
            </p>
            <div className={`mt-2 transition-colors duration-500 ${live ? "text-cyan" : "text-line"}`}><Spark pts={e.line} draw={live} /></div>
            <div className="mt-1 flex items-center justify-between text-[11px]">
              <span className="text-mute">illustrative chart</span>
              <span className="text-mute transition group-hover:text-cream">Launch one like this →</span>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
