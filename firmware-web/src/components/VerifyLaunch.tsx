"use client";
// "Verify" on a company page: re-checks the launch's post-quantum signature and (if sealed) its seal, in the
// browser, step by step. Uses the company's public fields, WebCrypto and the Solana RPC; trusts nothing the
// Quantware server says about whether it passed.
import { useState } from "react";
import { useConnection } from "@solana/wallet-adapter-react";
import { getJSON } from "@/lib/api";
import {
  PQ_MEMO_PREFIX, SEAL_MEMO_PREFIX, climb, commitOf, digestHex, hex, launchPayload, leafFromSignature, sha256Bytes, unhex,
  type SealedDetails, type SigJson,
} from "@/lib/pq";
import PixelIcon from "./PixelIcon";

type Att = {
  signed: boolean;
  attestation: { payload: string; digest: string; signature: SigJson; root: string; tree: number; leaf: number; memoSig: string | null; memoUrl: string | null; signedAt: string } | null;
  seal: { commit: string; revealed: boolean; revealedAt: string | null; key: string | null; depositSig: string | null; depositUrl: string | null; sealedAt: string } | null;
  identity: { pubSeed: string; roots: string[]; address: string; scheme: string } | null;
};
type Co = { slug: string; name: string; ticker: string; aim: string; model: string; twitter: string | null; telegram?: string | null; quoteMint?: string | null; creatorWallet: string; mintPubkey: string; treasuryPubkey: string; imageUrl: string | null };
type Row = { label: string; state: "wait" | "run" | "ok" | "fail" | "skip"; detail?: string; href?: string };

const short = (h: string) => `${h.slice(0, 10)}…${h.slice(-6)}`;

