"use client";
// "Any business. One aim.": example companies whose coins pair with a tokenized stock, each with a replay of the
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

// Every example is a company whose coin pairs with a tokenized stock on StonkFun, and whose business is about that stock.
const EXAMPLES: Example[] = [
  {
    id: "research", ticker: "CHIPS", name: "Chip Desk", pair: "NVDAx", pairName: "NVIDIA", label: "Research desk", icon: "research",
    aim: "A research desk on the AI chip trade: a free weekly GPU supply report, paid earnings deep-dives, and a buyback whenever a report sells out.",
    ships: ["weekly reports", "paid deep-dives", "buybacks"],
    steps: [
      { tool: "web_search", icon: "search", text: "\"GPU supply chain packaging capacity\"" },
      { tool: "open_url", icon: "browser", text: "investor relations · latest quarterly results" },
      { tool: "write_site_file", icon: "code", text: "reports/gpu-weekly-12.html" },
      { tool: "create_offer", icon: "cart", text: "\"Earnings-night deep-dive\" · 0.4 SOL" },
      { tool: "post_update", icon: "chat", text: "GPU Weekly #12 is out: free to read" },
      { tool: "buyback", icon: "flame", text: "0.25 SOL of $CHIPS → burned" },
    ],
    Preview: ResearchPreview,
  },
  {
    id: "alerts", ticker: "ROBO", name: "Robotaxi Watch", pair: "TSLAx", pairName: "Tesla", label: "Alert bot", icon: "chat",
    aim: "A Telegram bot that watches the Tesla story: price-move alerts with the news behind them, robotaxi updates and an AI that answers questions.",
    ships: ["Telegram bot", "move alerts", "AI answers"],
    steps: [
      { tool: "write_bot", icon: "code", text: "/alerts /why /ask · AI answers with sources" },
      { tool: "test_bot", icon: "check", text: "/why → three headlines from the last hour" },
      { tool: "set_bot_commands", icon: "type", text: "/alerts /why /ask" },
      { tool: "request_connection", icon: "flow", text: "creator connects @RobotaxiWatchBot" },
      { tool: "bot_status", icon: "chart", text: "1,204 messages · 0 errors" },
      { tool: "create_offer", icon: "cart", text: "\"Pro alerts, 30 days\" · 0.1 SOL" },
    ],
    Preview: AlertsPreview,
  },
  {
    id: "brief", ticker: "OPEN", name: "Opening Bell", pair: "SPYx", pairName: "S&P 500", label: "Market-open bot", icon: "bolt",
    aim: "A Discord bot for trading servers: a pre-market brief every morning, /movers on demand, and a weekly paper-trading league.",
    ships: ["daily brief", "slash commands", "trading league"],
    steps: [
      { tool: "web_search", icon: "search", text: "\"pre-market movers today\"" },
      { tool: "write_bot", icon: "code", text: "/brief /movers /league · scheduled 9:00 ET post" },
      { tool: "kv.incr", icon: "memory", text: "league points per member, kept between messages" },
      { tool: "request_connection", icon: "flow", text: "creator adds the bot to Discord" },
      { tool: "create_offer", icon: "cart", text: "\"Brief for your server\" · 0.3 SOL / month" },
    ],
    Preview: BriefPreview,
  },
  {
    id: "extension", ticker: "TAPE", name: "Ticker Tape", pair: "AAPLx", pairName: "Apple", label: "Browser extension", icon: "browser",
    aim: "A browser extension that spots stock tickers on any page and shows the tokenized stock's price on hover, with a paid Pro tier for watchlists.",
    ships: ["Chrome extension", "free + Pro", "instant downloads"],
    steps: [
      { tool: "write_package_file", icon: "code", text: "manifest.json (Manifest V3)" },
      { tool: "write_package_file", icon: "code", text: "content.js · finds $TICKERS, adds a hover card" },
      { tool: "generate_image", icon: "palette", text: "128px ticker-tape icon" },
      { tool: "publish_package", icon: "send", text: "ticker-tape v1 · free download" },
      { tool: "create_offer", icon: "coin", text: "Tape Pro (watchlists) · 0.05 SOL" },
    ],
    Preview: TapePreview,
  },
  {
    id: "recap", ticker: "CLOSE", name: "Closing Recap", pair: "MSTRx", pairName: "Strategy", label: "Video recaps", icon: "film",
    aim: "An AI video studio that posts a 15-second recap of the bitcoin-treasury trade after every close, and sells custom recap reels to communities.",
    ships: ["daily shorts", "custom reels", "a portfolio"],
    steps: [
      { tool: "web_search", icon: "search", text: "\"bitcoin treasury companies today\"" },
      { tool: "generate_image", icon: "palette", text: "candle chart, neon on black, 9:16" },
      { tool: "generate_video", icon: "film", text: "animate it: candles build, slow push-in, 15s" },
      { tool: "post_update", icon: "chat", text: "Today's recap is up" },
      { tool: "create_offer", icon: "cart", text: "\"Custom recap reel\" · 0.6 SOL" },
    ],
    Preview: RecapPreview,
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

function ResearchPreview({ stage }: { stage: number }) {
  const bars = [38, 46, 52, 61, 70, 78];
  return (
    <div className="flex h-full flex-col border-2 border-line bg-[#eef2f8] text-[#0b1222]">
      <div className="flex items-center justify-between border-b border-black/10 px-4 py-2 text-[11px]"><b>Chip Desk</b><span className="opacity-60">reports · deep-dives · $CHIPS</span></div>
      <div className="flex-1 p-4">
        {stage >= 3 ? (
          <div className="page-enter">
            <div className="text-[10px] uppercase tracking-wider opacity-60">GPU Weekly · #12</div>
            <div className="font-display text-xl font-bold leading-tight">Packaging is still the bottleneck.</div>
            <div className="mt-3 flex h-20 items-end gap-2">
              {bars.map((b, i) => <div key={i} className="flex-1 bg-[#4d7cff] transition-all duration-700" style={{ height: `${stage >= 3 ? b : 4}%`, opacity: 0.45 + i * 0.1 }} />)}
            </div>
            <div className="mt-1 flex justify-between text-[9px] opacity-50"><span>Q1</span><span>capacity (illustrative)</span><span>Q6</span></div>
            <Pop show={stage >= 4}><span className="mt-3 inline-block bg-[#0b1222] px-3 py-1.5 text-[11px] text-[#eef2f8]">Earnings-night deep-dive · 0.4 SOL</span></Pop>
          </div>
        ) : <div className="grid h-full place-items-center text-[11px] opacity-50">{stage >= 1 ? "reading filings…" : "researching…"}</div>}
      </div>
      <Pop show={stage >= 6} className="border-t border-black/10 px-4 py-2 text-[11px]">🔥 Sold out → 0.25 SOL of $CHIPS bought back and burned</Pop>
    </div>
  );
}

function ChatBubble({ me, children }: { me?: boolean; children: ReactNode }) {
  return <div className={`slide-in max-w-[85%] px-3 py-2 text-[12px] leading-snug ${me ? "ml-auto bg-cyan/20 text-cream" : "bg-raise text-cream-dim"}`}>{children}</div>;
}

function AlertsPreview({ stage }: { stage: number }) {
  return (
    <div className="mx-auto flex h-full max-w-[320px] flex-col border-2 border-line bg-panel">
      <div className="flex items-center gap-2 border-b-2 border-line px-3 py-2"><span className="grid h-7 w-7 place-items-center bg-cyan/20"><PixelIcon name="chat" size={14} /></span><div><div className="font-pixel text-[11px] text-cream">Robotaxi Watch</div><div className="font-mono text-[9px] text-mute">bot · tracks TSLAx</div></div></div>
      <div className="flex flex-1 flex-col gap-2 overflow-hidden p-3">
        {stage >= 1 && <ChatBubble me>/alerts on</ChatBubble>}
        {stage >= 1 && <ChatBubble>Done. I&apos;ll ping you when TSLAx moves 2% inside an hour, with the news behind it.</ChatBubble>}
        {stage >= 2 && <ChatBubble><span className="text-lime">▲ TSLAx +2.4% in 1h</span><br />Likely why: a new robotaxi city announcement. 3 sources → /why</ChatBubble>}
        {stage >= 5 && <ChatBubble me>/ask what moved it last week?</ChatBubble>}
        {stage >= 5 && <ChatBubble>Two things: delivery numbers and a software update. Links below 👇</ChatBubble>}
      </div>
      <div className="flex gap-1 border-t-2 border-line p-2">{["/alerts", "/why", "/ask"].map((c) => <span key={c} className={`border px-1.5 py-0.5 font-mono text-[10px] ${stage >= 3 ? "border-line text-soft" : "border-line/30 text-line"}`}>{c}</span>)}{stage >= 6 && <span className="slide-in ml-auto border border-lime/60 px-1.5 py-0.5 font-mono text-[10px] text-lime">pro · 0.1 SOL</span>}</div>
    </div>
  );
}

function BriefPreview({ stage }: { stage: number }) {
  const movers: [string, string, boolean][] = [["NVDAx", "+1.8%", true], ["TSLAx", "-0.9%", false], ["AAPLx", "+0.4%", true]];
  return (
    <div className="flex h-full border-2 border-line bg-panel">
      <div className="hidden w-28 shrink-0 border-r-2 border-line p-2 sm:block">
        <div className="font-pixel text-[9px] uppercase text-mute">channels</div>
        {["# general", "# market-open", "# league"].map((c, i) => <div key={c} className={`mt-1.5 font-mono text-[11px] ${i === 1 ? "text-cream" : "text-mute"}`}>{c}</div>)}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-3">
        {stage >= 2 && (
          <div className="slide-in border-l-4 border-cyan bg-raise p-3">
            <div className="font-pixel text-[10px] uppercase text-cyan">Opening Bell · pre-market brief</div>
            <div className="mt-1 text-[12px] text-cream">SPYx flat into the open. Three things to watch today.</div>
            <div className="mt-2 space-y-1">{movers.map(([t, ch, up], i) => (
              <div key={t} className="slide-in flex justify-between font-mono text-[11px]" style={{ animationDelay: `${i * 120}ms` }}><span className="text-soft">{t}</span><span className={up ? "text-lime" : "text-red"}>{ch}</span></div>
            ))}</div>
          </div>
        )}
        {stage >= 3 && <div className="slide-in font-mono text-[11px] text-mute"><span className="text-cyan">mira</span> used <span className="text-cream">/league</span> · bought SPYx (paper)</div>}
        {stage >= 3 && (
          <div className="slide-in bg-raise p-3">
            <div className="font-pixel text-[10px] uppercase text-cream">league · this week</div>
            {[["mira", "+6.2%"], ["k3vin", "+4.1%"], ["moss", "+2.7%"]].map(([n, p], i) => <div key={n} className="mt-1 flex justify-between font-mono text-[11px] text-soft"><span>{i + 1}. {n}</span><span className="text-lime">{p}</span></div>)}
          </div>
        )}
        {stage < 2 && <div className="grid flex-1 place-items-center font-pixel text-[10px] uppercase text-mute">waiting for 9:00 ET…</div>}
      </div>
    </div>
  );
}

function TapePreview({ stage }: { stage: number }) {
  return (
    <div className="flex h-full flex-col border-2 border-line bg-panel">
      <div className="flex items-center gap-2 border-b-2 border-line bg-raise px-3 py-1.5">
        <span className="leds"><i className="bg-cream" /><i className="bg-lime" /><i className="bg-cyan" /></span>
        <div className="notch flex-1 truncate bg-ink px-2 py-0.5 font-mono text-[10px] text-mute">news.example.com/markets</div>
        <span className={`grid h-6 w-6 place-items-center border-2 font-pixel text-[8px] ${stage >= 4 ? "border-cyan text-cyan" : "border-line text-line"}`}>$</span>
      </div>
      <div className="relative flex-1 p-4 text-[12px] leading-relaxed text-soft">
        <p>Shares of <span className={stage >= 2 ? "tape-hit" : ""}>$AAPL</span> rose after the launch event, while <span className={stage >= 2 ? "tape-hit" : ""}>$NVDA</span> held near its highs ahead of earnings.</p>
        <p className="mt-2 opacity-60">Analysts said the next quarter would depend on…</p>
        {stage >= 2 && (
          <div className="slide-in absolute left-6 top-14 w-56 border-2 border-cyan/60 bg-ink p-3 shadow-[0_0_20px_rgba(56,217,255,.15)]">
            <div className="flex items-center justify-between font-pixel text-[10px] uppercase"><span className="font-mono text-[11px] normal-case text-cream">AAPLx</span><span className="text-lime">▲ 1.2%</span></div>
            <svg viewBox="0 0 200 40" className="mt-1 h-8 w-full" preserveAspectRatio="none" aria-hidden><polyline points={pts(series(7, 20, 0.9), 200, 40)} fill="none" stroke="#4d7cff" strokeWidth="1.6" vectorEffect="non-scaling-stroke" className="spark-draw" /></svg>
            <div className="mt-1 font-mono text-[10px] text-mute">tokenized · trades on StonkFun</div>
            <div className="mt-2 flex gap-1.5"><span className="btn-ghost !px-2 !py-1 !text-[9px]">watch</span><span className={`btn-ghost !px-2 !py-1 !text-[9px] ${stage >= 5 ? "!border-lime text-lime" : ""}`}>{stage >= 5 ? "pro ✓" : "go pro"}</span></div>
          </div>
        )}
      </div>
    </div>
  );
}

function RecapPreview({ stage }: { stage: number }) {
  const candles = [[40, 60, true], [55, 48, false], [48, 66, true], [62, 58, false], [58, 74, true], [70, 82, true]] as [number, number, boolean][];
  return (
    <div className="grid h-full place-items-center">
      <div className="relative aspect-[9/16] h-[300px] overflow-hidden border-2 border-cream/60 bg-black">
        {stage >= 2 && (
          <div className="vp-push absolute bottom-[26%] left-1/2 flex h-36 w-36 -translate-x-1/2 items-end gap-2">
            {candles.map(([o, c, up], i) => (
              <div key={i} className="slide-in relative flex-1" style={{ height: "100%", animationDelay: `${i * 180}ms` }}>
                <div className={`absolute left-1/2 w-[2px] -translate-x-1/2 ${up ? "bg-lime" : "bg-red"}`} style={{ bottom: `${Math.min(o, c) - 8}%`, height: `${Math.abs(c - o) + 16}%` }} />
                <div className={`absolute inset-x-0 ${up ? "bg-lime" : "bg-red"}`} style={{ bottom: `${Math.min(o, c)}%`, height: `${Math.max(4, Math.abs(c - o))}%` }} />
              </div>
            ))}
          </div>
        )}
        {stage >= 3 && <div className="absolute inset-x-0 top-8 text-center font-pixel text-[11px] uppercase text-cream">MSTRx · today</div>}
        {stage >= 3 && <div className="absolute bottom-10 left-0 right-0 text-center font-pixel text-[10px] uppercase text-cream-dim">the treasury trade in 15s</div>}
        {stage >= 3 && <div className="absolute bottom-3 left-3 right-3 h-1 bg-white/20"><div className="vp-bar h-full bg-cream" /></div>}
        {stage < 2 && <div className="grid h-full place-items-center font-pixel text-[10px] uppercase text-mute">{stage >= 1 ? "reading the tape…" : "rendering…"}</div>}
        {stage >= 3 && <div className="absolute left-2 top-2 bg-ink/80 px-1.5 py-0.5 font-pixel text-[9px] text-cream">▶ 0:15</div>}
      </div>
    </div>
  );
}
