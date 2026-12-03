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
          Four short steps, about two minutes. An AI agent runs your coin as a company from the moment it&apos;s live.
        </p>
        <div className="mt-10"><LaunchForm /></div>
      </div>
    </div>
  );
}