export default function VerifyLaunch({ company, sealed }: { company: Co; sealed?: boolean }) {
  const { connection } = useConnection();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [verdict, setVerdict] = useState<"" | "pass" | "fail">("");

  async function run() {
    setOpen(true); setVerdict("");
    const r: Row[] = [];
    const push = (row: Row) => { r.push(row); setRows([...r]); return r.length - 1; };
    const set = (i: number, patch: Partial<Row>) => { r[i] = { ...r[i], ...patch }; setRows([...r]); };
    const step = async (label: string, fn: () => Promise<{ ok: boolean; detail?: string; href?: string }>) => {
      const i = push({ label, state: "run" });
      await new Promise((res) => setTimeout(res, 220)); // let each line land
      try { const o = await fn(); set(i, { state: o.ok ? "ok" : "fail", detail: o.detail, href: o.href }); return o.ok; }
      catch (e) { set(i, { state: "fail", detail: (e as Error).message }); return false; }
    };
    let pass = true;
    const a = await getJSON<Att>(`/api/companies/${company.slug}/attestation`).catch(() => null);
    if (!a) { push({ label: "Fetch the attestation", state: "fail", detail: "couldn't reach the API" }); setVerdict("fail"); return; }

    // image bytes as served, hashed here
    let imageHash: string | null = null;
    if (company.imageUrl) {
      pass = (await step("Hash the token image", async () => {
        const res = await fetch(company.imageUrl!, { cache: "no-store" });
        imageHash = await sha256Bytes(new Uint8Array(await res.arrayBuffer()));
        return { ok: true, detail: short(imageHash) };
      })) && pass;
    }

    if (a.attestation && a.identity) {
      const at = a.attestation, id = a.identity;
      let digest = "";
      pass = (await step("Rebuild the launch digest from this page", async () => {
        digest = await digestHex(launchPayload(company, imageHash, a.seal?.commit ?? null));
        return digest === at.digest
          ? { ok: true, detail: `SHA-256 ${short(digest)}` }
          : { ok: false, detail: `page gives ${short(digest)}, signed ${short(at.digest)}: the details changed after launch` };
      })) && pass;
      let leaf: Uint8Array | null = null;
      pass = (await step(`Walk 67 Winternitz chains (one-time key #${at.leaf})`, async () => {
        leaf = await leafFromSignature(id.pubSeed, at.signature, digest || at.digest);
        return { ok: true, detail: `leaf ${short(hex(leaf))}` };
      })) && pass;
      pass = (await step("Climb the Merkle path (10 levels)", async () => {
        const root = hex(await climb(id.pubSeed, at.signature, leaf!));
        const want = id.roots[at.tree];
        return root === want ? { ok: true, detail: `root ${short(root)} = Quantware's published root` } : { ok: false, detail: `got ${short(root)}, expected ${short(want ?? "?")}` };
      })) && pass;
      pass = (await step("Find the anchor on Solana", async () => {
        if (!at.memoSig) return { ok: false, detail: "not anchored yet (retried automatically)" };
        if (at.memoSig.startsWith("mock")) return { ok: true, detail: "mock mode: no chain to check" };
        const tx = await connection.getParsedTransaction(at.memoSig, { maxSupportedTransactionVersion: 0, commitment: "confirmed" });
        const memos = (tx?.meta?.logMessages ?? []).join("\n");
        const want = `${PQ_MEMO_PREFIX}d=${at.digest} root=${at.root}`;
        return memos.includes(want) ? { ok: true, detail: `memo in ${short(at.memoSig)}`, href: at.memoUrl ?? undefined } : { ok: false, detail: "memo not found in that transaction", href: at.memoUrl ?? undefined };
      })) && pass;
    } else {
      push({ label: "Post-quantum signature", state: "skip", detail: "this launch isn't signed (it predates signing, or isn't live yet)" });
    }

    if (a.seal) {
      const s = a.seal;
      if (!s.revealed || !s.key) {
        push({ label: "Sealed launch", state: "skip", detail: `commitment ${short(s.commit)}: not revealed yet` });
      } else {
        pass = (await step("Re-open the seal with the published key", async () => {
          const details: SealedDetails = { v: 1, name: company.name, ticker: company.ticker, aim: company.aim, model: company.model, twitter: company.twitter || null, telegram: company.telegram || null, image: imageHash };
          const c = await commitOf(unhex(s.key!), details);
          return c === s.commit ? { ok: true, detail: `SHA-256(key ‖ details) = ${short(c)}` } : { ok: false, detail: "the revealed details don't match the commitment" };
        })) && pass;
        pass = (await step("Commitment was on-chain before launch", async () => {
          if (!s.depositSig || s.depositSig.startsWith("mock")) return { ok: true, detail: "mock mode: no chain to check" };
          const tx = await connection.getParsedTransaction(s.depositSig, { maxSupportedTransactionVersion: 0, commitment: "confirmed" });
          const logs = (tx?.meta?.logMessages ?? []).join("\n");
          return logs.includes(`${SEAL_MEMO_PREFIX}${s.commit}`)
            ? { ok: true, detail: `in the deposit ${short(s.depositSig)}${tx?.blockTime ? `, ${new Date(tx.blockTime * 1000).toLocaleString()}` : ""}`, href: s.depositUrl ?? undefined }
            : { ok: false, detail: "commitment not in the deposit transaction", href: s.depositUrl ?? undefined };
        })) && pass;
      }
    }
    setVerdict(pass ? "pass" : "fail");
  }

  return (
    <div className="mt-3">
      <button type="button" onClick={run} className="verify-btn notch inline-flex items-center gap-2 border-2 border-lime/50 bg-lime/5 px-3 py-1.5 font-pixel text-[10px] uppercase text-lime hover:bg-lime/10">
        <PixelIcon name="check" size={12} glow={false} />{sealed ? "Sealed · signed · verify" : "Signed (post-quantum) · verify"}
      </button>
      {open && (
        <div className="slide-in card mt-3 p-4 font-mono text-[12px]">
          <div className="mb-2 flex items-center justify-between">
            <span className="label">verifying in your browser</span>
            <button type="button" className="text-mute hover:text-cream" onClick={() => setOpen(false)}>close ×</button>
          </div>
          <ol className="space-y-1.5">
            {rows.map((x, i) => (
              <li key={i} className="slide-in flex gap-2">
                <span className={`w-4 shrink-0 ${x.state === "ok" ? "text-lime" : x.state === "fail" ? "text-red" : x.state === "skip" ? "text-mute" : "text-cream"}`}>
                  {x.state === "ok" ? "✓" : x.state === "fail" ? "✗" : x.state === "skip" ? "·" : <span className="flicker">▸</span>}
                </span>
                <span className="min-w-0">
                  <span className="text-cream">{x.label}</span>
                  {x.detail && <span className="block break-all text-mute">{x.detail} {x.href && <a href={x.href} target="_blank" rel="noreferrer" className="link text-soft">view ↗</a>}</span>}
                </span>
              </li>
            ))}
          </ol>
          {verdict && (
            <div className={`slide-in mt-3 border-t-2 border-line pt-3 font-pixel text-[11px] uppercase ${verdict === "pass" ? "text-lime" : "text-red"}`}>
              {verdict === "pass" ? "✓ Verified: these are the details that were signed at launch" : "✗ Doesn't check out: see the failed step"}
            </div>
          )}
          <p className="mt-2 text-[10px] leading-relaxed text-mute">
            Hash-based signatures (WOTS + Merkle, SHA-256) stay secure against quantum computers. Each launch uses a one-time key that never signs again. <a href="/verify" className="link">How it works</a>
          </p>
        </div>
      )}
    </div>
  );
}
