// Set up the platform token (the flagship) from environment variables, so it can be created on Render without a
// shell. Runs once at boot: if FLAGSHIP_MINT is set and there's no flagship yet, it checks the mint on-chain and
// creates the company. If the flagship already exists, it keeps its aim/name/pair in step with the env.
//
//   FLAGSHIP_MINT          token mint address (required to do anything)
//   FLAGSHIP_TICKER        e.g. QUANT
//   FLAGSHIP_NAME          e.g. Quantware
//   FLAGSHIP_QUOTE_MINT    the token it's paired with (e.g. $STONK), optional
//   FLAGSHIP_QUOTE_SYMBOL  e.g. STONK
//   FLAGSHIP_VENUE         e.g. StonkFun
//   FLAGSHIP_MODEL         OpenRouter model id (falls back to a balanced Claude model)
//   FLAGSHIP_AIM           the agent's job
//   FLAGSHIP_CREATOR       wallet that can sign for it (defaults to PLATFORM_FEE_WALLET)
//   FLAGSHIP_TWITTER       optional X link
import { readFileSync, existsSync } from "fs";
import { join } from "path";
import { PublicKey } from "@solana/web3.js";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { env, isLive } from "./env";
import { connection, isAddress } from "./solana";
import { emit } from "./feed";
import { clearFlagshipCache, getFlagship } from "./flagship";
import { normalizeX } from "./links";
import { slugify } from "./slug";

const C = schema.companies;
const MODEL_FALLBACKS = ["anthropic/claude-sonnet-5.5", "anthropic/claude-sonnet-5", "anthropic/claude-sonnet-4.6", "anthropic/claude-sonnet-4.5"];

export async function ensureFlagshipFromEnv() {
  const mint = process.env.FLAGSHIP_MINT?.trim();
  if (!mint) return;
  if (!isAddress(mint)) { console.error("[flagship] FLAGSHIP_MINT is not a valid address"); return; }
  const ticker = (process.env.FLAGSHIP_TICKER || "QUANT").trim().toUpperCase();
  const name = (process.env.FLAGSHIP_NAME || "Quantware").trim();
  const aim = (process.env.FLAGSHIP_AIM || "").trim();
  const quoteMint = process.env.FLAGSHIP_QUOTE_MINT?.trim() || null;
  const quoteSymbol = process.env.FLAGSHIP_QUOTE_SYMBOL?.trim() || null;
  const venue = process.env.FLAGSHIP_VENUE?.trim() || "StonkFun";
  const twitter = normalizeX(process.env.FLAGSHIP_TWITTER);
  const existing = await getFlagship(true);

  if (existing) {
    const patch: Partial<typeof C.$inferInsert> = {};
    if (aim.length >= 20 && aim !== existing.aim) { patch.aim = aim; patch.tagline = aim.slice(0, 140); }
    if (name !== existing.name) patch.name = name;
    if (quoteMint !== existing.quoteMint) { patch.quoteMint = quoteMint; patch.quoteSymbol = quoteSymbol; }
    if (venue !== existing.venue) patch.venue = venue;
    if (twitter && twitter !== existing.twitter) patch.twitter = twitter;
    if (existing.mintPubkey !== mint) patch.mintPubkey = mint;
    if (Object.keys(patch).length) {
      await db.update(C).set({ ...patch, wakeRequested: true }).where(eq(C.id, existing.id));
      clearFlagshipCache();
      console.log(`[flagship] $${existing.ticker} updated: ${Object.keys(patch).join(", ")}`);
    }
    return;
  }

  if (aim.length < 20) { console.error("[flagship] FLAGSHIP_AIM must be at least 20 characters"); return; }
  if (isLive()) {
    const info = await connection().getParsedAccountInfo(new PublicKey(mint)).catch(() => null);
    const parsed = (info?.value?.data as { parsed?: { type?: string } } | undefined)?.parsed;
    if (!info?.value || parsed?.type !== "mint") { console.error(`[flagship] ${mint} is not a token mint on ${env.cluster}; not creating the flagship`); return; }
  }
  const clash = await db.query.companies.findFirst({ where: eq(C.mintPubkey, mint) });
  if (clash) { console.error(`[flagship] that mint already belongs to $${clash.ticker}`); return; }

  const { findModel } = await import("./models");
  let model = process.env.FLAGSHIP_MODEL ? await findModel(process.env.FLAGSHIP_MODEL) : null;
  for (const id of MODEL_FALLBACKS) { if (model) break; model = await findModel(id); }
  if (!model) { console.error("[flagship] no model available (check OPENROUTER_API_KEY / FLAGSHIP_MODEL)"); return; }

  const creator = (process.env.FLAGSHIP_CREATOR || env.platformFeeWallet || "").trim();
  if (!isAddress(creator)) { console.error("[flagship] set FLAGSHIP_CREATOR (or PLATFORM_FEE_WALLET) to a wallet address"); return; }

  const { newSealedKeypair } = await import("./signer");
  const { newHlKeys } = await import("./hl/accounts");
  let slug = slugify(ticker);
  for (let i = 2; await db.query.companies.findFirst({ where: eq(C.slug, slug) }); i++) slug = `${slugify(ticker)}-${i}`;
  const treasury = newSealedKeypair();
  const logo = join(process.cwd(), "public/brand/logo.png");
  const image = existsSync(logo) ? readFileSync(logo) : null;

  const [c] = await db.insert(C).values({
    slug, name, ticker, aim, tagline: aim.slice(0, 140), model: model.id, modelLabel: model.label, creatorWallet: creator,
    treasuryPubkey: treasury.pubkey, treasurySecretEnc: treasury.sealed, mintPubkey: mint, mintSecretEnc: null, ...newHlKeys(),
    image, imageMime: image ? "image/png" : null, twitter,
    quoteMint, quoteSymbol,
    status: "LIVE", source: "external", flagship: true, venue, launchAt: new Date(), wakeRequested: true,
  } as typeof C.$inferInsert).returning();
  clearFlagshipCache();
  await emit(c.id, "SYSTEM", `$${ticker} is live`, `Quantware's platform token. Contract address: ${mint}`);
  console.log(`[flagship] created $${ticker} · treasury ${treasury.pubkey} · model ${model.label} · page ${env.appUrl}/token`);
}
