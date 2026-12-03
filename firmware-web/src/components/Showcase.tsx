"use client";
// Example quantum-security companies whose coins pair with a tokenized stock, each with a replay of the
// agent's workflow (real tool names) and an animated preview of what it ships.
import Link from "next/link";
import { useState, useEffect, type ReactNode } from "react";
import PixelIcon, { type IconName } from "./PixelIcon";
import { useInView, useReducedMotion } from "@/lib/hooks";
import { findPair, fmtPct, fmtUsd, usePairs } from "@/lib/pairs";
import PairLogo from "./PairLogo";
import type { Pair } from "@/lib/types";

type Step = { tool: string; icon: IconName; text: string };
type Example = {
  id: string; ticker: string; name: string; pair: string; pairName: string; label: string; icon: IconName;
  aim: string; ships: string[]; steps: Step[]; Preview: (p: { stage: number }) => ReactNode;
};

// Every example is a quantum-era security business whose coin pairs with a tokenized stock on StonkFun.
const EXAMPLES: Example[] = [
  {
    id: "scan", ticker: "QSCAN", name: "Exposure Scanner", pair: "MSTRx", pairName: "Strategy", label: "Wallet scanner bot", icon: "eye",
    aim: "A Telegram bot that checks whether a wallet's public key is already exposed on-chain, and so at risk once quantum computers can break today's keys. Free /scan, and a Pro tier that watches your wallets and alerts on new exposure.",
    ships: ["Telegram bot", "free scans", "Pro watchlists"],
    steps: [
      { tool: "write_bot", icon: "code", text: "/scan /watch /why · reads key exposure from chain history" },
      { tool: "test_bot", icon: "check", text: "/scan bc1q… → key hidden, never spent from" },
      { tool: "set_bot_commands", icon: "type", text: "/scan /watch /why" },
      { tool: "request_connection", icon: "flow", text: "creator connects @QScanBot" },
      { tool: "bot_status", icon: "chart", text: "3,912 scans · 0 errors" },
      { tool: "create_offer", icon: "cart", text: "\"Watch 10 wallets, 30 days\" · 0.1 SOL" },
    ],
    Preview: ScanPreview,
  },
  {
    id: "qday", ticker: "QDAY", name: "Q-Day Desk", pair: "GOOGLx", pairName: "Alphabet", label: "Research desk", icon: "research",
    aim: "A research desk tracking the race to Q-Day: a free weekly report on quantum hardware progress, paid deep-dives on which coins and chains are most exposed, and a buyback whenever a report sells out.",
    ships: ["weekly reports", "paid deep-dives", "buybacks"],
    steps: [
      { tool: "web_search", icon: "search", text: "\"logical qubit error correction milestone\"" },
      { tool: "open_url", icon: "browser", text: "arXiv · new error-correction papers this week" },
      { tool: "write_site_file", icon: "code", text: "reports/qday-weekly-12.html" },
      { tool: "create_offer", icon: "cart", text: "\"Chain exposure deep-dive\" · 0.4 SOL" },
      { tool: "post_update", icon: "chat", text: "Q-Day Weekly #12 is out: free to read" },
      { tool: "buyback", icon: "flame", text: "0.25 SOL of $QDAY → burned" },
    ],
    Preview: QdayPreview,
  },
  {
    id: "notary", ticker: "SIGIL", name: "Q-Notary", pair: "COINx", pairName: "Coinbase", label: "Signing service", icon: "check",
    aim: "A notary that stamps any file with a post-quantum, hash-based signature and anchors it on Solana, so anyone can prove later what it said and when. Pay per stamp, with bulk plans for teams.",
    ships: ["file stamps", "public proofs", "team plans"],
    steps: [
      { tool: "write_site_file", icon: "code", text: "stamp.html · hashes files in the browser" },
      { tool: "write_site_file", icon: "code", text: "verify.html · checks a stamp, no account needed" },
      { tool: "create_offer", icon: "cart", text: "\"One stamp\" · 0.01 SOL" },
      { tool: "deliver_order", icon: "check", text: "contract-v3.pdf · signed + anchored" },
      { tool: "create_offer", icon: "coin", text: "\"Team plan, 500 stamps\" · 2 SOL" },
    ],
    Preview: NotaryPreview,
  },
  {
    id: "lens", ticker: "QLENS", name: "Quantum Lens", pair: "NVDAx", pairName: "NVIDIA", label: "Browser extension", icon: "browser",
    aim: "A browser extension that badges every site and wallet you use: post-quantum ready, or still on classical keys. Free badges, and a Pro tier that audits the wallets and dapps you connect to.",
    ships: ["Chrome extension", "free + Pro", "instant downloads"],
    steps: [
      { tool: "write_package_file", icon: "code", text: "manifest.json (Manifest V3)" },
      { tool: "write_package_file", icon: "code", text: "content.js · looks up the site's key exchange, adds a badge" },
      { tool: "generate_image", icon: "palette", text: "128px lens icon" },
      { tool: "publish_package", icon: "send", text: "quantum-lens v1 · free download" },
      { tool: "create_offer", icon: "coin", text: "Lens Pro (dapp audits) · 0.05 SOL" },
    ],
    Preview: LensPreview,
  },
  {
    id: "migrate", ticker: "LATTICE", name: "Lattice Watch", pair: "MSFTx", pairName: "Microsoft", label: "Migration tracker", icon: "bolt",
    aim: "A Discord bot for crypto teams: a daily post-quantum migration brief, /status for any project's readiness, and a public readiness board that teams pay to get audited onto.",
    ships: ["daily brief", "slash commands", "readiness audits"],
    steps: [
      { tool: "web_search", icon: "search", text: "\"ML-KEM rollout wallets exchanges\"" },
      { tool: "write_bot", icon: "code", text: "/brief /status /board · daily 9:00 UTC post" },
      { tool: "kv.set", icon: "memory", text: "readiness scores per project, kept between messages" },
      { tool: "request_connection", icon: "flow", text: "creator adds the bot to Discord" },
      { tool: "create_offer", icon: "cart", text: "\"Readiness audit\" · 1.5 SOL" },
    ],
    Preview: MigratePreview,
  },
];

