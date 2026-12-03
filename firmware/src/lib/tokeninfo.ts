// Display info for quote tokens (logo, proper-case symbol, name, price, 24h move) from Jupiter's public token API.
// StonkFun's pair list has no images and upper-cases symbols (NVDAX), so the launch page enriches it here.
// Best effort: any failure just leaves the StonkFun fields as they are.

export type TokenInfo = { icon: string | null; symbol: string | null; name: string | null; usdPrice: number | null; change24h: number | null };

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
  for (let i = 0; i < need.length; i += 100) {
    const chunk = need.slice(i, i + 100);
    try {
      const r = await fetch(`${base()}/search?query=${chunk.join(",")}`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(8_000) });
      if (!r.ok) throw new Error(String(r.status));
      const rows = (await r.json()) as Record<string, unknown>[];
      const seen = new Set<string>();
      for (const t of Array.isArray(rows) ? rows : []) {
        const id = str(t.id);
        if (!id) continue;
        const stats = (t.stats24h ?? {}) as Record<string, unknown>;
        const v: TokenInfo = { icon: str(t.icon), symbol: str(t.symbol), name: str(t.name), usdPrice: num(t.usdPrice), change24h: num(stats.priceChange) };
        cache.set(id, { at: Date.now(), v });
        out.set(id, v);
        seen.add(id);
      }
      for (const m of chunk) if (!seen.has(m)) cache.set(m, { at: Date.now(), v: null });
    } catch { /* leave these mints un-enriched; try again next time */ }
  }
  return out;
}

/** Which shelf a StonkFun quote token sits on in the launch picker. */
export function pairGroup(category: string | null, mint: string): "stocks" | "preipo" | "crypto" | "other" {
  const c = (category ?? "").toLowerCase();
  if (mint === "So11111111111111111111111111111111111111112") return "crypto";
  if (["xstock", "stock", "backpack", "equity"].includes(c)) return "stocks";
  if (["prestock", "tessera", "preipo", "private"].includes(c)) return "preipo";
  if (["solana", "currency", "crypto", "leverage", "stable"].includes(c)) return "crypto";
  return "other";
}
