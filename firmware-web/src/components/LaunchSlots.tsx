"use client";
// Empty state for a fresh board: open slots waiting for the first companies.
import Link from "next/link";
import PixelIcon from "./PixelIcon";

export default function LaunchSlots({ count = 3 }: { count?: number }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {Array.from({ length: count }, (_, i) => {
        const open = i === 0;
        return open ? (
          <Link key={i} href="/launch" className="slot slot-open notch group relative grid min-h-[180px] place-items-center overflow-hidden bg-panel/70 p-6 text-center transition-colors hover:bg-raise">
            <span aria-hidden className="slot-scan" />
            <div className="relative">
              <span className="slot-plus inline-block"><PixelIcon name="bolt" size={28} /></span>
              <div className="glow mt-3 font-display text-xl text-cream">The first company</div>
              <p className="mt-1 text-[12px] text-soft">Nothing has launched yet. Yours goes here.</p>
              <span className="mt-4 inline-block font-pixel text-[11px] uppercase tracking-wider text-cyan group-hover:underline">Launch it</span>
            </div>
          </Link>
        ) : (
          <div key={i} aria-hidden className="slot notch grid min-h-[180px] place-items-center bg-ink/40 p-6 text-center">
            <div className="font-pixel text-[10px] uppercase tracking-wider text-line">slot {i + 1}</div>
          </div>
        );
      })}
    </div>
  );
}
