// Fresh start without a shell: set FRESH_START_BEFORE to an ISO time and, at boot, every company created before it
// is archived (off the site, agent stopped, offers closed) and the flagship flag is cleared. Nothing is deleted:
// treasuries and their keys stay in the database. Safe to leave set; later launches are not affected.
import { and, eq, inArray, lt, ne } from "drizzle-orm";
import { db, schema } from "@/db";

const C = schema.companies;

export async function freshStartFromEnv() {
  const raw = process.env.FRESH_START_BEFORE?.trim();
  if (!raw) return;
  const before = new Date(raw);
  if (isNaN(before.getTime())) { console.error("[fresh-start] FRESH_START_BEFORE is not a valid date"); return; }
  const rows = await db.select({ id: C.id, ticker: C.ticker, treasury: C.treasuryPubkey }).from(C).where(and(ne(C.status, "ARCHIVED"), lt(C.createdAt, before)));
  if (!rows.length) return;
  const ids = rows.map((r) => r.id);
  await db.update(C).set({ status: "ARCHIVED", flagship: false, wakeRequested: false, sleepingUntil: new Date("2999-01-01") }).where(inArray(C.id, ids));
  await db.update(schema.runs).set({ status: "ERROR", error: "archived (fresh start)", endedAt: new Date(), liveUrl: null }).where(and(inArray(schema.runs.companyId, ids), eq(schema.runs.status, "RUNNING")));
  await db.update(schema.offers).set({ active: false }).where(inArray(schema.offers.companyId, ids));
  for (const r of rows) console.log(`[fresh-start] archived $${r.ticker} · treasury ${r.treasury}`);
  console.log(`[fresh-start] ${rows.length} archived`);
}
