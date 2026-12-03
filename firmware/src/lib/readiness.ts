// Go-live checklist that runs on the server itself and prints to the service log (never secret values).
// Lines look like "[ready] ✓ area  message"; the last line counts what must be fixed before real launches.
import { Keypair, PublicKey, VersionedTransaction } from "@solana/web3.js";
import { env, isLive } from "./env";
import { connection, isAddress } from "./solana";

type Row = { level: "ok" | "warn" | "fail"; area: string; msg: string };

export async function readiness(): Promise<Row[]> {
  const rows: Row[] = [];
  const add = (level: Row["level"], area: string, msg: string) => rows.push({ level, area, msg });
  const conn = connection();

  add(isLive() ? "ok" : "fail", "mode", `FIRMWARE_MODE=${env.mode}${isLive() ? "" : " (launches are simulated)"}`);
  add(env.cluster === "mainnet-beta" ? "ok" : "warn", "network", `cluster ${env.cluster}`);
  try {
    const genesis = await conn.getGenesisHash();
    const mainnet = genesis === "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d";
    add(mainnet === (env.cluster === "mainnet-beta") ? "ok" : "fail", "rpc", `reachable, ${mainnet ? "mainnet" : "not mainnet"}`);
  } catch (e) { add("fail", "rpc", `SOLANA_RPC_URL unreachable: ${(e as Error).message.slice(0, 100)}`); }
  add(/api\.mainnet-beta\.solana\.com/.test(env.rpcUrl) ? "fail" : "ok", "rpc", /api\.mainnet-beta/.test(env.rpcUrl) ? "public RPC in use: use Helius" : "private RPC in use");
  add(env.publicRpcUrl ? "ok" : "warn", "rpc", env.publicRpcUrl ? "website RPC set (restrict its key to your domains)" : "PUBLIC_SOLANA_RPC_URL not set");
  add(env.vaultKey ? "ok" : "fail", "vault", env.vaultKey ? "VAULT_KEY present (back it up offline)" : "VAULT_KEY missing");
  add(env.platformFeeWallet && isAddress(env.platformFeeWallet) ? "ok" : "fail", "revenue", env.platformFeeWallet ? `PLATFORM_FEE_WALLET ${env.platformFeeWallet}` : "PLATFORM_FEE_WALLET missing");
  add(/^https:\/\//.test(env.appUrl) ? "ok" : "warn", "urls", `APP_URL ${env.appUrl}`);
  add(process.env.SITES_DOMAIN ? "ok" : "warn", "urls", process.env.SITES_DOMAIN ? `company sites on *.${process.env.SITES_DOMAIN}` : "SITES_DOMAIN not set: company sites at /s/<ticker>");

  // agents
  if (!env.openrouterKey) add("fail", "agents", "OPENROUTER_API_KEY missing: agents can't think");
  else {
    try {
      const r = await fetch("https://openrouter.ai/api/v1/key", { headers: { Authorization: `Bearer ${env.openrouterKey}` }, signal: AbortSignal.timeout(8000) });
      const j = (await r.json().catch(() => ({}))) as { data?: { limit_remaining?: number | null; is_management_key?: boolean } };
      if (!r.ok) add("fail", "agents", `OpenRouter rejected the key (${r.status})`);
      else if (j.data?.is_management_key) add("fail", "agents", "OpenRouter management key: use a normal API key");
      else add("ok", "agents", `OpenRouter key valid${j.data?.limit_remaining != null ? `, $${j.data.limit_remaining.toFixed(2)} limit left` : ""}`);
    } catch { add("warn", "agents", "couldn't reach OpenRouter to check the key"); }
  }
  add(env.browserbaseKey && env.browserbaseProject ? "ok" : "warn", "browser", env.browserbaseKey && env.browserbaseProject ? "Browserbase set (live agent screens)" : "Browserbase not set: no live agent browser video");
  add(env.higgsfieldKeyId ? "ok" : "warn", "media", env.higgsfieldKeyId ? "Higgsfield set" : "Higgsfield not set: no AI images/video");

  // StonkFun: pairs, pricing, and a simulated launch for SOL and one xStock (nothing is signed or sent)
  if (env.launchVenue === "stonkfun") {
    try {
      const { launchPairs, launchPricing } = await import("./stonkfun");
      const { buildLaunchTx, mintProgram, poolAccounts, programOf, isWsol } = await import("./launchlab");
      const { WSOL_MINT } = await import("./jupiter");
      const pairs = await launchPairs();
      add(pairs.length ? "ok" : "fail", "stonkfun", `API reachable · ${pairs.length} launchable pairs`);
      const stock = pairs.find((p) => p.symbol === "NVDAx") ?? pairs.find((p) => p.category === "xstock");
      for (const quote of [WSOL_MINT, stock?.mint].filter(Boolean) as string[]) {
        const label = quote === WSOL_MINT ? "SOL" : stock!.symbol;
        try {
          const pricing = await launchPricing(quote);
          const programId = programOf(pricing);
          const payer = new PublicKey(env.platformFeeWallet || "5TdswKDjVuodij2UegUYQVZQKfEAAiiYcEhAyCw8M4wB");
          const mintA = Keypair.generate().publicKey, mintB = new PublicKey(quote);
          poolAccounts(programId, mintA, mintB, new PublicKey(pricing.platformId), payer, pricing.configId ? new PublicKey(pricing.configId) : undefined);
          const { tx } = buildLaunchTx({ pricing, treasury: payer, mintA, mintB, mintProgramB: await mintProgram(conn, mintB), name: "Probe", symbol: "PROBE", uri: "https://example.com/probe.json", devBuyB: isWsol(mintB) ? 10_000_000n : 0n, microLamports: 50_000 });
          tx.feePayer = payer;
          tx.recentBlockhash = (await conn.getLatestBlockhash()).blockhash;
          const sim = await conn.simulateTransaction(new VersionedTransaction(tx.compileMessage()), { sigVerify: false, replaceRecentBlockhash: true });
          const err = sim.value.err, logs = sim.value.logs ?? [];
          const broke = JSON.stringify(err ?? "").includes("InsufficientFunds") || logs.some((l) => /insufficient (lamports|funds)/i.test(l));
          if (!err) add("ok", "stonkfun", `${label} launch simulates cleanly (${sim.value.unitsConsumed ?? "?"} CU)`);
          else if (broke) add("ok", "stonkfun", `${label} launch accepted up to payment (simulation payer has no SOL, expected)`);
          else add("fail", "stonkfun", `${label} launch simulation failed: ${JSON.stringify(err).slice(0, 120)} · ${logs.slice(-2).join(" | ").slice(0, 200)}`);
        } catch (e) { add("fail", "stonkfun", `${label}: ${(e as Error).message.slice(0, 160)}`); }
      }
    } catch (e) { add("fail", "stonkfun", `StonkFun API: ${(e as Error).message.slice(0, 160)}`); }
  }
  return rows;
}

export async function logReadiness() {
  const rows = await readiness();
  const icon = { ok: "✓", warn: "!", fail: "✗" };
  for (const r of rows) console.log(`[ready] ${icon[r.level]} ${r.area.padEnd(9)} ${r.msg}`);
  const fails = rows.filter((r) => r.level === "fail").length, warns = rows.filter((r) => r.level === "warn").length;
  console.log(`[ready] ${fails ? `${fails} must fix` : "no blockers"} · ${warns} to review`);
}
