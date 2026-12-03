"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { lamports } from "@/lib/units";
import { getJSON, postForm, postJSON } from "@/lib/api";
import { useConfig } from "@/lib/config";
import { MOCK_WALLET, sendSol } from "@/lib/tx";
import { usePairs, findPair, fmtUsd, fmtPct, SOL_MINT, SOL_PAIR } from "@/lib/pairs";
import { sealLaunch, SEAL_MEMO_PREFIX } from "@/lib/pq";
import PixelIcon, { type IconName } from "@/components/PixelIcon";
import PairLogo, { PairedBadge } from "@/components/PairLogo";
import type { Pair } from "@/lib/types";
import { normalizeTelegram, normalizeX, slugify } from "@/lib/links";

/** A numbered step: the number turns into a tick once the step is done. */
function Step({ n, icon, title, hint, done, children }: { n: number; icon: IconName; title: string; hint: string; done: boolean; children: React.ReactNode }) {
  return (
    <section className="launch-step relative pl-12" style={{ animationDelay: `${n * 90}ms` }}>
      <span className={`step-dot absolute left-0 top-0 grid h-8 w-8 place-items-center border-2 font-pixel text-[11px] ${done ? "done border-lime bg-lime/15 text-lime" : "border-line bg-raise text-mute"}`}>
        {done ? "✓" : n}
      </span>
      <h2 className="flex items-center gap-2 font-pixel text-[13px] uppercase text-cream"><PixelIcon name={icon} size={16} /><span className="glow">{title}</span></h2>
      <p className="mb-4 mt-1 text-[13px] text-soft">{hint}</p>
      {children}
    </section>
  );
}

type Model = { id: string; label: string; provider: string; inUsdPerM: number; outUsdPerM: number; context: number };
const PROVIDER_ORDER = ["anthropic", "openai", "google", "x-ai", "deepseek", "qwen", "moonshotai", "mistralai", "meta-llama", "meta"];
const SHELVES: { id: NonNullable<Pair["group"]>; label: string }[] = [
  { id: "stocks", label: "Stocks" }, { id: "preipo", label: "Pre-IPO" }, { id: "crypto", label: "Crypto" },
];

/** Starter aims that fit the token you're pairing with. */
function ideasFor(p: Pair): string[] {
  const n = p.name.replace(/\s*\(mock\)$/i, "").replace(/\s*xStock$/i, "").replace(/^T-/, "");
  if (p.mint === SOL_MINT || p.group === "crypto") return [
    "Build a Telegram bot that checks whether a wallet's public key is exposed on-chain, and sell a Pro tier that watches wallets and alerts on new exposure.",
    "Run a notary that stamps files with a post-quantum, hash-based signature anchored on Solana, and charge per stamp.",
    "Audit crypto projects for quantum exposure: publish a free readiness score and sell same-day audit reports.",
  ];
  return [
    `Run a research desk on ${n} (${p.symbol}) and the quantum race: a free weekly report on its quantum and security moves, paid deep-dives, and a buyback whenever a report sells out.`,
    `Build a Telegram bot that scans wallets for quantum-exposed keys, posts ${p.symbol} quantum news as it breaks, and sells a Pro watchlist tier.`,
    `Run a daily post-quantum migration brief for crypto teams, with a public readiness board and paid audits.`,
  ];
}

/** Three plain choices instead of a wall of model names. Picks the best match that OpenRouter currently lists. */
function presetsFrom(models: Model[]) {
  const find = (...ids: string[]) => { for (const id of ids) { const m = models.find((x) => x.id === id) ?? models.find((x) => x.id.startsWith(id)); if (m) return m; } return undefined; };
  return [
    { key: "fast", title: "Fast & cheap", blurb: "Lowest cost per shift. Good for simple bots and sites.", model: find("anthropic/claude-haiku-5.5", "anthropic/claude-haiku", "google/gemini-2.5-flash", "openai/gpt-5-mini") },
    { key: "balanced", title: "Balanced", blurb: "Smart and affordable. The best pick for most companies.", model: find("anthropic/claude-sonnet-5.5", "anthropic/claude-sonnet-5", "anthropic/claude-sonnet-4.6", "anthropic/claude-sonnet-4.5", "openai/gpt-5") },
    { key: "smart", title: "Smartest", blurb: "Best thinking, highest cost. Uses the treasury faster.", model: find("anthropic/claude-opus-5.5", "anthropic/claude-opus-5", "anthropic/claude-opus-4.8", "openai/gpt-5-pro") },
  ].filter((p) => p.model) as { key: string; title: string; blurb: string; model: Model }[];
}

