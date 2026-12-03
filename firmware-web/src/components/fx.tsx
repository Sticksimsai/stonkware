"use client";
// The 2026 refresh: a phosphor dot field for the hero, a per-letter boot-in headline,
// a cursor spotlight on every .card, and a scroll-progress hook. All respect reduced motion.
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useReducedMotion } from "@/lib/hooks";

/** Dot grid that powers on in a ripple from the centre, then lights up around the cursor. */
export function PhosphorField() {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced) return;
    let raf = 0;
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        el.style.setProperty("--mx", `${e.clientX - r.left}px`);
        el.style.setProperty("--my", `${e.clientY - r.top}px`);
        el.style.setProperty("--mo", e.clientY > r.bottom ? "0" : "1");
      });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => { window.removeEventListener("pointermove", onMove); cancelAnimationFrame(raf); };
  }, [reduced]);
  return (
    <div ref={ref} aria-hidden className="phosphor">
      <div className="phosphor-base" />
      <div className="phosphor-hot" />
      <div className="phosphor-ring" />
    </div>
  );
}

/** Headline whose letters power on one by one, like a CRT warming up. */
export function BootText({ text, start = 0, step = 38 }: { text: string; start?: number; step?: number }) {
  // letters are grouped per word so a line can only wrap between words
  let i = 0;
  const words = text.split(" ");
  return (
    <span className="glitch" data-text={text} aria-label={text}>
      {words.map((w, wi) => (
        <span key={wi} aria-hidden className="inline-block whitespace-nowrap">
          {Array.from(w + (wi < words.length - 1 ? "\u00a0" : "")).map((ch) => {
            const k = i++;
            return <span key={k} className="boot-ch" style={{ animationDelay: `${start + k * step}ms` } as CSSProperties}>{ch}</span>;
          })}
        </span>
      ))}
    </span>
  );
}

/** One listener for the whole page: the card under the pointer gets a soft light that follows it. */
export function Spotlight() {
  const reduced = useReducedMotion();
  useEffect(() => {
    if (reduced) return;
    let last: HTMLElement | null = null;
    const onMove = (e: PointerEvent) => {
      const card = (e.target as Element | null)?.closest?.(".card") as HTMLElement | null;
      if (last && last !== card) last.classList.remove("lit");
      last = card;
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty("--sx", `${e.clientX - r.left}px`);
      card.style.setProperty("--sy", `${e.clientY - r.top}px`);
      card.classList.add("lit");
    };
    const off = () => { last?.classList.remove("lit"); last = null; };
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", off);
    return () => { window.removeEventListener("pointermove", onMove); document.removeEventListener("pointerleave", off); };
  }, [reduced]);
  return null;
}

/** 0..1 page scroll progress, plus whether we've left the top. */
export function useScroll() {
  const [s, setS] = useState({ p: 0, away: false });
  useEffect(() => {
    let raf = 0;
    const read = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setS({ p: max > 0 ? Math.min(1, window.scrollY / max) : 0, away: window.scrollY > 12 });
    };
    const on = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(read); };
    read();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => { window.removeEventListener("scroll", on); window.removeEventListener("resize", on); cancelAnimationFrame(raf); };
  }, []);
  return s;
}
