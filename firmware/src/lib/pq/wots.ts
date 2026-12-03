// Post-quantum signatures for launch attestations: Winternitz one-time signatures (WOTS, w=16, SHA-256)
// under a Merkle tree of 2^H one-time keys (XMSS-style). Security rests only on SHA-256, which quantum computers
// don't meaningfully break. Every hash is "tweaked" with a public seed and a position, so one-time keys can't be
// attacked in bulk. Each leaf signs exactly one message, ever (see ./identity.ts for the leaf ledger).
//
// Pure functions over an injected SHA-256 so the server (node:crypto) and the browser (WebCrypto, async, in
// firmware-web/src/lib/pq.ts) follow byte-for-byte the same rules. Keep the two files in step.
import { createHash, createHmac } from "crypto";

export const PARAMS = { n: 32, w: 16, len1: 64, len2: 3, len: 67, height: 10, version: 1 } as const;
export const LEAVES = 1 << PARAMS.height;

const sha256 = (...parts: Uint8Array[]) => { const h = createHash("sha256"); for (const p of parts) h.update(p); return new Uint8Array(h.digest()); };
const u32 = (...xs: number[]) => { const b = new Uint8Array(4 * xs.length); const v = new DataView(b.buffer); xs.forEach((x, i) => v.setUint32(4 * i, x >>> 0)); return b; };

// address words: [tree, leaf, chain, step]; special chains mark the leaf compression and the tree nodes
const LEAF_PK = 0xffff_fff0;
const NODE = 0xffff_fff1;

/** One step up a hash chain, bound to (tree, leaf, chain, step). */
const F = (pub: Uint8Array, tree: number, leaf: number, chain: number, step: number, x: Uint8Array) => sha256(pub, u32(tree, leaf, chain, step), x);

function chain(pub: Uint8Array, tree: number, leaf: number, i: number, x: Uint8Array, from: number, steps: number) {
  let v = x;
  for (let s = from; s < from + steps; s++) v = F(pub, tree, leaf, i, s, v);
  return v;
}

/** The 67 base-16 digits signed: the 64 nibbles of the digest, then a 3-digit checksum (sum of 15 − d). */
export function digits(digest: Uint8Array): number[] {
  if (digest.length !== 32) throw new Error("digest must be 32 bytes");
  const d: number[] = [];
  for (const b of digest) d.push(b >> 4, b & 15);
  const csum = d.reduce((a, x) => a + (15 - x), 0); // ≤ 960, fits 3 nibbles
  d.push((csum >> 8) & 15, (csum >> 4) & 15, csum & 15);
  return d;
}

export type Identity = { seed: Uint8Array; pub: Uint8Array };

/** Identity from a 32-byte master secret: one secret seed for keys, one public seed for tweaks. */
export function identityFrom(master: Uint8Array): Identity {
  const mac = (s: string) => new Uint8Array(createHmac("sha256", master).update(s).digest());
  // Labels keep the original project name on purpose: changing them would change the published signing root.
  return { seed: mac("stonkware-pq-v1:seed"), pub: mac("stonkware-pq-v1:pub") };
}

const sk = (id: Identity, tree: number, leaf: number, i: number) =>
  new Uint8Array(createHmac("sha256", id.seed).update(u32(tree, leaf, i)).digest());

/** Leaf = hash of the 67 chain ends (the one-time public key, compressed). */
function leafHash(id: Identity, tree: number, leaf: number): Uint8Array {
  const ends: Uint8Array[] = [];
  for (let i = 0; i < PARAMS.len; i++) ends.push(chain(id.pub, tree, leaf, i, sk(id, tree, leaf, i), 0, PARAMS.w - 1));
  return sha256(id.pub, u32(tree, leaf, LEAF_PK, 0), ...ends);
}

const node = (pub: Uint8Array, tree: number, level: number, index: number, l: Uint8Array, r: Uint8Array) => sha256(pub, u32(tree, level, NODE, index), l, r);

/** The whole Merkle tree for one tree index: levels[0] = leaves … levels[H] = [root]. ~1M hashes; cache it. */
export function buildTree(id: Identity, tree: number): Uint8Array[][] {
  const levels: Uint8Array[][] = [[]];
  for (let l = 0; l < LEAVES; l++) levels[0].push(leafHash(id, tree, l));
  for (let h = 1; h <= PARAMS.height; h++) {
    const prev = levels[h - 1], cur: Uint8Array[] = [];
    for (let i = 0; i < prev.length / 2; i++) cur.push(node(id.pub, tree, h, i, prev[2 * i], prev[2 * i + 1]));
    levels.push(cur);
  }
  return levels;
}

export type Signature = { tree: number; leaf: number; wots: Uint8Array[]; path: Uint8Array[] };

/** Sign a 32-byte digest with one leaf. The caller must never use that leaf again. */
export function sign(id: Identity, levels: Uint8Array[][], tree: number, leaf: number, digest: Uint8Array): Signature {
  const d = digits(digest);
  const wots = d.map((di, i) => chain(id.pub, tree, leaf, i, sk(id, tree, leaf, i), 0, di));
  const path: Uint8Array[] = [];
  for (let h = 0, i = leaf; h < PARAMS.height; h++, i >>= 1) path.push(levels[h][i ^ 1]);
  return { tree, leaf, wots, path };
}

/** Root the signature commits to, or throws if it's malformed. Compare the result with the published root. */
export function recoverRoot(pub: Uint8Array, sig: Signature, digest: Uint8Array): Uint8Array {
  if (sig.wots.length !== PARAMS.len || sig.path.length !== PARAMS.height) throw new Error("malformed signature");
  if (!(sig.leaf >= 0 && sig.leaf < LEAVES)) throw new Error("leaf out of range");
  const d = digits(digest);
  const ends = sig.wots.map((s, i) => chain(pub, sig.tree, sig.leaf, i, s, d[i], PARAMS.w - 1 - d[i]));
  let v = sha256(pub, u32(sig.tree, sig.leaf, LEAF_PK, 0), ...ends);
  for (let h = 0, i = sig.leaf; h < PARAMS.height; h++, i >>= 1) {
    v = i & 1 ? node(pub, sig.tree, h + 1, i >> 1, sig.path[h], v) : node(pub, sig.tree, h + 1, i >> 1, v, sig.path[h]);
  }
  return v;
}

export const hex = (b: Uint8Array) => Buffer.from(b).toString("hex");
export const unhex = (s: string) => new Uint8Array(Buffer.from(s, "hex"));
export const sigToJson = (s: Signature) => ({ tree: s.tree, leaf: s.leaf, wots: s.wots.map(hex), path: s.path.map(hex) });
export const sigFromJson = (j: { tree: number; leaf: number; wots: string[]; path: string[] }): Signature => ({ tree: j.tree, leaf: j.leaf, wots: j.wots.map(unhex), path: j.path.map(unhex) });

/** Stable JSON: keys sorted, no whitespace. The launch digest is SHA-256 of this. */
export function canonical(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(",")}}`;
}
export const digestOf = (v: unknown) => sha256(new TextEncoder().encode(canonical(v)));
