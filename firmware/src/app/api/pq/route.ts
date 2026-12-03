// Quantware's post-quantum signing identity (public half): scheme, parameters, public seed and tree roots.
import { handle, ok } from "@/lib/http";
import { publicIdentity, treesUsed } from "@/lib/pq/attest";
import { db, schema } from "@/db";
import { sql } from "drizzle-orm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  const [n] = await db.select({ n: sql<number>`count(*)` }).from(schema.pqAttestations).where(sql`${schema.pqAttestations.signature} != ''`);
  return ok({ ...publicIdentity(await treesUsed()), signedLaunches: n?.n ?? 0 });
});
