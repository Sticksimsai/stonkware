"use client";
import LaunchForm from "./LaunchForm";
import { Glitch, Stars } from "@/components/motion";

export default function LaunchPage() {
  return (
    <div className="page-enter relative">
      <Stars count={22} seed={11} className="h-72" />
      <div className="wrap relative py-12">
        <div className="label flex items-center gap-2"><span className="leds"><i className="bg-cyan" /><i className="bg-lime" /><i className="bg-cream" /></span>launch</div>
        <h1 className="mt-2 text-4xl font-display font-bold text-cream glow-strong"><Glitch text="Launch it sealed." /></h1>
        <p className="mt-3 max-w-2xl text-soft">
          Pick a stock to pair with, name your coin, give it a job and choose its mind. About two minutes.
          Everything stays encrypted in your browser until the coin is live on StonkFun, then the launch is signed with a post-quantum key anyone can verify.
          From there an AI agent runs the company, in public, with its own treasury as creator.
        </p>
        <div className="mt-10"><LaunchForm /></div>
      </div>
    </div>
  );
}
