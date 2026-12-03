// Quote tokens a new coin can pair with on StonkFun (proxied + cached; StonkFun's API has no CORS).
import { env, isLive } from "@/lib/env";
import { handle, ok } from "@/lib/http";
import { launchPairs, type Pair } from "@/lib/stonkfun";
import { WSOL_MINT } from "@/lib/jupiter";
import { pairGroup, tidyName, tokenInfo } from "@/lib/tokeninfo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SOL: Pair = { mint: WSOL_MINT, symbol: "SOL", name: "Solana", image: null, decimals: 9, tokenProgram: null, category: "crypto", launchable: true, launchLabReady: true };
// mock mode / API down: a small offline list so the launch form still works locally
const OFFLINE: Pair[] = [
  SOL,
  { mint: "mock-nvdax", symbol: "NVDAx", name: "NVIDIA (mock)", image: null, decimals: 8, tokenProgram: null, category: "stock", launchable: true, launchLabReady: true },
  { mint: "mock-tslax", symbol: "TSLAx", name: "Tesla (mock)", image: null, decimals: 8, tokenProgram: null, category: "stock", launchable: true, launchLabReady: true },
  { mint: "mock-spyx", symbol: "SPYx", name: "S&P 500 (mock)", image: null, decimals: 8, tokenProgram: null, category: "stock", launchable: true, launchLabReady: true },
];

// The enriched list is cached: fresh for a minute, then served stale while it refreshes in the background.
let last: { at: number; body: Record<string, unknown> } | null = null;
let refreshing: Promise<void> | null = null;

async function build(): Promise<Record<string, unknown>> {
  try {
    const pairs = await launchPairs();
    // SOL first, then StonkFun's order
    const list = [SOL, ...pairs.filter((p) => p.mint !== WSOL_MINT)];
    return { venue: "stonkfun", pairs: await enrich(list), source: "stonkfun" };
  } catch (e) {
    if (isLive()) throw new Error(`StonkFun pairs unavailable: ${(e as Error).message.slice(0, 120)}`);
    return { venue: "stonkfun", pairs: await enrich(OFFLINE), source: "offline" };
  }
}
function refresh() {
  refreshing ??= build().then((body) => { last = { at: Date.now(), body }; }).catch(() => {}).finally(() => { refreshing = null; });
  return refreshing;
}

export const GET = handle(async () => {
  if (env.launchVenue !== "stonkfun") return ok({ venue: env.launchVenue, pairs: [SOL] });
  if (last && Date.now() - last.at < 60_000) return ok(last.body);
  if (last) { void refresh(); return ok(last.body); }
  const body = await build();
  last = { at: Date.now(), body };
  return ok(body);
});

/** Add logo, proper-case symbol, full name, price and 24h move (Jupiter), plus the picker shelf. */
async function enrich(pairs: Pair[]) {
  // community coins ("custom") aren't offered in the picker, so don't spend requests on them
  const info = await tokenInfo(pairs.filter((p) => !p.mint.startsWith("mock-") && p.category !== "custom").map((p) => p.mint));
  return pairs.map((p) => {
    const t = info.get(p.mint);
    // Jupiter's symbol is the token's own (NVDAx, AAPLx); StonkFun upper-cases and sometimes respells them
    const symbol = p.mint === WSOL_MINT ? "SOL" : t?.symbol ?? p.symbol;
    return {
      ...p,
      symbol,
      name: p.mint === WSOL_MINT ? "Solana" : tidyName(t?.name ?? p.name),
      image: p.image ?? t?.icon ?? null,
      usdPrice: t?.usdPrice ?? null,
      change24h: t?.change24h ?? null,
      group: pairGroup(p.category, p.mint, t?.tags),
    };
  });
}
