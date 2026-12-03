// Display info for quote tokens (logo, proper-case symbol, name, price, 24h move) from Jupiter's public token API.
// StonkFun's pair list has no images and upper-cases symbols (NVDAX), so the launch page enriches it here.
// Best effort: any failure just leaves the StonkFun fields as they are.

export type TokenInfo = { icon: string | null; symbol: string | null; name: string | null; usdPrice: number | null; change24h: number | null; tags: string[] };

const TTL = 5 * 60_000;
const cache = new Map<string, { at: number; v: TokenInfo | null }>();
const base = () => (process.env.JUPITER_TOKENS_URL || "https://lite-api.jup.ag/tokens/v2").replace(/\/+$/, "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown) => (typeof v === "string" && v ? v : null);

/** Info for up to a few hundred mints, keyed by mint. Cached for 5 minutes. */
export async function tokenInfo(mints: string[]): Promise<Map<string, TokenInfo>> {
  const out = new Map<string, TokenInfo>();
  const need: string[] = [];
  for (const m of new Set(mints)) {
    const hit = cache.get(m);
    if (hit && Date.now() - hit.at < TTL) { if (hit.v) out.set(m, hit.v); } else need.push(m);
  }
  // 50 mints a request, one at a time, with one retry: bigger or parallel requests get refused
  for (let i = 0; i < need.length; i += 50) {
    if (i) await new Promise((res) => setTimeout(res, 400)); // stay under the public rate limit
    const chunk = need.slice(i, i + 50);
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const r = await fetch(`${base()}/search?query=${chunk.join(",")}`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(8_000) });
        if (!r.ok) throw new Error(String(r.status));
        const rows = (await r.json()) as Record<string, unknown>[];
        const seen = new Set<string>();
        for (const t of Array.isArray(rows) ? rows : []) {
          const id = str(t.id);
          if (!id || !chunk.includes(id)) continue;
          const stats = (t.stats24h ?? {}) as Record<string, unknown>;
          const tags = Array.isArray(t.tags) ? (t.tags as unknown[]).filter((x): x is string => typeof x === "string") : [];
          const v: TokenInfo = { icon: str(t.icon), symbol: str(t.symbol), name: str(t.name), usdPrice: num(t.usdPrice), change24h: num(stats.priceChange), tags };
          cache.set(id, { at: Date.now(), v });
          out.set(id, v);
          seen.add(id);
        }
        // unknown to Jupiter: remember for a minute, not five
        for (const m of chunk) if (!seen.has(m)) cache.set(m, { at: Date.now() - TTL + 60_000, v: null });
        break;
      } catch {
        if (attempt === 0) await new Promise((res) => setTimeout(res, 1500));
      }
    }
  }
  return out;
}

/** Which shelf a StonkFun quote token sits on in the launch picker. Jupiter's tags win over StonkFun's category,
 * which files some crypto (DOGE, TAO…) under "backpack" next to the stocks. */
export function pairGroup(category: string | null, mint: string, tags: string[] = []): "stocks" | "preipo" | "crypto" | "other" {
  const c = (category ?? "").toLowerCase();
  if (mint === "So11111111111111111111111111111111111111112") return "crypto";
  if (["prestock", "tessera", "preipo", "private"].includes(c)) return "preipo";
  const t = new Set(tags.map((x) => x.toLowerCase()));
  const isStock = t.has("stocks") || t.has("xstocks") || t.has("equities");
  if (isStock || c === "xstock" || c === "stock" || c === "equity") return "stocks";
  if (c === "backpack" && !tags.length) return "stocks"; // no Jupiter data: Backpack lists mostly stocks
  if (["backpack", "solana", "currency", "crypto", "leverage", "stable"].includes(c)) return "crypto";
  return "other";
}

/** Tidy a token name for display: "Micron Technology - Backpack Securities" → "Micron Technology". */
export const tidyName = (n: string) => n.replace(/\s*-\s*Backpack Securities$/i, "").replace(/,?\s*(Inc\.?|Corp\.?)?\s*(Common Stock|Ordinary Shares)$/i, "").trim();
