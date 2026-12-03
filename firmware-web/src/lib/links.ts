// (mirror of firmware/src/lib/links.ts) Social links a creator can attach to a coin. They go into the token's metadata (wallets, Jupiter, DEX screeners)
// and onto its page. The website is never set by the creator: it's always the coin's own Quantware page.

/** "@name", "name", "x.com/name" or "twitter.com/name" → "https://x.com/name". Community and status links are kept. */
export function normalizeX(raw: string | null | undefined): string | null {
  const s = (raw ?? "").trim();
  if (!s) return null;
  const handle = s.match(/^@?([A-Za-z0-9_]{1,15})$/);
  if (handle) return `https://x.com/${handle[1]}`;
  const m = s.match(/^(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x|twitter)\.com\/([^\s?#]{1,120})/i);
  return m ? `https://x.com/${m[1].replace(/\/+$/, "")}` : null;
}

/** "@name", "name" or "t.me/name" → "https://t.me/name". Invite links (t.me/+abc) are kept. */
export function normalizeTelegram(raw: string | null | undefined): string | null {
  const s = (raw ?? "").trim();
  if (!s) return null;
  const handle = s.match(/^@?([A-Za-z0-9_]{4,32})$/);
  if (handle) return `https://t.me/${handle[1]}`;
  const m = s.match(/^(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me)\/([A-Za-z0-9_+\/-]{3,100})/i);
  return m ? `https://t.me/${m[1].replace(/\/+$/, "")}` : null;
}

export const X_LINK = /^https:\/\/x\.com\/[^\s?#]{1,120}$/;
export const TG_LINK = /^https:\/\/t\.me\/[A-Za-z0-9_+\/-]{3,100}$/;

/** Same rule the server uses for the coin's locked website path. */
export const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32) || "co";
