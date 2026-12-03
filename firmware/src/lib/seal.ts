// Sealed launches: the creator's browser encrypts the coin's details (AES-256-GCM, a fresh random key) and commits
// to them with SHA-256(key ‖ canonical details). The commitment rides on-chain in the deposit transaction's memo, so
// it's public and timestamped before anything is revealed. The server holds only ciphertext until the creator
// sends the key with the confirmed deposit; it then decrypts, checks every field against the commitment and
// launches. The key is published afterwards, so anyone can re-check the commitment (firmware-web/src/lib/pq.ts).
import { createDecipheriv, createHash } from "crypto";
import { z } from "zod";
import { canonical } from "@/lib/pq/wots";
import { TG_LINK, X_LINK } from "@/lib/links";

export const SEAL_MEMO_PREFIX = "quantware:seal:v1 ";

export const SealedBlob = z.object({
  commit: z.string().regex(/^[0-9a-f]{64}$/),
  ct: z.string().max(24_000),
  iv: z.string().max(32),
  img: z.object({ ct: z.string().max(2_900_000), iv: z.string().max(32), mime: z.string().max(40) }).optional(),
});
export type SealedBlob = z.infer<typeof SealedBlob>;

export const SealedDetails = z.object({
  v: z.literal(1),
  name: z.string().trim().min(2).max(32),
  ticker: z.string().trim().regex(/^[A-Z0-9]{2,10}$/),
  aim: z.string().trim().min(20).max(3000),
  model: z.string().min(3).max(120),
  twitter: z.string().regex(X_LINK, "X link must look like https://x.com/yourname").nullable(),
  telegram: z.string().regex(TG_LINK, "Telegram link must look like https://t.me/yourgroup").nullable(),
  image: z.string().regex(/^[0-9a-f]{64}$/).nullable(),
});
export type SealedDetails = z.infer<typeof SealedDetails>;

/** The commitment: SHA-256 over the 32-byte key followed by the canonical JSON of the details. */
export const commitOf = (key: Uint8Array, details: SealedDetails) =>
  createHash("sha256").update(key).update(canonical(details)).digest("hex");

/** WebCrypto AES-GCM output is ciphertext ‖ 16-byte tag. */
function decrypt(key: Uint8Array, ivB64: string, ctB64: string): Buffer {
  const all = Buffer.from(ctB64, "base64");
  const d = createDecipheriv("aes-256-gcm", key, Buffer.from(ivB64, "base64"));
  d.setAuthTag(all.subarray(all.length - 16));
  return Buffer.concat([d.update(all.subarray(0, all.length - 16)), d.final()]);
}

/** Open a sealed launch with its key. Throws with a plain reason if anything doesn't match the commitment. */
export function reveal(blobJson: string, keyHex: string): { details: SealedDetails; image: Buffer | null; mime: string | null } {
  if (!/^[0-9a-f]{64}$/.test(keyHex)) throw new Error("seal key must be 32 bytes hex");
  const blob = SealedBlob.parse(JSON.parse(blobJson));
  const key = new Uint8Array(Buffer.from(keyHex, "hex"));
  let details: SealedDetails;
  try { details = SealedDetails.parse(JSON.parse(decrypt(key, blob.iv, blob.ct).toString("utf8"))); }
  catch { throw new Error("the seal key doesn't open these details"); }
  if (commitOf(key, details) !== blob.commit) throw new Error("revealed details don't match the commitment");

  let image: Buffer | null = null, mime: string | null = null;
  if (blob.img) {
    image = decrypt(key, blob.img.iv, blob.img.ct);
    mime = blob.img.mime;
    if (image.length > 2 * 1024 * 1024) throw new Error("image must be ≤ 2MB");
    if (!/^image\/(png|jpe?g|gif|webp)$/.test(mime)) throw new Error("image must be png, jpg, gif or webp");
  }
  const imgHash = image ? createHash("sha256").update(image).digest("hex") : null;
  if (imgHash !== details.image) throw new Error("revealed image doesn't match the commitment");
  return { details, image, mime };
}
