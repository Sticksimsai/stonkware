// Quantware's post-quantum signing identity and launch attestations.
//
// The identity is a forest of Merkle trees (2^10 one-time WOTS keys each) derived from VAULT_KEY. Every launch's
// public details are signed with the next unused leaf, the leaf is recorded so it can never sign again, and the
// digest + tree root are anchored on Solana in a memo sent from the company's treasury. Anyone can re-check a
// launch in the browser (firmware-web/src/lib/pq.ts) with no help from this server: rebuild the digest from the
// company's public fields, verify the WOTS chains, climb the Merkle path and compare with the anchored root.
import { createHash } from "crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { Transaction, TransactionInstruction, PublicKey } from "@solana/web3.js";
import { db, schema } from "@/db";
import { isLive } from "@/lib/env";
import { derivedSecret } from "@/lib/vault";
import { signAndSend, PROGRAMS } from "@/lib/signer";
import { LEAVES, PARAMS, buildTree, canonical, digestOf, hex, identityFrom, recoverRoot, sign, sigToJson, type Identity } from "./wots";

const A = schema.pqAttestations;
type Company = typeof schema.companies.$inferSelect;

let ident: Identity | null = null;
const trees = new Map<number, Uint8Array[][]>();
const identity = () => (ident ??= identityFrom(derivedSecret("pq-identity-v1")));
function tree(t: number) {
  let lv = trees.get(t);
  if (!lv) { lv = buildTree(identity(), t); trees.set(t, lv); }
  return lv;
}
export const rootOf = (t: number) => hex(tree(t)[PARAMS.height][0]);

/** Public half of the identity: what a verifier needs. `address` is a short handle for tree 0's root. */
export function publicIdentity(usedTrees = 1) {
  const roots = Array.from({ length: Math.max(1, usedTrees) }, (_, t) => rootOf(t));
  return {
    scheme: "WOTS (w=16, SHA-256) + Merkle", params: PARAMS, leavesPerTree: LEAVES,
    pubSeed: hex(identity().pub), roots,
    address: `pq1${createHash("sha256").update(roots[0]).digest("hex").slice(0, 38)}`,
  };
}

/** Reserve the next one-time key. The row exists before signing, so a crash can burn a leaf but never reuse one. */
async function reserveLeaf(companyId: string, kind: string): Promise<{ id: string; tree: number; leaf: number }> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const [last] = await db.select({ tree: A.tree, leaf: A.leaf }).from(A).orderBy(desc(sql`${A.tree} * ${LEAVES} + ${A.leaf}`)).limit(1);
    const next = last ? last.tree * LEAVES + last.leaf + 1 : 0;
    const t = Math.floor(next / LEAVES), l = next % LEAVES;
    try {
      const [row] = await db.insert(A).values({ companyId, kind, tree: t, leaf: l }).returning({ id: A.id });
      return { id: row.id, tree: t, leaf: l };
    } catch { /* someone else took it; try the next one */ }
  }
  throw new Error("couldn't reserve a post-quantum key");
}

/** The exact fields a launch attestation covers. firmware-web rebuilds this from the public company API. */
export function launchPayload(c: Pick<Company, "name" | "ticker" | "aim" | "model" | "twitter" | "telegram" | "quoteMint" | "creatorWallet" | "mintPubkey" | "treasuryPubkey" | "sealCommit"> & { image: Buffer | Uint8Array | null }) {
  return {
    v: 1, kind: "launch",
    name: c.name, ticker: c.ticker, aim: c.aim, model: c.model, twitter: c.twitter || null, telegram: c.telegram || null,
    quoteMint: c.quoteMint || null, creatorWallet: c.creatorWallet, mint: c.mintPubkey, treasury: c.treasuryPubkey,
    image: c.image && c.image.length ? createHash("sha256").update(c.image).digest("hex") : null,
    seal: c.sealCommit || null,
  };
}

export const memoText = (digest: string, root: string, t: number, l: number) => `quantware:pq:v1 launch d=${digest} root=${root} leaf=${t}.${l}`;

/** Sign a live company's launch and anchor it on-chain. Safe to call twice: it signs only once. */
export async function attestLaunch(c: Company): Promise<{ digest: string; root: string; memoSig: string | null }> {
  const existing = await db.query.pqAttestations.findFirst({ where: and(eq(A.companyId, c.id), eq(A.kind, "launch")) });
  if (existing?.signature) return { digest: existing.digest, root: existing.root, memoSig: existing.memoSig };

  const payload = launchPayload(c);
  const digest = digestOf(payload);
  const slot = existing ?? (await reserveLeaf(c.id, "launch"));
  const lv = tree(slot.tree);
  const sig = sign(identity(), lv, slot.tree, slot.leaf, digest);
  const root = lv[PARAMS.height][0];
  // self-check before publishing
  if (hex(recoverRoot(identity().pub, sig, digest)) !== hex(root)) throw new Error("post-quantum self-check failed");
  await db.update(A).set({ payload: canonical(payload), digest: hex(digest), signature: JSON.stringify(sigToJson(sig)), root: hex(root) }).where(eq(A.id, slot.id));

  let memoSig: string | null = null;
  try {
    memoSig = await anchor(c, memoText(hex(digest), hex(root), slot.tree, slot.leaf));
    await db.update(A).set({ memoSig }).where(eq(A.id, slot.id));
  } catch (e) { console.error(`[pq] anchor $${c.ticker}:`, (e as Error).message); }
  return { digest: hex(digest), root: hex(root), memoSig };
}

/** Write a memo from the company's treasury (costs only the network fee). */
async function anchor(c: Company, text: string): Promise<string> {
  if (!isLive()) return `mock-memo-${Date.now()}`;
  const ix = new TransactionInstruction({ programId: new PublicKey(PROGRAMS.memo), keys: [], data: Buffer.from(text, "utf8") });
  return signAndSend({ treasurySealed: c.treasurySecretEnc, treasuryPubkey: c.treasuryPubkey, tx: new Transaction().add(ix), intent: { kind: "memo" } });
}

/** Anchor any signed launches whose memo didn't land (e.g. the treasury was briefly empty). */
export async function retryAnchors(): Promise<number> {
  const rows = await db.select().from(A).where(and(eq(A.kind, "launch"), sql`${A.memoSig} is null`, sql`${A.signature} != ''`)).limit(5);
  let n = 0;
  for (const r of rows) {
    if (!r.companyId) continue;
    const c = await db.query.companies.findFirst({ where: eq(schema.companies.id, r.companyId) });
    if (!c || c.status !== "LIVE") continue;
    try {
      const memoSig = await anchor(c, memoText(r.digest, r.root, r.tree, r.leaf));
      await db.update(A).set({ memoSig }).where(eq(A.id, r.id));
      n++;
    } catch { /* next time */ }
  }
  return n;
}

export async function launchAttestation(companyId: string) {
  return db.query.pqAttestations.findFirst({ where: and(eq(A.companyId, companyId), eq(A.kind, "launch")) });
}
export async function treesUsed(): Promise<number> {
  const [r] = await db.select({ t: sql<number>`max(${A.tree})` }).from(A);
  return (r?.t ?? 0) + 1;
}
