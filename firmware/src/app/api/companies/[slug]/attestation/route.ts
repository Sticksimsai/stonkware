// A company's post-quantum launch attestation and (for sealed launches) the seal, with everything a browser needs
// to re-check both on its own: the signed payload, signature, Merkle path, root, and the on-chain anchors.
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { explorer } from "@/lib/env";
import { fail, handle, ok } from "@/lib/http";
import { launchAttestation, publicIdentity, treesUsed } from "@/lib/pq/attest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = handle(async (_req: Request, { params }: { params: { slug: string } }) => {
  const c = await db.query.companies.findFirst({ where: eq(schema.companies.slug, params.slug) });
  if (!c || c.status === "ARCHIVED") return fail(404, "not found");
  const a = c.status === "LIVE" ? await launchAttestation(c.id) : null;
  const seal = c.sealCommit
    ? { commit: c.sealCommit, revealed: !!c.sealRevealedAt, revealedAt: c.sealRevealedAt, key: c.sealRevealedAt ? c.sealKey : null,
        depositSig: c.fundingSig, depositUrl: c.fundingSig && !c.fundingSig.startsWith("mock") ? explorer("tx", c.fundingSig) : null, sealedAt: c.createdAt }
    : null;
  return ok({
    signed: !!a?.signature,
    attestation: a?.signature
      ? { payload: a.payload, digest: a.digest, signature: JSON.parse(a.signature), root: a.root, tree: a.tree, leaf: a.leaf,
          memoSig: a.memoSig, memoUrl: a.memoSig && !a.memoSig.startsWith("mock") ? explorer("tx", a.memoSig) : null, signedAt: a.createdAt }
      : null,
    seal,
    identity: a?.signature ? publicIdentity(await treesUsed()) : null,
  });
});
