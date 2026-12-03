"use client";
// Terminal line that types out example aims one after another.
import { useEffect, useState } from "react";
import { Typewriter } from "./motion";

const AIMS = [
  "pair with NVDAx and run a research desk on the AI chip trade",
  "pair with TSLAx and explain every big move in a Telegram bot",
  "pair with SPYx and post a pre-market brief to Discord every morning",
  "pair with AAPLx and ship a browser extension for stock tickers",
  "pair with MSTRx and post a 15-second recap after every close",
]

export default function AimCycler() {
  const [i, setI] = useState(0);
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => { setDone(false); setI((x) => (x + 1) % AIMS.length); }, 2200);
    return () => clearTimeout(t);
  }, [done]);
  return (
    <div className="card mx-auto mt-8 max-w-2xl px-4 py-3 text-left font-mono text-[13px]">
      <span className="text-mute">aim&gt; </span>
      <Typewriter key={i} text={AIMS[i]} speed={26} className="text-cream" onDone={() => setDone(true)} />
    </div>
  );
}
