"use client";
// /verify: how Stonkware's post-quantum launch signatures and sealed launches work, the public signing identity,
// and a verifier for any company by ticker.
import { useState } from "react";
import { useApi } from "@/lib/hooks";
import { getJSON } from "@/lib/api";
import type { CompanyDetail } from "@/lib/types";
import VerifyLaunch from "@/components/VerifyLaunch";
import { SectionTitle } from "@/components/ui";

type Ident = { scheme: string; address: string; pubSeed: string; roots: string[]; leavesPerTree: number; signedLaunches: number; params: { w: number; len: number; height: number } };

export default function VerifyPage() {
  const { data: id } = useApi<Ident>("/api/pq", 20000);
  const [q, setQ] = useState("");
  const [c, setC] = useState<CompanyDetail["company"] | null>(null);
  const [err, setErr] = useState("");
  async function find() {
    setErr(""); setC(null);
    const slug = q.trim().replace(/^\$/, "").toLowerCase();
    if (!slug) return;
    try { setC((await getJSON<CompanyDetail>(`/api/companies/${encodeURIComponent(slug)}`)).company); }
    catch { setErr(`No company at /c/${slug}. Use the name in its page address.`); }
  }
  return (
    <div className="wrap py-14">
      <div className="label">verify</div>
      <h1 className="glow mt-2 font-display text-4xl text-cream">Every launch, signed for the quantum era.</h1>
      <p className="mt-3 max-w-2xl text-soft">
        Each Stonkware launch is signed with a hash-based one-time key and the signature is anchored on Solana. Your browser can re-check
        that a company&apos;s name, ticker, job, model, pair and image are exactly what was signed at launch, with no help from us.
      </p>

      <section className="mt-10 grid gap-4 md:grid-cols-3">
        {[
          ["One-time keys", "Winternitz signatures (w=16) over SHA-256. Each of the 1,024 keys in a tree signs one launch, ever; a ledger blocks reuse."],
          ["Merkle tree", "All keys hang off one root. A signature carries its key's 10-step path to the root, so one published root vouches for every launch."],
          ["Anchored on Solana", "The launch digest and root go into a memo from the company's own treasury, a public timestamp nobody can edit later."],
        ].map(([t, d]) => (
          <div key={t} className="card lift p-5">
            <div className="glow font-pixel text-[12px] uppercase text-cream">{t}</div>
            <p className="mt-2 text-[13px] leading-relaxed text-soft">{d}</p>
          </div>
        ))}
      </section>

      <section className="mt-10">
        <SectionTitle icon="memory">Sealed launches</SectionTitle>
        <p className="max-w-2xl text-[13px] leading-relaxed text-soft">
          With &quot;Seal until launch&quot; on, the creator&apos;s browser encrypts the name, ticker, job and image with a fresh key and sends only the
          ciphertext. A SHA-256 commitment to the details rides in the deposit transaction&apos;s memo, so it&apos;s on-chain before anything is revealed.
          The key is sent at the moment of launch, checked against the commitment, and published afterwards so anyone can re-open the seal.
        </p>
      </section>

      <section className="mt-10 grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <div>
          <SectionTitle icon="check">Check a company</SectionTitle>
          <div className="flex gap-2">
            <input className="input" placeholder="Company page name, e.g. chips" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && find()} />
            <button className="btn-acid" onClick={find}>Find</button>
          </div>
          {err && <p className="mt-2 text-sm text-red">{err}</p>}
          {c && (
            <div className="slide-in mt-4">
              <div className="font-mono text-[13px] text-cream">{c.name} <span className="text-mute">${c.ticker}</span></div>
              {c.status === "LIVE" ? <VerifyLaunch company={c} sealed={c.sealed} /> : <p className="mt-2 text-sm text-mute">Not live yet: launches are signed the moment they go live.</p>}
            </div>
          )}
        </div>
        <div className="card p-5 font-mono text-[11px]">
          <div className="label">stonkware signing identity</div>
          {id ? (
            <dl className="mt-3 space-y-2 break-all">
              <div><dt className="text-mute">address</dt><dd className="text-cream">{id.address}</dd></div>
              <div><dt className="text-mute">scheme</dt><dd className="text-soft">{id.scheme} · {id.params.len} chains · tree height {id.params.height}</dd></div>
              {id.roots.map((r, i) => <div key={r}><dt className="text-mute">root, tree {i}</dt><dd className="text-soft">{r}</dd></div>)}
              <div><dt className="text-mute">public seed</dt><dd className="text-soft">{id.pubSeed}</dd></div>
              <div><dt className="text-mute">launches signed</dt><dd className="text-cream">{id.signedLaunches} of {id.leavesPerTree * id.roots.length} keys used</dd></div>
            </dl>
          ) : <p className="mt-3 text-mute">Loading…</p>}
        </div>
      </section>
    </div>
  );
}