/** Stocks with a quantum story, shown first; everything else is one click away. */
const FEATURED = ["GOOGLx", "MSFTx", "NVDAx", "MSTRx", "COINx", "INTCx"];

function Lock({ className = "" }: { className?: string }) {
  return <svg viewBox="0 0 8 9" className={className} width="10" height="11" shapeRendering="crispEdges" aria-hidden><path fill="currentColor" d="M2 0h4v1h1v3h1v5H0V4h1V1h1zm0 1v3h4V1zm1 5v2h2V6z" /></svg>;
}

export default function LaunchForm() {
  const cfg = useConfig();
  const mock = cfg?.mode !== "live";
  const split = cfg?.fees.tradeFeeSplitBps ?? { total: 0, company: 0, firmware: 0, meteora: 0 };
  const stonk = cfg?.venue === "stonkfun";
  const sharePct = (cfg?.creatorFeeShareBps ?? 0) / 100;
  const launchCost = cfg?.launch.launchCostLamports ?? 40_000_000;
  const wallet = useWallet();
  const { connection } = useConnection();
  const modal = useWalletModal();
  const router = useRouter();

  const [models, setModels] = useState<Model[]>([]);
  const [providers, setProviders] = useState<Record<string, string>>({});
  const [provider, setProvider] = useState("anthropic");
  const [q, setQ] = useState("");
  const [f, setF] = useState({ name: "", ticker: "", aim: "", model: "", devBuySol: 0.1, fuelSol: 0.05, twitter: "", telegram: "" });
  const [showAllPairs, setShowAllPairs] = useState(false);
  const [showAllModels, setShowAllModels] = useState(false);
  const [showMore, setShowMore] = useState(false);
  // "Launch one like this" links pass an example aim, name, ticker and the stock to pair with
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const aim = q.get("aim"), name = q.get("name"), ticker = q.get("ticker");
    setF((x) => ({
      ...x,
      aim: x.aim || (aim ?? "").slice(0, 3000),
      name: x.name || (name ?? "").slice(0, 32),
      ticker: x.ticker || (ticker ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10),
    }));
  }, []);
  const [quote, setQuote] = useState(SOL_MINT);
  // Every Quantware launch is sealed until it goes live, then signed with a post-quantum key.
  const sealed = true;
  const [shelf, setShelf] = useState<NonNullable<Pair["group"]>>("stocks");
  const [pq, setPq] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [stage, setStage] = useState(0);
  const [err, setErr] = useState("");

  useEffect(() => {
    getJSON<{ models: Model[]; providers: Record<string, string> }>("/api/models").then((j) => {
      setModels(j.models);
      setProviders(j.providers);
      const ps = presetsFrom(j.models);
      const pick = (ps.find((p) => p.key === "balanced") ?? ps[0])?.model ?? j.models[0];
      if (pick) { setProvider(pick.provider); setF((x) => ({ ...x, model: x.model || pick.id })); }
    }).catch(() => setErr("Couldn't load models"));
  }, []);

  const pairs = usePairs(stonk).filter((p) => p.group !== "other");
  // a "Launch one like this" link can ask for a pair (?pair=NVDAx)
  useEffect(() => {
    const want = new URLSearchParams(window.location.search).get("pair");
    const hit = want ? findPair(pairs, { symbol: want }) : null;
    if (hit) setQuote(hit.mint);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pairs.length]);
  const pair = pairs.find((p) => p.mint === quote) ?? SOL_PAIR;
  const shownPairs = useMemo(() => {
    const t = pq.trim().toLowerCase();
    if (t) return pairs.filter((p) => p.symbol.toLowerCase().includes(t) || p.name.toLowerCase().includes(t)).slice(0, 60);
    // the ones we have a logo and price for first (StonkFun's order otherwise)
    const l = pairs.filter((p) => p.group === shelf);
    return [...l.filter((p) => p.image && p.usdPrice != null), ...l.filter((p) => !(p.image && p.usdPrice != null))];
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pairs.length, pq, shelf]);

  const provs = useMemo(() => PROVIDER_ORDER.filter((p) => models.some((m) => m.provider === p)), [models]);
  const list = useMemo(
    () => models.filter((m) => m.provider === provider && (!q || m.label.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => b.outUsdPerM - a.outUsdPerM),
    [models, provider, q],
  );
  const chosen = models.find((m) => m.id === f.model);
  const deposit = launchCost + lamports(f.devBuySol || 0) + lamports(f.fuelSol || 0);
  const xLink = normalizeX(f.twitter), tgLink = normalizeTelegram(f.telegram);
  const xBad = !!f.twitter.trim() && !xLink, tgBad = !!f.telegram.trim() && !tgLink;
  const valid = !xBad && !tgBad && !!cfg && f.name.length >= 2 && f.ticker.length >= 2 && f.aim.trim().length >= 20 && !!f.model && (!cfg?.launch.imageRequired || !!image);

  async function submit() {
    setErr("");
    const creator = wallet.publicKey?.toBase58() ?? (mock ? MOCK_WALLET : null);
    if (!creator) return modal.setVisible(true);
    setBusy(true);
    try {
      setStage(1);
      const fd = new FormData();
      let key = "", commit = "";
      if (sealed) {
        setStatus("Sealing the details in your browser…");
        const s = await sealLaunch({ name: f.name, ticker: f.ticker, aim: f.aim, model: f.model, twitter: xLink, telegram: tgLink }, image);
        key = s.key; commit = s.commit;
        fd.append("payload", JSON.stringify({ sealed: s.blob, devBuySol: f.devBuySol, fuelSol: f.fuelSol, creatorWallet: creator, ...(stonk ? { quoteMint: quote } : {}) }));
      } else {
        setStatus("Registering…");
        fd.append("payload", JSON.stringify({ ...f, twitter: xLink ?? "", telegram: tgLink ?? "", creatorWallet: creator, ...(stonk ? { quoteMint: quote } : {}) }));
        if (image) fd.append("image", image);
      }
      const p = await postForm<{ id: string; slug: string; treasury: string; lamports: number }>("/api/launch/prepare", fd);
      // keep the key until the launch confirms, so a dropped connection can be retried from this tab
      if (sealed) try { sessionStorage.setItem(`seal:${p.id}`, key); } catch { /* private mode */ }
      setStage(2); setStatus(mock ? "Simulating deposit…" : `Approve the ${(p.lamports / 1e9).toFixed(3)} SOL deposit in your wallet…${sealed ? " (it carries the seal's commitment)" : ""}`);
      const sig = mock ? "mock" : await sendSol(connection, wallet, p.treasury, p.lamports, undefined, sealed ? `${SEAL_MEMO_PREFIX}${commit}` : undefined);
      setStage(3); setStatus(`${sealed ? "Opening the seal, l" : "L"}${stonk ? `aunching on StonkFun (paired with ${pair.symbol}) and waking the agent…` : "aunching and waking the agent…"}`);
      const done = await postJSON<{ slug: string }>("/api/launch/confirm", { id: p.id, signature: sig, ...(sealed ? { sealKey: key } : {}) });
      if (sealed) try { sessionStorage.removeItem(`seal:${p.id}`); } catch { /* */ }
      setStage(4); setStatus("Agent awake. Opening its page…");
      setTimeout(() => router.push(`/c/${done.slug}`), 700);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
      setStage(0);
    }
  }

  const ideas = ideasFor(pair);
  const presets = presetsFrom(models);
  const preset = presets.find((p) => p.model.id === f.model);
  const featured = [SOL_PAIR, ...FEATURED.map((sym) => findPair(pairs, { symbol: sym })).filter(Boolean) as Pair[]];
  const slugPreview = f.ticker ? slugify(f.ticker) : "yourticker";
  const siteHost = (process.env.NEXT_PUBLIC_SITE_URL || "https://quantware.app").replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/+$/, "");
  const steps = { coin: f.name.length >= 2 && f.ticker.length >= 2 && (!cfg?.launch.imageRequired || !!image) && !xBad && !tgBad, aim: f.aim.trim().length >= 20, pair: !stonk || !!quote, mind: !!f.model };
  const todo = [
    !(f.name.length >= 2) && "a name", !(f.ticker.length >= 2) && "a ticker", cfg?.launch.imageRequired && !image && "an image",
    xBad && "a valid X link", tgBad && "a valid Telegram link", !steps.aim && "the job (20+ characters)", !f.model && "a brain",
  ].filter(Boolean) as string[];

  return (
    <div className="grid gap-10 lg:grid-cols-[1.45fr_1fr]">
      <div className="min-w-0 space-y-12">
        <Step n={1} icon="palette" title="Your coin" done={steps.coin}
          hint="The name is the company. The ticker is what people trade. Nobody sees any of this until it's live.">
          <div className="grid gap-3 sm:grid-cols-[120px_1fr]">
            <label className={`card group grid h-[120px] cursor-pointer place-items-center overflow-hidden text-center transition hover:border-cyan/60 ${!image && cfg?.launch.imageRequired ? "border-dashed" : ""}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {preview ? <img src={preview} alt="" className="h-full w-full object-cover" /> : (
                <span className="px-2 text-[11px] leading-snug text-mute group-hover:text-cream"><span className="block text-2xl text-soft">+</span>Add image<br /><span className="text-[10px]">square, up to 2 MB</span></span>
              )}
              <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" className="hidden" onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                setImage(file);
                setPreview(file ? URL.createObjectURL(file) : "");
              }} />
            </label>
            <div className="grid content-start gap-3">
              <input className="input" placeholder="Name, e.g. Qubit Daily" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={32} aria-label="Coin name" />
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-mute">$</span>
                <input className="input !pl-7 font-mono" placeholder="TICKER, e.g. QBIT" value={f.ticker} onChange={(e) => setF({ ...f, ticker: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") })} maxLength={10} aria-label="Ticker" />
              </div>
            </div>
          </div>

          <div className="mt-5">
            <div className="text-[12px] text-soft">Links <span className="text-mute">· shown in wallets, on Jupiter and on DEX screeners</span></div>
            <div className="mt-2 grid gap-2">
              <LinkField icon="x" prefix="x.com/" placeholder="yourhandle or community link" value={f.twitter} onChange={(v) => setF({ ...f, twitter: v })} bad={xBad} ok={xLink} />
              <LinkField icon="send" prefix="t.me/" placeholder="yourgroup (optional)" value={f.telegram} onChange={(v) => setF({ ...f, telegram: v })} bad={tgBad} ok={tgLink} />
              <div className="notch flex items-center gap-2 border-2 border-line bg-ink/60 px-3 py-2.5 text-[13px]">
                <Lock className="shrink-0 text-cyan" />
                <span className="font-mono text-soft">{siteHost}/token/<span className="text-cream">{slugPreview}</span></span>
                <span className="ml-auto hidden text-[10px] text-mute sm:block">website, locked to your coin&apos;s page</span>
              </div>
            </div>
            <p className="mt-1.5 text-[11px] text-mute">The website link always points to your coin&apos;s Quantware page, so it can&apos;t be swapped for a fake site later.</p>
          </div>
        </Step>

        <Step n={2} icon="chat" title="Give it a job" done={steps.aim}
          hint="Say what the business should be, in plain words. The AI agent decides everything else.">
          <textarea className="input min-h-[140px] text-[15px] leading-relaxed" placeholder={ideas[0]} value={f.aim} onChange={(e) => setF({ ...f, aim: e.target.value })} maxLength={3000} aria-label="The job" />
          <div className="mt-1 flex justify-between font-mono text-[10px] text-mute"><span>{steps.aim ? "Looks good." : `${Math.max(0, 20 - f.aim.trim().length)} more characters`}</span><span>{f.aim.length}/3000</span></div>
          <div className="mt-3 text-[11px] text-mute">Or start from an idea:</div>
          <div className="mt-1.5 grid gap-2">
            {ideas.map((x, i) => (
              <button key={x} type="button" onClick={() => setF({ ...f, aim: x })} style={{ animationDelay: `${i * 70}ms` }}
                className={`idea notch flex items-start gap-2 border-2 px-3 py-2 text-left text-[12px] ${f.aim === x ? "border-cyan/60 bg-cyan/5 text-cream" : "border-line bg-raise/60 text-soft hover:border-cyan/50 hover:text-cream"}`}>
                <PixelIcon name="bolt" size={12} className="mt-0.5" glow={false} />{x}
              </button>
            ))}
          </div>
        </Step>

        {stonk && (
          <Step n={3} icon="chart" title="Pair it" done={steps.pair}
            hint="What your coin trades against on StonkFun. SOL is the simple choice; a stock lets the business be about that company. You always pay in SOL.">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {featured.map((p) => {
                const on = quote === p.mint;
                return (
                  <button key={p.mint} type="button" onClick={() => setQuote(p.mint)}
                    className={`pair-tile notch relative flex min-w-0 items-center gap-2 border-2 px-2.5 py-2 text-left ${on ? "on border-cyan bg-cyan/10" : "border-line bg-panel/60 hover:border-cream/40"}`}>
                    <PairLogo pair={p} size={24} />
                    <span className={`truncate font-mono text-[12px] font-semibold ${on ? "text-cyan" : "text-cream"}`}>{p.symbol}</span>
                    {on && <span className="absolute -right-1.5 -top-1.5 grid h-4 w-4 place-items-center bg-cyan font-pixel text-[8px] text-ink">✓</span>}
                  </button>
                );
              })}
              {!featured.some((p) => p.mint === quote) && (
                <button type="button" onClick={() => setShowAllPairs(true)} className="pair-tile on notch relative flex min-w-0 items-center gap-2 border-2 border-cyan bg-cyan/10 px-2.5 py-2 text-left">
                  <PairLogo pair={pair} size={24} /><span className="truncate font-mono text-[12px] font-semibold text-cyan">{pair.symbol}</span>
                </button>
              )}
            </div>
            <button type="button" onClick={() => setShowAllPairs((v) => !v)} className="mt-3 text-[12px] text-mute hover:text-cream">
              {showAllPairs ? "▾ Hide the full list" : `▸ Browse all ${pairs.length || ""} stocks and tokens`}
            </button>
            {showAllPairs && (
              <div className="slide-in mt-3">
                <div className="flex flex-wrap items-center gap-2">
                  {SHELVES.map((sh) => {
                    const count = pairs.filter((p) => p.group === sh.id).length;
                    return (
                      <button key={sh.id} type="button" onClick={() => { setShelf(sh.id); setPq(""); }}
                        className={`notch border-2 px-3 py-1.5 font-pixel text-[10px] uppercase transition ${shelf === sh.id && !pq ? "border-cyan bg-cyan/10 text-cream" : "border-line text-mute hover:text-cream"}`}>
                        {sh.label} {count ? <span className="text-mute">{count}</span> : null}
                      </button>
                    );
                  })}
                  <input className="input !w-auto min-w-[160px] flex-1 !py-1.5" placeholder="Search NVDAx, Tesla…" value={pq} onChange={(e) => setPq(e.target.value)} />
                </div>
                <div className="pair-grid mt-3 grid max-h-[320px] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                  {shownPairs.map((p, i) => {
                    const on = quote === p.mint;
                    return (
                      <button key={p.mint} type="button" onClick={() => setQuote(p.mint)} title={p.mint} style={{ animationDelay: `${Math.min(i, 18) * 25}ms` }}
                        className={`pair-tile notch relative flex min-w-0 items-center gap-2.5 border-2 px-3 py-2.5 text-left ${on ? "on border-cyan bg-cyan/10" : "border-line bg-panel/60 hover:border-cream/40"}`}>
                        <PairLogo pair={p} size={28} />
                        <span className="min-w-0 flex-1">
                          <span className={`block whitespace-nowrap font-mono text-[13px] font-semibold ${on ? "text-cyan" : "text-cream"}`}>{p.symbol}</span>
                          <span className="block truncate text-[10px] text-mute">{p.name}</span>
                        </span>
                        {p.usdPrice != null && (
                          <span className="shrink-0 text-right font-mono text-[10px] leading-tight">
                            <span className="block text-soft">{fmtUsd(p.usdPrice)}</span>
                            {p.change24h != null && <span className={`block ${p.change24h >= 0 ? "text-lime" : "text-red"}`}>{fmtPct(p.change24h)}</span>}
                          </span>
                        )}
                      </button>
                    );
                  })}
                  {!pairs.length && Array.from({ length: 4 }, (_, i) => <div key={i} className="skeleton h-[54px]" />)}
                  {!!pairs.length && !shownPairs.length && <div className="col-span-full p-3 text-sm text-mute">Nothing matches “{pq}”.</div>}
                </div>
              </div>
            )}
          </Step>
        )}

        <Step n={stonk ? 4 : 3} icon="memory" title="Pick its brain" done={steps.mind}
          hint="The AI that runs the company, fixed at launch. Smarter brains cost more per shift, paid from the company's own treasury.">
          <div className="grid gap-2 sm:grid-cols-3">
            {presets.map((p) => {
              const on = f.model === p.model.id;
              return (
                <button key={p.key} type="button" onClick={() => { setF({ ...f, model: p.model.id }); setProvider(p.model.provider); }}
                  className={`notch relative border-2 p-3 text-left transition ${on ? "border-cyan bg-cyan/10" : "border-line bg-panel/60 hover:border-cream/40"}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`font-pixel text-[11px] uppercase ${on ? "text-cyan" : "text-cream"}`}>{p.title}</span>
                    {p.key === "balanced" && <span className="bg-cyan/90 px-1.5 py-px font-pixel text-[8px] uppercase text-ink">best pick</span>}
                  </div>
                  <div className="mt-1 text-[11px] leading-snug text-soft">{p.blurb}</div>
                  <div className="mt-2 truncate font-mono text-[10px] text-mute">{p.model.label}</div>
                </button>
              );
            })}
            {!presets.length && <div className="col-span-full text-sm text-mute">Loading brains…</div>}
          </div>
          <button type="button" onClick={() => setShowAllModels((v) => !v)} className="mt-3 text-[12px] text-mute hover:text-cream">
            {showAllModels ? "▾ Hide all models" : `▸ Choose a specific model${!preset && chosen ? ` (now: ${chosen.label})` : ""}`}
          </button>
          {showAllModels && (
            <div className="slide-in mt-3">
              <div className="flex flex-wrap gap-2">
                {provs.map((p) => (
                  <button key={p} type="button" onClick={() => setProvider(p)} className={`btn-ghost !px-3 !py-1.5 ${provider === p ? "!border-cream !bg-cream !text-ink" : ""}`}>{providers[p] ?? p}</button>
                ))}
              </div>
              <input className="input mt-3" placeholder="Filter models…" value={q} onChange={(e) => setQ(e.target.value)} />
              <div className="card mt-3 max-h-64 divide-y-2 divide-line overflow-y-auto">
                {list.map((m) => (
                  <button key={m.id} type="button" onClick={() => setF({ ...f, model: m.id })} className={`flex w-full items-center gap-3 px-4 py-2.5 text-left transition ${f.model === m.id ? "bg-cyan/10" : "hover:bg-cream/[0.04]"}`}>
                    <span className={`h-2.5 w-2.5 shrink-0 ${f.model === m.id ? "bg-cyan shadow-[0_0_8px_#38d9ff]" : "bg-line"}`} />
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm text-cream">{m.label}</span></span>
                    <span className="shrink-0 text-right font-mono text-[10px] text-mute">${m.outUsdPerM.toFixed(2)} / M out</span>
                  </button>
                ))}
                {!list.length && <div className="p-4 text-sm text-mute">{models.length ? "No models match." : "Loading models…"}</div>}
              </div>
            </div>
          )}
        </Step>
      </div>

      <aside className="lg:sticky lg:top-24 lg:self-start">
        <div className="space-y-4">
          {/* live preview of the coin being made */}
          <div className="card coin-card overflow-hidden p-5">
            <div className="label">preview</div>
            <div className="mt-3 flex items-center gap-4">
              <PairedBadge ticker={f.ticker || "?"} image={preview || null} pair={stonk ? pair : null} size={56} />
              <div className="min-w-0">
                <div className="truncate font-display text-xl text-cream">{f.name || "Your coin"}</div>
                <div className="font-mono text-[13px]"><span className="text-cream">${f.ticker || "TICKER"}</span>{stonk && <><span className="text-mute"> / </span><span className="text-cyan">{pair.symbol}</span></>}</div>
              </div>
            </div>
            <p className="mt-3 line-clamp-3 min-h-[3.6em] text-[12px] leading-relaxed text-soft">{f.aim || "Its job goes here."}</p>
            <div className="mt-3 flex flex-wrap items-center gap-1.5 font-pixel text-[9px] uppercase">
              <span className="border border-line px-2 py-0.5 text-mute">brain · <span className="normal-case text-cyan">{preset?.title ?? chosen?.label ?? "—"}</span></span>
              {xLink && <span className="border border-line px-2 py-0.5 text-soft">X ✓</span>}
              {tgLink && <span className="border border-line px-2 py-0.5 text-soft">Telegram ✓</span>}
              <span className="flex items-center gap-1 border border-line px-2 py-0.5 text-soft"><Lock className="text-cyan" />site</span>
              {mock && <span className="border border-red/50 px-2 py-0.5 text-red">test mode</span>}
            </div>
          </div>

          <div className="card space-y-4 p-5">
            <div className="flex items-center gap-2 font-pixel text-[13px] uppercase text-cream"><PixelIcon name="bolt" size={16} /><span className="glow">Launch</span></div>
            <div>
              <div className="text-xs text-soft">Buy some of your own coin at launch? <span className="text-mute">(optional, goes to your wallet)</span></div>
              <div className="mt-1.5 grid grid-cols-5 gap-1.5">
                {[0, 0.1, 0.25, 0.5, 1].map((v) => (
                  <button key={v} type="button" onClick={() => setF({ ...f, devBuySol: v })} className={`notch border-2 py-1.5 font-mono text-[11px] ${f.devBuySol === v ? "border-cyan bg-cyan/10 text-cream" : "border-line text-mute hover:text-cream"}`}>{v ? `${v}` : "none"}</button>
                ))}
              </div>
            </div>
            <dl className="num space-y-1.5 text-xs">
              <div className="flex justify-between"><dt className="text-mute">Launch on StonkFun</dt><dd>{(launchCost / 1e9).toFixed(3)} SOL</dd></div>
              <div className="flex justify-between"><dt className="text-mute">Starter fuel for the agent</dt><dd>{(f.fuelSol || 0).toFixed(3)} SOL</dd></div>
              {!!f.devBuySol && <div className="flex justify-between"><dt className="text-mute">Your buy</dt><dd>{(f.devBuySol || 0).toFixed(3)} SOL</dd></div>}
              <div className="flex justify-between border-t border-line pt-2 text-sm text-cream"><dt>Total</dt><dd key={deposit} className="mc-flash">{(deposit / 1e9).toFixed(3)} SOL</dd></div>
            </dl>
            <button type="button" onClick={() => setShowMore((v) => !v)} className="text-[11px] text-mute hover:text-cream">{showMore ? "▾ Fewer options" : "▸ More options"}</button>
            {showMore && (
              <div className="slide-in space-y-3">
                <label className="block">
                  <span className="text-xs text-soft">Custom buy amount (SOL){stonk && pair.mint !== SOL_MINT ? `, swapped to ${pair.symbol}` : ""}</span>
                  <input className="input num mt-1.5 !py-1.5" type="number" step="0.05" min={0} max={50} value={f.devBuySol} onChange={(e) => setF({ ...f, devBuySol: Number(e.target.value) })} />
                </label>
                <label className="block">
                  <span className="text-xs text-soft">Starter fuel (SOL), so the agent can work before trading fees arrive</span>
                  <input className="input num mt-1.5 !py-1.5" type="number" step="0.01" min={0} max={50} value={f.fuelSol} onChange={(e) => setF({ ...f, fuelSol: Number(e.target.value) })} />
                </label>
              </div>
            )}
            {!mock && cfg?.cluster === "devnet" && (
              <div className="notch border-2 border-cyan/40 bg-cyan/5 p-3 text-xs text-soft">
                <div className="font-pixel text-[10px] uppercase text-cyan">devnet · test SOL only</div>
                <p className="mt-1">Get free SOL at <a className="link text-cream" href="https://faucet.solana.com" target="_blank" rel="noreferrer">faucet.solana.com</a>.</p>
              </div>
            )}
            <button className="btn-acid w-full" disabled={!valid || busy} onClick={submit}>{busy ? "Launching…" : !wallet.publicKey && !mock ? "Connect wallet" : `▸ Launch ${f.ticker ? `$${f.ticker}` : "it"} sealed`}</button>
            {!valid && !busy && todo.length > 0 && <p className="text-center text-[11px] text-mute">Still needs {todo.slice(0, 3).join(", ")}{todo.length > 3 ? "…" : ""}.</p>}
            {!busy && (
              <div className="seal-toggle notch border-2 border-lime/30 bg-lime/5 p-3 text-[11px] leading-relaxed text-soft">
                <div className="flex items-center gap-1.5 font-pixel text-[10px] uppercase text-cream"><Lock className="text-lime" />Sealed &amp; signed</div>
                <p className="mt-1">Your coin&apos;s details are encrypted in your browser until it goes live, so nobody can copy it first. Once live, it&apos;s signed with a post-quantum key anyone can check. If anything doesn&apos;t match, you&apos;re refunded.</p>
              </div>
            )}
            {busy && (
              <ol className="slide-in space-y-1.5 border-2 border-line bg-ink p-3 font-mono text-[11px]">
                {["Seal the details in your browser", "Approve the payment in your wallet", stonk ? `Open the seal and launch on StonkFun (${pair.symbol})` : "Open the seal and create the pool", "Sign it and wake the agent"].map((t, i) => (
                  <li key={t} className={`flex items-center gap-2 ${stage > i + 1 ? "text-lime" : stage === i + 1 ? "text-cream" : "text-mute"}`}>
                    <span className="w-4">{stage > i + 1 ? "✓" : stage === i + 1 ? <span className="flicker">▸</span> : "·"}</span>{t}
                  </li>
                ))}
                <li className="pt-1 text-cream-dim"><span className="cursor">{status}</span></li>
                <li className="h-2 border border-line"><div className="h-full bg-cream shadow-[0_0_8px_rgba(232,241,255,.6)]" style={{ width: `${(stage / 4) * 100}%`, transition: "width .4s steps(5)" }} /></li>
              </ol>
            )}
            {err && <p className="text-sm text-red">{err}</p>}
            <details className="text-xs text-soft">
              <summary className="cursor-pointer text-mute hover:text-cream">How the money works</summary>
              <ul className="mt-2 space-y-1">
                {cfg?.vanity && <li>· Your contract address will end in <span className="font-mono text-lime">…{cfg.vanity.suffix}</span>.</li>}
                {stonk
                  ? <li>· The company&apos;s treasury is the coin&apos;s creator on StonkFun, so it earns the creator share of every trade{sharePct ? <>; Quantware keeps {sharePct}% of that</> : null}.</li>
                  : <li>· Each trade pays a {split.total / 100}% fee: <span className="text-lime">{split.company / 100}% to the company</span>, {split.firmware / 100}% Quantware, {split.meteora / 100}% Meteora.</li>}
                <li>· That money pays for the agent&apos;s thinking, tools and spending.</li>
                <li>· The agent fully controls the treasury, website and business. You can&apos;t override it.</li>
              </ul>
            </details>
          </div>
        </div>
      </aside>
    </div>
  );
}

function LinkField({ icon, prefix, placeholder, value, onChange, bad, ok }: { icon: IconName; prefix: string; placeholder: string; value: string; onChange: (v: string) => void; bad: boolean; ok: string | null }) {
  return (
    <div>
      <div className={`notch flex items-center gap-2 border-2 bg-ink/60 px-3 transition ${bad ? "border-red/70" : ok ? "border-cyan/50" : "border-line focus-within:border-cream/50"}`}>
        <PixelIcon name={icon} size={12} glow={false} className="shrink-0 text-soft" />
        <span className="font-mono text-[12px] text-mute">{prefix}</span>
        <input className="min-w-0 flex-1 bg-transparent py-2.5 font-mono text-[13px] text-cream outline-none placeholder:text-mute/70" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
        {ok && <span className="text-[11px] text-cyan">✓</span>}
      </div>
      {bad && <p className="mt-1 text-[11px] text-red">That doesn&apos;t look like a {prefix.startsWith("x") ? "X handle or link" : "Telegram link"}.</p>}
    </div>
  );
}
