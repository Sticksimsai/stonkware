import { test } from "node:test";
import assert from "node:assert/strict";
import { createCipheriv, createHash, randomBytes } from "crypto";
import { PARAMS, buildTree, digestOf, digits, hex, identityFrom, recoverRoot, sign, canonical } from "../src/lib/pq/wots";
import { commitOf, reveal, type SealedDetails } from "../src/lib/seal";

const id = identityFrom(new Uint8Array(32).fill(7));
const levels = buildTree(id, 0);
const root = hex(levels[PARAMS.height][0]);

test("checksum digits: 67 base-16 digits, checksum is the sum of (15 - d)", () => {
  const d = digits(new Uint8Array(32)); // all zeros → max checksum 960 = 0x3c0
  assert.equal(d.length, 67);
  assert.deepEqual(d.slice(64), [3, 12, 0]);
});

test("a signature recovers the tree root; any change to the message or signature does not", () => {
  const msg = digestOf({ v: 1, kind: "launch", name: "Chip Desk", ticker: "CHIPS" });
  const s = sign(id, levels, 0, 5, msg);
  assert.equal(hex(recoverRoot(id.pub, s, msg)), root);
  assert.notEqual(hex(recoverRoot(id.pub, s, digestOf({ v: 1, kind: "launch", name: "Chip Desk", ticker: "CHIPZ" }))), root);
  const bad = { ...s, wots: s.wots.map((w, i) => (i === 3 ? createHash("sha256").update(w).digest() : w)) };
  assert.notEqual(hex(recoverRoot(id.pub, bad, msg)), root);
  assert.notEqual(hex(recoverRoot(id.pub, { ...s, leaf: 6 }, msg)), root);
});

test("canonical JSON ignores key order", () => {
  assert.equal(canonical({ b: 1, a: [2, { d: 1, c: null }] }), canonical({ a: [2, { c: null, d: 1 }], b: 1 }));
});

test("sealed details open only with the right key and match their commitment", () => {
  const key = randomBytes(32);
  const details: SealedDetails = { v: 1, name: "Robotaxi Watch", ticker: "ROBO", aim: "Explain every big TSLAx move in a Telegram bot.", model: "anthropic/claude-sonnet-4.5", twitter: null, telegram: null, image: null };
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([c.update(canonical(details)), c.final(), c.getAuthTag()]);
  const blob = JSON.stringify({ commit: commitOf(key, details), ct: ct.toString("base64"), iv: iv.toString("base64") });
  assert.equal(reveal(blob, key.toString("hex")).details.ticker, "ROBO");
  assert.throws(() => reveal(blob, randomBytes(32).toString("hex")), /doesn't open/);
  const wrongCommit = JSON.stringify({ ...JSON.parse(blob), commit: "0".repeat(64) });
  assert.throws(() => reveal(wrongCommit, key.toString("hex")), /don't match/);
});

test("memo intent: only the memo program, and no SOL may leave", async () => {
  const { Keypair, SystemProgram, TransactionInstruction, PublicKey } = await import("@solana/web3.js");
  const { inspect, PROGRAMS, SignerRefusal } = await import("../src/lib/signer");
  const t = Keypair.generate().publicKey;
  const memo = new TransactionInstruction({ programId: new PublicKey(PROGRAMS.memo), keys: [], data: Buffer.from("quantware:pq:v1 x") });
  inspect(t, [memo], t, { kind: "memo" });
  assert.throws(() => inspect(t, [memo, SystemProgram.transfer({ fromPubkey: t, toPubkey: Keypair.generate().publicKey, lamports: 1 })], t, { kind: "memo" }), SignerRefusal);
  assert.throws(() => inspect(t, [new TransactionInstruction({ programId: new PublicKey(PROGRAMS.token), keys: [], data: Buffer.alloc(1) })], t, { kind: "memo" }), SignerRefusal);
});

import { normalizeTelegram, normalizeX } from "../src/lib/links";
test("social links normalize to canonical URLs", () => {
  assert.equal(normalizeX("@quantware"), "https://x.com/quantware");
  assert.equal(normalizeX("twitter.com/QuantWare/"), "https://x.com/QuantWare");
  assert.equal(normalizeX("https://x.com/i/communities/123"), "https://x.com/i/communities/123");
  assert.equal(normalizeX("not a link!"), null);
  assert.equal(normalizeTelegram("@qbitdaily"), "https://t.me/qbitdaily");
  assert.equal(normalizeTelegram("https://t.me/+AbC123"), "https://t.me/+AbC123");
  assert.equal(normalizeTelegram(""), null);
});
