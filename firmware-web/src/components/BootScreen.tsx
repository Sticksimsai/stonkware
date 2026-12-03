"use client";
// Page-load intro, once per browser session: the Quantware mark starts as flickering noise (a superposition),
// collapses pixel by pixel from the centre into the logo, the name decodes, then the screen opens like a shutter.
// Click or press any key to skip. Skipped entirely for reduced motion.
import { useEffect, useMemo, useState } from "react";
import { useReducedMotion } from "@/lib/hooks";

// 24×24 pixel map of the mark (same as public/brand/mark.png)
const G = [
  "...CCCCCCCCCCCCCCCCCC...",
  "..CCCCCCCCCCCCCCCCCCCC..",
  ".CCKKKKKKKKKKKKKKKKKKCC.",
  ".CKKKKKKKKKKKKKKKKKKKKC.",
  ".CKKKKKKKKQQQQKKKKKKKKC.",
  ".CKKKKKKKQQKKQQKKKKKKKC.",
  ".CKKKKKKQQKKKKQQKKKYYKC.",
  ".CKKVVKKQKKKKKKQKKKYYKC.",
  ".CKKKKVVQVVKKVVQVVKKKKC.",
  ".CKKKKKKQKKVVKKQKKVVKKC.",
  ".CKKKKKKQQKKKKQQKKKKKKC.",
  ".CKKKKKKKQQKKQQKKKKKKKC.",
  ".CKKKKKKKKQQQQQKKKKKKKC.",
  ".CKKKKKKKKKKKKQQKKKKKKC.",
  ".CKKKKKKKKKKKKKQQKKKKKC.",
  ".CCKKKKKKKKKKKKKKKKKKCC.",
  ".CCCCCCCCCCCCCCCCCCCCCC.",
  ".CCNCNCNCCCCCCCCYYVVRRC.",
  ".CCNCNCNCCCCCCCCYYVVRRC.",
  ".CCCCCCCCCCCCCCCCCCCCCC.",
  "..CCCCCCCCCCCCCCCCCCCC..",
  "....DDDDDDDDDDDDDDDD....",
  "....DDDDDDDDDDDDDDDD....",
  "......NNNNNNNNNNNN......",
];
const COLOR: Record<string, string> = { C: "#e8f1ff", K: "#05060f", Q: "#e8f1ff", V: "#9d7bff", Y: "#38d9ff", R: "#ff4d6d", D: "#b8c4e8", N: "#1a2042" };
const NOISE = ["#9d7bff", "#38d9ff", "#e8f1ff", "#1a2742", "#1a2742", "#0b1222"];
const NAME = "QUANTWARE";
const GLYPHS = "▓▒░█▚▞01#%@?";

const TICK = 55;          // ms per frame
const COLLAPSE = 16;      // frames until the last pixel settles
const DECODE = 7;         // frames for the name to resolve, starting near the end of the collapse
const HOLD = 7;           // frames to admire it

function rand(a: number, b: number) {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 1, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

export default function BootScreen() {
  const reduced = useReducedMotion();
  const [show, setShow] = useState(false);
  const [f, setF] = useState(0);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    let seen = false;
    try { seen = sessionStorage.getItem("fw-booted") === "1"; sessionStorage.setItem("fw-booted", "1"); } catch { /* private mode */ }
    if (seen || reduced) return;
    setShow(true);
  }, [reduced]);

  useEffect(() => {
    if (!show || closing) return;
    const t = setInterval(() => setF((n) => n + 1), TICK);
    const skip = () => setClosing(true);
    window.addEventListener("keydown", skip);
    return () => { clearInterval(t); window.removeEventListener("keydown", skip); };
  }, [show, closing]);

  useEffect(() => { if (f >= COLLAPSE + HOLD) setClosing(true); }, [f]);
  useEffect(() => {
    if (!closing) return;
    const t = setTimeout(() => setShow(false), 560);
    return () => clearTimeout(t);
  }, [closing]);

  // each pixel settles at a frame that grows with distance from the centre, plus jitter
  const settleAt = useMemo(() => G.map((row, y) => Array.from(row, (_, x) => {
    const d = Math.hypot(x - 11.5, y - 11.5) / 16.3;
    return Math.round(2 + d * (COLLAPSE - 5) + rand(x, y) * 3);
  })), []);

  if (!show) return null;
  const nameFrom = COLLAPSE - 4;
  const settledName = Math.max(0, Math.min(NAME.length, Math.floor(((f - nameFrom) / DECODE) * NAME.length)));
  const progress = Math.min(1, f / (COLLAPSE + HOLD - 2));

  return (
    <div onClick={() => setClosing(true)} className={`q-boot fixed inset-0 z-[100] cursor-pointer ${closing ? "q-boot-out" : ""}`} aria-hidden>
      <div className="q-boot-half q-boot-top" />
      <div className="q-boot-half q-boot-bottom" />
      <div className="relative grid h-full place-items-center">
        <div className="flex flex-col items-center">
          <div className="relative">
            <div className="grid" style={{ gridTemplateColumns: "repeat(24, 6px)", gridAutoRows: "6px" }}>
              {G.flatMap((row, y) => Array.from(row, (ch, x) => {
                const settled = f >= settleAt[y][x];
                const bg = settled ? (COLOR[ch] ?? "transparent") : rand(x * 31 + f, y) < 0.55 ? NOISE[Math.floor(rand(x + f * 7, y * 13) * NOISE.length)] : "transparent";
                return <i key={`${x}-${y}`} style={{ background: bg, opacity: settled ? 1 : 0.55 }} />;
              }))}
            </div>
            {/* the wave passing through as it collapses */}
            {f < COLLAPSE + 2 && <div className="q-boot-wave" style={{ top: `${(f / (COLLAPSE + 2)) * 100}%` }} />}
          </div>
          <div className="glow mt-6 font-pixel text-lg tracking-[0.35em] text-cream">
            {Array.from(NAME, (c, i) => <span key={i} className={i < settledName ? "" : "text-lime/70"}>{i < settledName ? c : f >= nameFrom - 2 ? GLYPHS[Math.floor(rand(i, f) * GLYPHS.length)] : " "}</span>)}
          </div>
          <div className={`mt-2 font-mono text-[11px] text-mute transition-opacity duration-300 ${settledName === NAME.length ? "opacity-100" : "opacity-0"}`}>sealed until launch · signed for good</div>
          <div className="mt-5 h-[2px] w-40 bg-line"><div className="h-full bg-lime shadow-[0_0_8px_#9d7bff]" style={{ width: `${progress * 100}%` }} /></div>
        </div>
      </div>
    </div>
  );
}
