// Step 2 of launch: verify the deposit, create the Meteora DBC pool with the treasury as creator,
// then wake the agent for its first shift.
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { handle, ok, fail } from "@/lib/http";
import { getCompany, launch, verifyDeposit } from "@/lib/treasury";
import { emit, record } from "@/lib/feed";
import { isLive } from "@/lib/env";
import { mockSig } from "@/lib/signer";
import { startShiftNow } from "@/lib/tick";
import { refundLaunch, retryLaunch } from "@/lib/recovery";
import { reveal, SEAL_MEMO_PREFIX } from "@/lib/seal";
import { findModel } from "@/lib/models";
import { slugify } from "@/lib/slug";
import { RESERVED_SUBDOMAINS } from "@/lib/sites";
import { connection } from "@/lib/solana";

/** True if the (confirmed) deposit transaction carries this exact memo. */
async function depositHasMemo(sig: string, text: string): Promise<boolean> {
  const tx = await connection().getParsedTransaction(sig, { maxSupportedTransactionVersion: 0, commitment: "confirmed" });
  return !!tx?.transaction.message.instructions.some((ix) => "parsed" in ix && (ix.program === "spl-memo" || ix.programId.toBase58() === "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr") && ix.parsed === text);
}

export const runtime = "nodejs";
export const maxDuration = 60;

const Body = z.object({ id: z.string(), signature: z.string().min(4), /** sealed launches: the 32-byte key, hex */ sealKey: z.string().optional() });

export const POST = handle(async (req: Request) => {
  const { id, signature, sealKey } = Body.parse(await req.json());
  const c = await getCompany(id);
  if (c.status === "LIVE") return ok({ slug: c.slug, status: c.status });
  if (c.status === "FAILED" && c.fundingSig) {
    const l = await retryLaunch(c.id);
    return ok({ slug: l.slug, status: l.status });
  }
  if (c.status !== "PENDING_FUNDING") return fail(409, `company is ${c.status}`);

  const sig = isLive() ? signature : mockSig();
  const received = await verifyDeposit(sig, c.creatorWallet, c.treasuryPubkey, c.requiredLamports);
  const moved = await db.update(schema.companies).set({ status: "LAUNCHING", fundingSig: sig })
    .where(and(eq(schema.companies.id, c.id), eq(schema.companies.status, "PENDING_FUNDING"))).returning({ id: schema.companies.id });
  if (!moved.length) return fail(409, "already confirming");

  await record(c.id, "FUNDING", received, "creator deposit", sig);
  await emit(c.id, "TREASURY", "Treasury funded", `Creator deposited ${(received / 1e9).toFixed(4)} SOL.`, sig);

  // sealed launch: open the details now, at the last moment. If they don't match, refund and stop.
  if (c.sealCommit && !c.sealRevealedAt) {
    try {
      if (!sealKey) throw new Error("this launch is sealed: the key is missing");
      if (isLive() && !(await depositHasMemo(sig, `${SEAL_MEMO_PREFIX}${c.sealCommit}`))) throw new Error("the deposit doesn't carry the seal commitment");
      const { details, image, mime } = reveal(c.sealedBlob ?? "", sealKey);
      const model = await findModel(details.model);
      if (!model) throw new Error("that model isn't available any more");
      const base = RESERVED_SUBDOMAINS.has(slugify(details.ticker)) ? `${slugify(details.ticker)}-co` : slugify(details.ticker);
      let slug = base;
      for (let i = 2; await db.query.companies.findFirst({ where: eq(schema.companies.slug, slug) }); i++) slug = `${base}-${i}`;
      await db.update(schema.companies).set({
        slug, name: details.name, ticker: details.ticker, aim: details.aim, tagline: details.aim.slice(0, 140), twitter: details.twitter || null, telegram: details.telegram || null,
        model: model.id, modelLabel: model.label, image, imageMime: mime, sealKey, sealedBlob: null, sealRevealedAt: new Date(),
      }).where(eq(schema.companies.id, c.id));
      await emit(c.id, "SYSTEM", "Seal opened", `The details matched the commitment ${c.sealCommit.slice(0, 16)}… made before launch.`);
    } catch (e) {
      const why = (e as Error).message;
      await db.update(schema.companies).set({ status: "FAILED", launchError: `sealed launch: ${why}` }).where(eq(schema.companies.id, c.id));
      const refund = await refundLaunch(c.id, `sealed launch: ${why}`).catch(() => null);
      return fail(400, `${why}. ${refund ? "Your deposit was refunded." : "Your deposit will be refunded automatically."}`);
    }
  }
  const l = await launch(c.id);
  startShiftNow(l.id); // first shift starts immediately
  return ok({ slug: l.slug, status: l.status, launchSig: l.launchSig });
});
