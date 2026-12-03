"use client";
// In-browser verifier for Quantware's post-quantum launch attestations and sealed launches.
// Mirrors firmware/src/lib/pq/wots.ts and firmware/src/lib/seal.ts byte for byte, using WebCrypto only: no help
// from the Quantware server is needed to decide whether a launch checks out.

export const PARAMS = { n: 32, w: 16, len1: 64, len2: 3, len: 67, height: 10 } as const;
const LEAF_PK = 0xffff_fff0;
const NODE = 0xffff_fff1;

const enc = new TextEncoder();
export const unhex = (s: string) => Uint8Array.from(s.match(/../g) ?? [], (b) => parseInt(b, 16));
export const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");

async function sha256(...parts: Uint8Array[]): Promise<Uint8Array> {
  const len = parts.reduce((a, p) => a + p.length, 0);
  const all = new Uint8Array(len);
  let o = 0;
  for (const p of parts) { all.set(p, o); o += p.length; }
  return new Uint8Array(await crypto.subtle.digest("SHA-256", all));
}
const u32 = (...xs: number[]) => { const b = new Uint8Array(4 * xs.length); const v = new DataView(b.buffer); xs.forEach((x, i) => v.setUint32(4 * i, x >>> 0)); return b; };

async function chain(pub: Uint8Array, tree: number, leaf: number, i: number, x: Uint8Array, from: number, steps: number) {
  let v = x;
  for (let s = from; s < from + steps; s++) v = await sha256(pub, u32(tree, leaf, i, s), v);
  return v;
}

export function digits(digest: Uint8Array): number[] {
  const d: number[] = [];
  for (const b of digest) d.push(b >> 4, b & 15);
  const csum = d.reduce((a, x) => a + (15 - x), 0);
  d.push((csum >> 8) & 15, (csum >> 4) & 15, csum & 15);
  return d;
}

export type SigJson = { tree: number; leaf: number; wots: string[]; path: string[] };

/** WOTS chains → one-time public key → leaf. */
export async function leafFromSignature(pubHex: string, sig: SigJson, digestHex: string): Promise<Uint8Array> {
  if (sig.wots.length !== PARAMS.len || sig.path.length !== PARAMS.height) throw new Error("malformed signature");
  const pub = unhex(pubHex), d = digits(unhex(digestHex));
  const ends: Uint8Array[] = [];
  for (let i = 0; i < PARAMS.len; i++) ends.push(await chain(pub, sig.tree, sig.leaf, i, unhex(sig.wots[i]), d[i], PARAMS.w - 1 - d[i]));
  return sha256(pub, u32(sig.tree, sig.leaf, LEAF_PK, 0), ...ends);
}

/** Leaf → root along the Merkle authentication path. */
export async function climb(pubHex: string, sig: SigJson, leafHash: Uint8Array): Promise<Uint8Array> {
  const pub = unhex(pubHex);
  let v = leafHash;
  for (let h = 0, i = sig.leaf; h < PARAMS.height; h++, i >>= 1) {
    const sib = unhex(sig.path[h]);
    v = i & 1 ? await sha256(pub, u32(sig.tree, h + 1, NODE, i >> 1), sib, v) : await sha256(pub, u32(sig.tree, h + 1, NODE, i >> 1), v, sib);
  }
  return v;
}

export function canonical(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(",")}}`;
}
export const digestHex = async (v: unknown) => hex(await sha256(enc.encode(canonical(v))));

export async function sha256Bytes(b: Uint8Array) { return hex(await sha256(b)); }

/** Launch payload rebuilt from the company's public fields (must match firmware/src/lib/pq/attest.ts). */
export function launchPayload(c: {
  name: string; ticker: string; aim: string; model: string; twitter: string | null; telegram?: string | null; quoteMint?: string | null;
  creatorWallet: string; mintPubkey: string; treasuryPubkey: string;
}, imageHash: string | null, seal: string | null) {
  return {
    v: 1, kind: "launch", name: c.name, ticker: c.ticker, aim: c.aim, model: c.model, twitter: c.twitter || null, telegram: c.telegram || null,
    quoteMint: c.quoteMint || null, creatorWallet: c.creatorWallet, mint: c.mintPubkey, treasury: c.treasuryPubkey,
    image: imageHash, seal,
  };
}

// ── sealed launches ──

export type SealedDetails = { v: 1; name: string; ticker: string; aim: string; model: string; twitter: string | null; telegram: string | null; image: string | null };

/** SHA-256(key ‖ canonical details), hex. */
export const commitOf = async (key: Uint8Array, d: SealedDetails) => hex(await sha256(key, enc.encode(canonical(d))));

const b64 = (b: Uint8Array) => { let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };

/** Encrypt a launch's details (and image) under a fresh key. Returns what to send, the key, and the commitment. */
export async function sealLaunch(d: Omit<SealedDetails, "v" | "image">, image: File | null) {
  const key = crypto.getRandomValues(new Uint8Array(32));
  const k = await crypto.subtle.importKey("raw", key, "AES-GCM", false, ["encrypt"]);
  const imgBytes = image ? new Uint8Array(await image.arrayBuffer()) : null;
  const details: SealedDetails = { v: 1, ...d, twitter: d.twitter || null, telegram: d.telegram || null, image: imgBytes ? await sha256Bytes(imgBytes) : null };
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, enc.encode(canonical(details))));
  let img: { ct: string; iv: string; mime: string } | undefined;
  if (imgBytes && image) {
    const iv2 = crypto.getRandomValues(new Uint8Array(12));
    img = { ct: b64(new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv2 }, k, imgBytes))), iv: b64(iv2), mime: image.type };
  }
  const commit = await commitOf(key, details);
  return { blob: { commit, ct: b64(ct), iv: b64(iv), ...(img ? { img } : {}) }, key: hex(key), commit };
}

export const SEAL_MEMO_PREFIX = "quantware:seal:v1 ";
export const PQ_MEMO_PREFIX = "quantware:pq:v1 launch ";
