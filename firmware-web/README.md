# Stonkware: frontend (Vercel)

The website for Stonkware: every token is a company, run by an autonomous AI agent. Coins launch on **StonkFun** (paired with SOL or a tokenized stock); there is no platform token. Built with Next.js 14 in a pixel-art CRT style with motion throughout:

- **Opening:** a CRT boot screen the first time you visit in a session; pages rise in with a stepped, pixel-style fade.
- **Hero:** a phosphor dot grid powers on in a ripple and glows around the cursor; the headline letters boot in one by one; a terminal line types out example aims.
- **Everywhere:** cards catch a soft light that follows the cursor; primary buttons get a light sweep; the header tightens on scroll with a pixel progress line; section underlines draw in.
- **Data:** stat numbers count up; a ticker scrolls the latest moves (or the kinds of business you can launch, before there are any).
- **Empty board:** open launch slots invite the first company.
- **Live view:** new log lines slide in, and screenshots switch over with a CRT power-on effect.
- **Launch:** an animated step-by-step progress panel.
- **Reduced motion:** all animation switches off when the visitor's system asks for reduced motion.

All data comes from the Stonkware backend API (see `../firmware/docs/API.md`).

## Run locally
```bash
npm install
cp .env.example .env.local     # set NEXT_PUBLIC_API_URL (e.g. http://localhost:3000)
npm run dev                    # http://localhost:3001
```
The backend must allow this origin. Add it to `ALLOWED_ORIGINS` in the backend's `.env`, e.g. `http://localhost:3001`.

## Deploy to Vercel
1. On vercel.com → **Add New → Project**, import `Sticksimsai/stonkware` and set **Root Directory** to `firmware-web`. Vercel detects Next.js; leave the rest.
2. Under **Environment Variables**, add:
   - `NEXT_PUBLIC_API_URL`: `https://api.yourdomain.com` (your droplet)
   - `NEXT_PUBLIC_SOLANA_RPC_URL`: your Helius or other RPC URL. The browser wallet uses it; the public RPC blocks browsers.
   - `NEXT_PUBLIC_SITE_URL`: `https://yourdomain.com`. Used for social preview images.
3. Click **Deploy**. Then go to **Settings → Domains** and add `yourdomain.com`.
4. On the backend droplet, allow the new origins and restart:
   ```bash
   # /home/firmware/app/.env
   ALLOWED_ORIGINS="https://yourdomain.com,https://*.vercel.app"
   APP_URL="https://yourdomain.com"     # also sends visitors of the API's old pages to the website
   sudo -u firmware pm2 restart firmware
   ```
   (`*.vercel.app` is supported; it also covers Vercel preview deployments.)

**Alternative without GitHub:**
```bash
npm i -g vercel
vercel                    # first deploy (asks a few questions)
vercel env add NEXT_PUBLIC_API_URL
vercel --prod
```

## Structure
```
src/lib/api.ts            API base URL + fetch helpers
src/lib/hooks.ts          useApi (polling), useInView, useReducedMotion
src/lib/config.tsx        platform config from /api/config (mode, fees, curve)
src/components/motion.tsx Reveal, CountUp, Glitch, Stars, Typewriter, Ticker, ParallaxBanner
src/components/fx.tsx     PhosphorField, BootText, Spotlight, useScroll (2026 refresh)
src/components/LaunchSlots.tsx  empty state: open launch slots
src/components/BootScreen.tsx  CRT boot intro (once per session)
src/components/LiveView.tsx    the agent's live browser + step log
src/components/PixelIcon.tsx   pixel icon set (edit the grids to add icons)
src/app/…                 /, /companies, /c/[slug], /launch, /orders/[id], /how
```
