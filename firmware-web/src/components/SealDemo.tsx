"use client";
// The home page's one big moment: a launch going from sealed (scrambled) → committed → revealed (collapses into
// real text) → signed. It loops through a few example companies. Reduced motion shows the signed end state.
import { useEffect, useMemo, useState } from "react";
import { useReducedMotion } from "@/lib/hooks";

type Ex = { name: string; ticker: string; pair: string; aim: string; commit: string; leaf: string };
const EXAMPLES: Ex[] = [
  { name: "Exposure Scanner", ticker: "QSCAN", pair: "MSTRx", aim: "A bot that checks if a wallet's key is exposed to quantum attacks.", commit: "7f3a90c1…c21e", leaf: "0.37" },
  { name: "Q-Notary", ticker: "SIGIL", pair: "COINx", aim: "Stamps any file with a post-quantum signature on Solana.", commit: "e19b4d02…08aa", leaf: "0.38" },
  { name: "Q-Day Desk", ticker: "QDAY", pair: "GOOGLx", aim: "Weekly research on the race to break today's crypto keys.", commit: "4c6e1f77…9b13", leaf: "0.39" },
];
const PHASES = [
  { key: "sealed", label: "Sealed", note: "Encrypted in the creator's browser", ms: 2000 },
  { key: "committed", label: "Committed", note: "Fingerprint written on-chain with the deposit", ms: 1600 },
  { key: "revealed", label: "Revealed", note: "Key opens the seal at launch; it must match", ms: 1800 },
  { key: "signed", label: "Signed", note: "Post-quantum signature anchored on Solana", ms: 3000 },
] as const;
const GLYPHS = "▓▒░█▚▞▙▟01#%&@$?";

function scramble(text: string, seed: number) {
  // cheap deterministic noise per frame; spaces stay spaces so long lines still wrap
  let out = "";
  for (let i = 0; i < text.length; i++) {
    let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(i + 1, 0xc2b2ae35);
    h = Math.imul(h ^ (h >>> 16), 0x7feb352d); h ^= h >>> 15;
    out += text[i] === " " ? " " : GLYPHS[(h >>> 24) % GLYPHS.length];
  }
  return out;
}

/** Text that shows noise while sealed and collapses into the real string left to right once `open` flips. */
function Qubit({ text, open, tick, collapseAt }: { text: string; open: boolean; tick: number; collapseAt: number }) {
  const settled = open ? Math.min(text.length, Math.max(0, (tick - collapseAt) * 3)) : 0;
  const noise = scramble(text, tick + 1);
  return (
    <span aria-label={open ? text : "sealed"}>
      <span className="text-cream">{text.slice(0, settled)}</span>
      <span className="text-lime/80">{noise.slice(settled)}</span>
    </span>
  );
}

export default function SealDemo() {
  const reduced = useReducedMotion();
  const [ex, setEx] = useState(0);
  const [phase, setPhase] = useState(reduced ? 3 : 0);
  const [tick, setTick] = useState(0);
  const [revealTick, setRevealTick] = useState(0);

  useEffect(() => {
    if (reduced) { setPhase(3); return; }
    const t = setTimeout(() => {
      if (phase < PHASES.length - 1) setPhase(phase + 1);
      else { setPhase(0); setEx((e) => (e + 1) % EXAMPLES.length); }
    }, PHASES[phase].ms);
    return () => clearTimeout(t);
  }, [phase, reduced]);

  useEffect(() => {
    if (reduced) return;
    const t = setInterval(() => setTick((n) => n + 1), 70);
    return () => clearInterval(t);
  }, [reduced]);

  useEffect(() => { if (phase === 2) setRevealTick(tick); }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const e = EXAMPLES[ex];
  const open = phase >= 2;
  const t = reduced ? 9999 : tick;
  const rows = useMemo(() => [
    { k: "name", v: e.name, at: 0 },
    { k: "ticker", v: `$${e.ticker}`, at: 2 },
    { k: "pair", v: `${e.ticker} / ${e.pair}`, at: 4 },
    { k: "job", v: e.aim, at: 6 },
  ], [e]);

  return (
    <div className="card relative mx-auto w-full max-w-[460px] overflow-hidden text-left" aria-live="off">
      <div className="flex items-center justify-between border-b-2 border-line px-4 py-2.5">
        <span className="font-pixel text-[10px] uppercase tracking-wider text-mute">Launch in progress</span>
        <span key={phase} className={`slide-in font-pixel text-[10px] uppercase tracking-wider ${phase === 3 ? "text-cyan" : phase === 2 ? "text-cream" : "text-lime"}`}>
          {phase === 3 ? "✓ " : ""}{PHASES[phase].label}
        </span>
      </div>
      <div className="space-y-2.5 px-4 py-4 font-mono text-[13px]">
        {rows.map((r) => (
          <div key={r.k} className="grid grid-cols-[56px_1fr] gap-3">
            <span className="text-mute">{r.k}</span>
            <span className="min-h-[1.25em] break-words leading-snug">
              <Qubit text={r.v} open={open} tick={t} collapseAt={(reduced ? 0 : revealTick) + r.at} />
            </span>
          </div>
        ))}
        <div className="grid grid-cols-[56px_1fr] gap-3 border-t-2 border-dashed border-line pt-2.5 text-[12px]">
          <span className="text-mute">commit</span>
          <span className={phase >= 1 ? "slide-in text-soft" : "text-line"}>{phase >= 1 ? `${e.commit} in deposit memo` : "waiting for deposit"}</span>
        </div>
        <div className="grid grid-cols-[56px_1fr] gap-3 text-[12px]">
          <span className="text-mute">sig</span>
          <span className={phase >= 3 ? "slide-in text-cyan" : "text-line"}>{phase >= 3 ? `WOTS+Merkle · key ${e.leaf} · on Solana ✓` : "not signed yet"}</span>
        </div>
      </div>
      <div className="grid grid-cols-4 gap-1 border-t-2 border-line p-2">
        {PHASES.map((p, i) => (
          <div key={p.key} className={`h-1.5 transition-colors duration-300 ${i < phase ? "bg-lime" : i === phase ? (phase === 3 ? "bg-cyan" : "flicker bg-lime") : "bg-line"}`} />
        ))}
      </div>
      <div className="px-4 pb-3 text-[11px] text-mute">{PHASES[phase].note}</div>
    </div>
  );
}
