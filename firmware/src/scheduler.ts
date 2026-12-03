import { claimDue, startDueShifts } from "./lib/tick";
import { pollMedia } from "./lib/media";
import { pollMerch } from "./lib/merch";
import { pollDev } from "./lib/selfdev";
import { settleVanity } from "./lib/vanity";
import { payPendingDevBuys, recoverLaunches, seedAttempts } from "./lib/recovery";
import { retryAnchors, rootOf } from "./lib/pq/attest";
import { hlUpkeep } from "./lib/hl/accounts";
import { hlBridgeUpkeep } from "./lib/hl/bridge";
import { feeSplitterUpkeep } from "./lib/hl/fee-splitter";
import { trackFlagshipFees } from "./lib/flagship";
import { logReadiness } from "./lib/readiness";
import { ensureFlagshipFromEnv } from "./lib/flagship-boot";

if (process.env.RUN_SCHEDULER !== "0" && process.env.NEXT_PHASE !== "phase-production-build") {
  const every = Number(process.env.WORKER_INTERVAL_SEC || 30) * 1000;
  const beat = async () => {
    try { await claimDue(); await startDueShifts(); await pollMedia(); await pollMerch(); await pollDev(); await settleVanity(); await recoverLaunches(); await payPendingDevBuys(); await retryAnchors(); await trackFlagshipFees(); await hlUpkeep(); await hlBridgeUpkeep(); await feeSplitterUpkeep(); } catch (e) { console.error("[scheduler]", (e as Error).message); }
  };
  void seedAttempts().catch(() => {});
  // build the post-quantum key tree in the background so the first launch doesn't wait for it
  setTimeout(() => { try { rootOf(0); } catch (e) { console.error("[pq] tree:", (e as Error).message); } }, 15_000);
  // go-live checklist in the service log (no secrets)
  setTimeout(() => { logReadiness().catch((e) => console.error("[ready]", (e as Error).message)); }, 20_000);
  // the platform token, set up from FLAGSHIP_* env vars (no shell needed)
  setTimeout(() => { ensureFlagshipFromEnv().catch((e) => console.error("[flagship]", (e as Error).message)); }, 8_000);
  setTimeout(beat, 5000);
  setInterval(beat, every);
  console.log(`[scheduler] running every ${every / 1000}s`);
}