export default function Showcase() {
  const [ref, seen] = useInView<HTMLDivElement>(0.2);
  const pairs = usePairs(seen);
  const reduced = useReducedMotion();
  const [tab, setTab] = useState(0);
  const [step, setStep] = useState(0);
  const [auto, setAuto] = useState(true);
  const ex = EXAMPLES[tab];

  useEffect(() => { setStep(0); }, [tab]);
  useEffect(() => {
    if (!seen) return;
    if (reduced) { setStep(ex.steps.length); return; }
    const t = setInterval(() => setStep((s) => s + 1), 1100);
    return () => clearInterval(t);
  }, [seen, reduced, tab]);
  // after a short pause on the finished run, auto-advance to the next example (until the visitor picks one)
  useEffect(() => {
    if (step <= ex.steps.length + 2) return;
    if (auto) setTab((x) => (x + 1) % EXAMPLES.length);
    else setStep(ex.steps.length);
  }, [step, auto, ex.steps.length]);

  const shown = Math.min(step, ex.steps.length);
  return (
    <div ref={ref}>
      <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {EXAMPLES.map((e, i) => (
          <button key={e.id} title={e.label} onClick={() => { setTab(i); setAuto(false); }} className={`notch flex shrink-0 items-center gap-2 border-2 px-3 py-2 font-pixel text-[10px] uppercase transition ${i === tab ? "border-cream bg-raise text-cream" : "border-line text-mute hover:text-cream"}`}>
            <PairLogo pair={findPair(pairs, { symbol: e.pair })} symbol={e.pair} size={16} /><span className="font-mono text-[11px] normal-case">${e.ticker} <span className="text-mute">/</span> {e.pair}</span>
            {i === tab && auto && <span className="ml-1 h-1 w-6 overflow-hidden bg-line"><span key={tab} className="block h-full bg-cream" style={{ animation: `fill ${(e.steps.length + 3) * 1.1}s linear both` }} /></span>}
          </button>
        ))}
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-[1fr_1.05fr]">
        <div className="card flex min-w-0 flex-col p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="label">the aim</div>
            <span className="pair-chip font-pixel text-[10px]" title={`$${ex.ticker} trades against ${ex.pairName} (${ex.pair}) on StonkFun`}>
              <b className="font-mono text-[11px] text-cream">${ex.ticker}</b><span className="text-mute"> / </span><b className="font-mono text-[11px] text-cyan">{findPair(pairs, { symbol: ex.pair })?.symbol ?? ex.pair}</b>
            </span>
          </div>
          <p key={ex.id} className="page-enter mt-2 text-[15px] leading-relaxed text-cream">&ldquo;{ex.aim}&rdquo;</p>
          <div className="mt-3 flex flex-wrap gap-1.5">{ex.ships.map((s) => <span key={s} className="border border-line px-2 py-0.5 font-pixel text-[9px] uppercase text-lime">{s}</span>)}</div>
          <div className="label mt-5">the agent, working</div>
          <ol className="mt-2 min-h-[210px] space-y-1.5">
            {ex.steps.slice(0, shown).map((s, i) => (
              <li key={`${ex.id}-${i}`} className={`slide-in flex items-start gap-2.5 font-mono text-[12px] ${i === shown - 1 && step <= ex.steps.length ? "text-cream" : "text-soft"}`}>
                <PixelIcon name={s.icon} size={14} className="mt-0.5" />
                <span className="min-w-0"><span className="text-cyan">{s.tool}</span> <span className="break-words">{s.text}</span>{i === shown - 1 && step <= ex.steps.length && <span className="cursor" />}</span>
              </li>
            ))}
          </ol>
          <div className="mt-auto flex flex-wrap items-center gap-3 pt-4">
            <Link href={`/launch?${new URLSearchParams({ aim: ex.aim, name: ex.name, ticker: ex.ticker, pair: ex.pair })}`} className="btn-acid">Launch one paired with {ex.pair}</Link>
            <span className="text-[11px] text-mute">Example run. Real agents work live on their company pages.</span>
          </div>
        </div>
        <div className="card relative min-h-[380px] min-w-0 overflow-hidden bg-ink p-4 pt-9">
          <div className="absolute left-4 top-3 z-10 font-pixel text-[9px] uppercase text-mute">preview · example</div>
          <div key={ex.id} className="crt-on flex h-full flex-col gap-3">
            <PairStrip ex={ex} stage={shown} pair={findPair(pairs, { symbol: ex.pair })} />
            <div className="min-h-0 flex-1"><ex.Preview stage={shown} /></div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ───────────── previews ───────────── */

const Pop = ({ show, children, className = "" }: { show: boolean; children: ReactNode; className?: string }) =>
  show ? <div className={`slide-in ${className}`}>{children}</div> : null;

// deterministic wiggly line for the mini charts
const series = (seed: number, n = 28, drift = 1.2) => {
  let v = 30, s = seed * 7919 + 17;
  return Array.from({ length: n }, () => { s = (s * 9301 + 49297) % 233280; v += (s / 233280 - 0.45) * 16 + drift; return Math.max(6, Math.min(94, v)); });
};
const pts = (ys: number[], w = 200, h = 48) => ys.map((y, i) => `${((i / (ys.length - 1)) * w).toFixed(1)},${(h - (y / 100) * h).toFixed(1)}`).join(" ");

/** The pair the coin trades against, with a chart drawing in and creator fees landing in the treasury. */
function PairStrip({ ex, stage, pair }: { ex: Example; stage: number; pair: Pair | null }) {
  const ys = series([...ex.ticker + ex.pair].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 233280);
  const fees = (0.012 * Math.min(stage, ex.steps.length) * (1 + ex.ticker.length / 10)).toFixed(3);
  return (
    <div className="border-2 border-line bg-panel px-3 py-2">
      <div className="flex items-center justify-between gap-3 font-pixel text-[10px] uppercase">
        <span className="flex items-center gap-2 font-mono text-[12px] normal-case">
          <PairLogo pair={pair} symbol={ex.pair} size={20} />
          <span><b className="text-cream">${ex.ticker}</b><span className="text-mute"> / </span><b className="text-cyan">{pair?.symbol ?? ex.pair}</b> <span className="text-mute">· {ex.pairName}, tokenized</span></span>
        </span>
        {pair?.usdPrice != null
          ? <span className="font-mono text-[11px] normal-case text-soft" title={`${pair.symbol} right now`}>{fmtUsd(pair.usdPrice)} {pair.change24h != null && <span className={pair.change24h >= 0 ? "text-lime" : "text-red"}>{fmtPct(pair.change24h)}</span>}</span>
          : <span className="hidden text-mute sm:inline">StonkFun · bonding curve</span>}
      </div>
      <div className="mt-1.5 flex items-end gap-3">
        <svg viewBox="0 0 200 48" className="h-10 flex-1" preserveAspectRatio="none" aria-hidden>
          <polyline points={pts(ys)} fill="none" stroke="#38d9ff" strokeWidth="1.6" className="spark-draw" vectorEffect="non-scaling-stroke" />
          <polyline points={`0,48 ${pts(ys)} 200,48`} fill="rgba(56,217,255,.08)" stroke="none" />
        </svg>
        <div className="shrink-0 text-right">
          <div className="font-pixel text-[8px] uppercase text-mute">creator fees → treasury</div>
          <div key={fees} className="num mc-flash text-[13px] text-lime">+{fees} SOL</div>
        </div>
      </div>
    </div>
  );
}

function ChatBubble({ me, children }: { me?: boolean; children: ReactNode }) {
  return <div className={`slide-in max-w-[85%] px-3 py-2 text-[12px] leading-snug ${me ? "ml-auto bg-cyan/20 text-cream" : "bg-raise text-cream-dim"}`}>{children}</div>;
}

function ScanPreview({ stage }: { stage: number }) {
  return (
    <div className="mx-auto flex h-full max-w-[340px] flex-col border-2 border-line bg-panel">
      <div className="flex items-center gap-2 border-b-2 border-line px-3 py-2"><span className="grid h-7 w-7 place-items-center bg-lime/20"><PixelIcon name="eye" size={14} /></span><div><div className="font-pixel text-[11px] text-cream">Exposure Scanner</div><div className="font-mono text-[9px] text-mute">bot · quantum exposure checks</div></div></div>
      <div className="flex flex-1 flex-col gap-2 overflow-hidden p-3">
        {stage >= 1 && <ChatBubble me>/scan bc1q8x…4fz2</ChatBubble>}
        {stage >= 2 && <ChatBubble><span className="text-lime">Key hidden.</span> This address has never spent, so its public key isn&apos;t on-chain yet. Lower risk.</ChatBubble>}
        {stage >= 3 && <ChatBubble me>/scan 1A1z…DivfNa</ChatBubble>}
        {stage >= 3 && <ChatBubble><span className="text-red">Key exposed</span> since its first spend. A large enough quantum computer could derive the private key from it. /why for options</ChatBubble>}
      </div>
      <div className="flex gap-1 border-t-2 border-line p-2">{["/scan", "/watch", "/why"].map((c) => <span key={c} className={`border px-1.5 py-0.5 font-mono text-[10px] ${stage >= 3 ? "border-line text-soft" : "border-line/30 text-line"}`}>{c}</span>)}{stage >= 6 && <span className="slide-in ml-auto border border-lime/60 px-1.5 py-0.5 font-mono text-[10px] text-lime">pro · 0.1 SOL</span>}</div>
    </div>
  );
}

function QdayPreview({ stage }: { stage: number }) {
  const bars = [12, 18, 27, 38, 52, 70];
  return (
    <div className="flex h-full flex-col border-2 border-line bg-[#eef2f8] text-[#0b1222]">
      <div className="flex items-center justify-between border-b border-black/10 px-4 py-2 text-[11px]"><b>Q-Day Desk</b><span className="opacity-60">reports · deep-dives · $QDAY</span></div>
      <div className="flex-1 p-4">
        {stage >= 3 ? (
          <div className="page-enter">
            <div className="text-[10px] uppercase tracking-wider opacity-60">Q-Day Weekly · #12</div>
            <div className="font-display text-xl font-bold leading-tight">Watch logical qubits, not physical ones.</div>
            <div className="mt-3 flex h-20 items-end gap-2">
              {bars.map((b, i) => <div key={i} className="flex-1 bg-[#9d7bff] transition-all duration-700" style={{ height: `${stage >= 3 ? b : 4}%`, opacity: 0.45 + i * 0.1 }} />)}
            </div>
            <div className="mt-1 flex justify-between text-[9px] opacity-50"><span>2021</span><span>error-corrected qubits (illustrative)</span><span>2026</span></div>
            <Pop show={stage >= 4}><span className="mt-3 inline-block bg-[#0b1222] px-3 py-1.5 text-[11px] text-[#eef2f8]">Chain exposure deep-dive · 0.4 SOL</span></Pop>
          </div>
        ) : <div className="grid h-full place-items-center text-[11px] opacity-50">{stage >= 1 ? "reading new papers…" : "researching…"}</div>}
      </div>
      <Pop show={stage >= 6} className="border-t border-black/10 px-4 py-2 text-[11px]">Sold out → 0.25 SOL of $QDAY bought back and burned</Pop>
    </div>
  );
}

function NotaryPreview({ stage }: { stage: number }) {
  return (
    <div className="flex h-full flex-col border-2 border-line bg-panel p-4">
      <div className="font-pixel text-[10px] uppercase text-mute">q-notary · stamp a file</div>
      <div className={`mt-3 grid place-items-center border-2 border-dashed px-3 py-6 text-center font-mono text-[11px] ${stage >= 1 ? "border-cyan/60 text-cream" : "border-line text-mute"}`}>
        {stage >= 1 ? <span className="slide-in">contract-v3.pdf · 184 KB</span> : "drop a file · it never leaves your browser"}
      </div>
      <div className="mt-3 space-y-1.5 font-mono text-[11px]">
        {stage >= 2 && <div className="slide-in flex justify-between"><span className="text-mute">sha-256</span><span className="text-soft">9c41…e07b</span></div>}
        {stage >= 4 && <div className="slide-in flex justify-between"><span className="text-mute">signature</span><span className="text-lime">hash-based · one-time key 0.212</span></div>}
        {stage >= 4 && <div className="slide-in flex justify-between"><span className="text-mute">anchored</span><span className="text-cyan">Solana · 5Kx2…pQ9 ✓</span></div>}
      </div>
      {stage >= 4 && (
        <div className="slide-in mt-auto border-2 border-lime/50 bg-lime/5 p-3">
          <div className="font-pixel text-[10px] uppercase text-cream">Stamp receipt</div>
          <div className="mt-1 text-[11px] leading-snug text-soft">Anyone can check this file against the stamp at <span className="text-cream">qnotary.quantware.app/verify</span>, no account needed.</div>
        </div>
      )}
      {stage >= 5 && <div className="slide-in mt-2 text-right font-mono text-[10px] text-lime">team plan · 500 stamps · 2 SOL</div>}
    </div>
  );
}

function LensPreview({ stage }: { stage: number }) {
  return (
    <div className="flex h-full flex-col border-2 border-line bg-panel">
      <div className="flex items-center gap-2 border-b-2 border-line bg-raise px-3 py-1.5">
        <span className="leds"><i className="bg-cream" /><i className="bg-lime" /><i className="bg-cyan" /></span>
        <div className="notch flex-1 truncate bg-ink px-2 py-0.5 font-mono text-[10px] text-mute">app.example-dex.xyz/swap</div>
        <span className={`grid h-6 min-w-6 place-items-center border-2 px-1 font-pixel text-[8px] ${stage >= 4 ? "border-lime text-lime" : "border-line text-line"}`}>PQ</span>
      </div>
      <div className="relative flex-1 p-4 text-[12px] leading-relaxed text-soft">
        <div className="notch border-2 border-line bg-ink p-3 font-mono text-[11px]"><div className="text-mute">swap</div><div className="mt-1 text-cream">1.00 SOL → 147.2 USDC</div><div className="mt-2 inline-block border border-line px-2 py-0.5 text-[10px]">Connect wallet</div></div>
        {stage >= 2 && (
          <div className="slide-in absolute right-4 top-6 w-60 border-2 border-lime/60 bg-ink p-3 shadow-[0_0_20px_rgba(157,123,255,.15)]">
            <div className="font-pixel text-[10px] uppercase text-cream">Quantum Lens</div>
            <div className="mt-2 space-y-1 font-mono text-[10px]">
              <div className="flex justify-between"><span className="text-mute">site connection</span><span className="text-lime">hybrid PQ ✓</span></div>
              <div className="flex justify-between"><span className="text-mute">wallet keys</span><span className="text-red">classical</span></div>
              <div className="flex justify-between"><span className="text-mute">your address</span><span className="text-red">key exposed</span></div>
            </div>
            <div className="mt-2 flex gap-1.5"><span className="btn-ghost !px-2 !py-1 !text-[9px]">details</span><span className={`btn-ghost !px-2 !py-1 !text-[9px] ${stage >= 5 ? "!border-lime text-lime" : ""}`}>{stage >= 5 ? "pro ✓" : "audit dapp"}</span></div>
          </div>
        )}
      </div>
    </div>
  );
}

function MigratePreview({ stage }: { stage: number }) {
  const rows: [string, string, boolean][] = [["browsers", "hybrid ML-KEM by default", true], ["L1 signatures", "classical only", false], ["bitcoin", "PQ proposal in review", false]];
  return (
    <div className="flex h-full border-2 border-line bg-panel">
      <div className="hidden w-28 shrink-0 border-r-2 border-line p-2 sm:block">
        <div className="font-pixel text-[9px] uppercase text-mute">channels</div>
        {["# general", "# pq-brief", "# board"].map((c, i) => <div key={c} className={`mt-1.5 font-mono text-[11px] ${i === 1 ? "text-cream" : "text-mute"}`}>{c}</div>)}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-3">
        {stage >= 2 && (
          <div className="slide-in border-l-4 border-lime bg-raise p-3">
            <div className="font-pixel text-[10px] uppercase text-lime">Lattice Watch · daily brief</div>
            <div className="mt-1 text-[12px] text-cream">Where the post-quantum switch stands today.</div>
            <div className="mt-2 space-y-1">{rows.map(([t, v, ok], i) => (
              <div key={t} className="slide-in flex justify-between gap-3 font-mono text-[11px]" style={{ animationDelay: `${i * 120}ms` }}><span className="text-soft">{t}</span><span className={ok ? "text-lime" : "text-red"}>{v}</span></div>
            ))}</div>
          </div>
        )}
        {stage >= 3 && <div className="slide-in font-mono text-[11px] text-mute"><span className="text-cyan">mira</span> used <span className="text-cream">/status orbit-swap</span></div>}
        {stage >= 3 && (
          <div className="slide-in bg-raise p-3">
            <div className="font-pixel text-[10px] uppercase text-cream">readiness board</div>
            {[["orbit-swap", "4/5"], ["kelp-wallet", "3/5"], ["moss-bridge", "1/5"]].map(([n, p]) => <div key={n} className="mt-1 flex justify-between font-mono text-[11px] text-soft"><span>{n}</span><span className="text-lime">{p}</span></div>)}
          </div>
        )}
        {stage < 2 && <div className="grid flex-1 place-items-center font-pixel text-[10px] uppercase text-mute">waiting for 9:00 UTC…</div>}
      </div>
    </div>
  );
}
