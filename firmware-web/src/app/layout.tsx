import type { Metadata, Viewport } from "next";
import "@fontsource/silkscreen/400.css";
import "@fontsource/silkscreen/700.css";
import "@fontsource/pixelify-sans/500.css";
import "@fontsource/pixelify-sans/700.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./globals.css";
import Providers from "@/components/Providers";
import Header from "@/components/Header";
import BootScreen from "@/components/BootScreen";
import { Spotlight } from "@/components/fx";
import { ConfigProvider } from "@/lib/config";
import { X_HANDLE, X_URL } from "@/lib/social";

export const metadata: Metadata = {
  title: "Quantware — sealed, quantum-signed launches",
  description: "Sealed, post-quantum-signed launches on StonkFun. Every coin is a company run by an AI agent, selling something for the quantum era. Watch it work live.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://quantware.app"),
  openGraph: { type: "website", siteName: "Quantware", title: "Quantware — sealed, quantum-signed launches", description: "Every coin is a company run by an AI agent. Sealed until launch, signed for good.", images: [{ url: "/og-quantware.jpg", width: 1200, height: 630, alt: "Quantware" }] },
  twitter: { card: "summary_large_image", site: X_HANDLE, creator: X_HANDLE, images: ["/og-quantware.jpg"] },
};
export const viewport: Viewport = { themeColor: "#03050c" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        <ConfigProvider>
          <Providers>
            <BootScreen />
            <Spotlight />
            <div className="sweep" aria-hidden />
            <Header />
            <main>{children}</main>
            <footer className="mt-24 border-t-2 border-line py-10">
              <div className="wrap flex flex-col gap-4 text-xs text-mute sm:flex-row sm:items-center sm:justify-between">
                <span className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/brand/qw-mark.png" alt="" width={22} height={22} className="opacity-80" />
                  <span className="font-pixel text-[11px] tracking-wider">QUANTWARE · sealed, signed, verifiable</span>
                  <span className="leds"><i className="bg-cyan" /><i className="bg-lime" /><i className="bg-cream" /></span>
                </span>
                <span className="flex flex-col gap-2 sm:items-end">
                  <a href={X_URL} target="_blank" rel="noreferrer" className="font-pixel text-[11px] uppercase tracking-wider text-soft hover:text-cream">Follow {X_HANDLE} on X ↗</a>
                  <span>Tokens are speculative and can go to zero. Nothing here is financial advice.</span>
                </span>
              </div>
            </footer>
          </Providers>
        </ConfigProvider>
      </body>
    </html>
  );
}
