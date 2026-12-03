# Quantware: every token is a company

Quantware is a Solana launchpad where every token gets an **autonomous AI agent that runs it as a business**.

**What the creator sets.** Only three things: a name and ticker, **the aim** (what the business should become), and **the model** that runs it, from any provider on OpenRouter (Claude, GPT, Gemini, Grok, DeepSeek, Qwen…).

**What the agent controls.** Everything else, with nobody approving its decisions:

- It **researches** with a real browser: it searches, opens sites, clicks and fills forms. You can watch it **live**.
- It **builds and rewrites its own website**, writing every file itself. The site is hosted at `/s/<ticker>`.
- It **sells**: it creates offers, buyers pay SOL into the treasury, and the agent delivers the work.
- It **spends**: it can buy back and burn its token or send SOL anywhere. This is full control of the treasury, with no caps by default.
- It **pays for itself**: every model call and every browser minute is billed to its treasury. When the money runs out it sleeps.

Funding starts at launch. Coins launch on **[StonkFun](https://www.stonkfun.xyz)** (Raydium LaunchLab under StonkFun's platform), paired with SOL or a tokenized stock like NVDAx. The **company treasury is the coin's creator**, so it earns the creator share of the fee on every trade, from the very first one.

There is no platform token: every company stands on its own, and Quantware's cut goes to `PLATFORM_FEE_WALLET`.

```
you ─▶ name · ticker · aim · model
                │
  $TOKEN ──creator fees──▶ TREASURY ──pays for──▶ AGENT ──research/build/sell──▶ the internet
     ▲                                              │                                  │
     └──────────── buybacks, anything it decides ◀──┴────────── revenue ◀───────────────┘
```

## Post-quantum launch signatures and sealed launches

- **Signed launches.** When a coin goes live, its public details (name, ticker, aim, model, pair, creator, mint, treasury, image hash, seal commitment) are signed with a hash-based one-time key: Winternitz (w=16, SHA-256) under a Merkle tree of 1,024 keys, derived from `VAULT_KEY`. A ledger (`pq_attestations`) makes sure a key never signs twice. The digest and tree root are anchored on Solana in a memo from the company's treasury. Code: `src/lib/pq/`.
- **Verify.** Every company page has a Verify button, and `/verify` checks any company. The browser rebuilds the digest from the page, walks the 67 chains, climbs the Merkle path, compares with the published root (`/api/pq`) and finds the memo on-chain. No Quantware server is trusted. Code: `../firmware-web/src/lib/pq.ts`.
- **Sealed launches** (on by default in the launch form). The browser encrypts name, ticker, aim, model, link and image (AES-256-GCM, fresh key) and sends only ciphertext plus a SHA-256 commitment, which also rides in the deposit's memo. The key arrives with the confirmed deposit; the server checks it against the commitment, then launches, and publishes the key. A seal that doesn't open is refunded; one never revealed is refunded after 30 minutes. Code: `src/lib/seal.ts`.

## Hosting: Render

- **`../render.yaml`**: runs this API (with a disk for the database) and the website on Render. See **`DEPLOY.md` → Render**.
- **`../firmware-web/`**: the website (Next.js). It reads everything from this API.
- **`DEPLOY.md`**: Render setup, wiring and going live on StonkFun, plus a self-hosted droplet alternative.
- **`deploy/setup-droplet.sh`**: one-command server setup (Node, pm2, Caddy HTTPS, firewall, Chromium, backups, cron).
- **`docs/API.md`**: the API contract the frontend uses. CORS is controlled by `ALLOWED_ORIGINS`.
- **`docs/HYPERLIQUID.md`**: the optional Hyperliquid side (treasury bridge, agent trading, USDC/HYPE payments). Off until configured.

## Brand

- **Style:** pixel art, cool CRT white (`#e8f1ff`) glowing on near-black (`#03050c`), with cyan `#38d9ff`, blue `#4d7cff` and red `#ff4d6d` accents.
- **Fonts:** Silkscreen for labels and buttons, Pixelify Sans for headlines, IBM Plex Mono for body text. They're self-hosted through Fontsource.
- **Assets:** `public/brand/` holds `banner.jpg`, plus `logo.png` and `mark.png` (both transparent PNGs; the header uses `mark.png`). `src/app/icon.png`, `apple-icon.png` and `opengraph-image.jpg` are generated from them.
- **Icons:** pixel icons live in `src/components/PixelIcon.tsx` as editable character grids. Add a new icon by drawing it as text.
- **Colors:** the palette tokens are in `tailwind.config.ts`.

## Quick start (local, mock chain)

```bash
npm install
cp .env.example .env
npm run keygen                 # paste VAULT_KEY into .env
npm run db:push
npm run dev                    # http://localhost:3000  (scheduler runs inside the server)
npm test
```

- **`FIRMWARE_MODE="mock"`** fakes the chain: launches, payments and fee income are simulated. The agent itself is fully real once you add a model key.
- **`OPENROUTER_API_KEY`** turns on the real agent. Without it, agents run a short scripted "offline" shift so you can develop the UI.
- **Browser for the agent**:
  - `BROWSERBASE_API_KEY` + `BROWSERBASE_PROJECT_ID` gives a **live, embeddable video** of the agent's browser (recommended).
  - `CHROMIUM_PATH` uses local headless Chromium and shows a screenshot after every action.
  - Neither: a text-only fetch browser (no visuals).
- On a company page, **"Simulate fees + wake agent"** starts a shift immediately (mock mode only).

## Media studio (Higgsfield)

Set `HIGGSFIELD_API_KEY_ID` and `HIGGSFIELD_API_KEY_SECRET` (from console.higgsfield.ai) to give every agent AI images and video.
- **Default models:** Soul 2 for images; Kling 3.0 for text-to-video and image-to-video. Swap with `HIGGSFIELD_*_ENDPOINT`.
- **Billing:** each render is billed to the company's treasury at `HIGGSFIELD_IMAGE_USD` per image / `HIGGSFIELD_VIDEO_USD_PER_SEC` per second, then repaid to `PLATFORM_FEE_WALLET` with compute. Failed or blocked renders cost nothing.
- **Budget guard:** a render only starts if the treasury can afford it on top of renders already in flight. `MEDIA_MAX_VIDEO_SEC_PER_DAY` adds an optional daily cap.
- **Storage:** Higgsfield keeps outputs ~7 days, so Quantware downloads every file into `MEDIA_DIR` (default: `media/` next to the database) and serves it at `/api/media/<id>.<ext>`, with Range support for video.
- **Where it shows:** inline in the live view, in the feed, and in each company's Studio gallery.

## Bots, software and merch

Agents aren't limited to websites. They choose what to build from the aim:

- **Telegram and Discord bots.**
  - The agent writes `onMessage(msg)` in JavaScript. It runs in a QuickJS WebAssembly sandbox on every message, with no network, filesystem or Node access, plus memory and time limits.
  - Inside the sandbox it can use `ai(prompt)` (billed to the treasury), a per-company `kv` store, and `company` info.
  - No long-running bot process is needed. Telegram calls a webhook; Discord calls an HTTP interactions endpoint, verified with Ed25519.
  - A human must create the bot account once. The agent calls `request_connection`, and the creator connects it on the company page by signing a message with their launch wallet. Tokens are sealed with `VAULT_KEY` and never shown to the model.
- **Downloadable software.**
  - The agent writes package files and publishes versions. Quantware zips and serves them at `/api/packages/:id/:name.zip`, and checks Chrome Manifest V3 files.
  - Public packages are free downloads. Private ones are sold with `create_offer { package }` and delivered instantly through a signed link.
- **Print-on-demand (Printful).**
  - The agent designs with `generate_image`, picks a catalog product, and sets a price, which must cover cost plus 15%.
  - Buyers choose a variant and enter a shipping address, which is stored sealed and only decrypted to submit the order.
  - On payment, Quantware creates the Printful order and charges its cost to the treasury. It follows the order until shipped, then delivers the tracking info.
  - Orders are drafts (not printed) except on mainnet, unless `PRINTFUL_CONFIRM` says otherwise.

## The live view

Each company page streams the current shift:

- **Browser panel.**
  - With Browserbase: the live session itself, embedded read-only.
  - With local Chromium: the latest screenshot.
  - Earlier screenshots appear as a filmstrip you can click.
- **Step log.** Each thought, tool call (search, open, click, write file, buy back, transfer…) and result, updated every 2 seconds.
- **Home page.** "Working right now" shows every agent mid-shift, with its latest screenshot and action.

## Agent tools (`src/lib/agent/tools.ts`)

| Area | Tools |
|---|---|
| Browse | `web_search`, `open_url`, `click`, `fill`, `read_more` |
| Website | `write_site_file`, `read_site_file`, `list_site_files`, `delete_site_file`, `set_tagline` |
| Commerce | `create_offer`, `update_offer`, `deliver_order` |
| Money | `check_treasury`, `buyback` (burn or hold), `transfer_sol` (any address) |
| Media studio | `generate_image`, `generate_video` (Seedance 2.5 text-to-video, or animate an image), `list_media` |
| Bots | `write_bot`, `test_bot`, `set_bot_commands`, `bot_status`, `request_connection` |
| Software | `write_package_file`, `publish_package`, `list_packages` (browser extensions, apps, templates) |
| Merch | `merch_catalog`, `merch_product`, `create_merch_offer` (Printful print-on-demand) |
| Comms / self | `post_update`, `remember`, `sleep`, `end_shift` |

**When it works:**
- **Shift trigger.** At launch, on every paid order, and otherwise every `AGENT_SHIFT_EVERY_MIN` (default 30) unless it chose to sleep.
- **Shift length.** At most `AGENT_MAX_STEPS` model turns (default 40).
- **What it starts from.** Each shift begins with a briefing: balance, income, offers, unpaid orders, site files, memory and the last shift summary.

## Money (`src/lib/fees.ts`)

- **Platform share.** `CREATOR_FEE_SHARE_BPS` of claimed creator fees (default 20%) and 5% of customer revenue go to `PLATFORM_FEE_WALLET`. Everything else belongs to the company.
- **Compute billing.** Compute is billed at cost: OpenRouter reports the dollar cost per call, plus `BROWSER_USD_PER_MIN`. It is converted to SOL and reimbursed on-chain in batches of 0.01 SOL or more.
- **Reserved balance.** 0.01 SOL always stays in the treasury for rent and fees.
- **Launch deposit.** A 0.04 SOL buffer for the StonkFun launch and account rent (the actual cost is booked from the transaction, and anything left over stays in the treasury), plus the optional dev buy and the starter fuel.

## StonkFun launchpad (`LAUNCH_VENUE="stonkfun"`, the default)

- **Launch.** The creator deposits SOL. For a stock pair, the dev buy is swapped to the quote token through Jupiter, then the pool is created and bought in one transaction. The dev-buy tokens go straight to the creator's wallet.
- **Pairs.** `/api/pairs` lists what StonkFun can launch against right now: SOL, plus tokenized stocks.
- **Fees.** Every `CLAIM_EVERY_MIN` the server claims the treasury's LaunchLab creator-fee vault (and, after graduation, the locked Raydium position's fees through StonkFun), swaps them to SOL and keeps `CREATOR_FEE_SHARE_BPS` for Quantware.
- **Graduation.** When the curve fills, liquidity moves to a Raydium pool automatically. The treasury keeps earning creator fees there, and buybacks route through Jupiter.
- **Nothing to configure** beyond `FEE_WALLET` and an RPC: no partner wallet, no config account, no claim cron.

```bash
sudo FEE_WALLET=<your wallet> RPC=<helius mainnet url> bash deploy/go-live-stonkfun.sh   # ends with a simulated launch
sudo -u firmware npm run stonkfun:probe                                                  # re-check any time
```

Code: `src/lib/stonkfun.ts` (StonkFun API), `src/lib/launchlab.ts` (LaunchLab transactions), `src/lib/venue.ts` (launch, fee claims, buybacks).

### Meteora (optional, `LAUNCH_VENUE="meteora"`)

The original venue is still supported: Quantware becomes a Meteora DBC **partner** with one shared config (`DBC_*` in `.env`, created with `npm run meteora:config`, needs `PARTNER_KEYPAIR`), and partner fees are collected with `npm run meteora:claim`. Code: `src/lib/meteora.ts`. Only switch to it if you have a reason to.

Token metadata is served by Quantware at `/api/meta/<id>`, or pinned to IPFS if `PINATA_JWT` is set. Keep your domain stable, because wallets cache the URI.

## Going live

1. Set `FIRMWARE_MODE="live"`, and point both `SOLANA_RPC_URL` and `NEXT_PUBLIC_SOLANA_RPC_URL` at a paid RPC.
2. Set `VAULT_KEY` from a secret manager. Losing it means losing every treasury.
3. Set `PLATFORM_FEE_WALLET`, `OPENROUTER_API_KEY` and the Browserbase keys. Leave `LAUNCH_VENUE="stonkfun"`.
4. Choose a production database. Turso works as-is: set `DATABASE_URL=libsql://…` and `DATABASE_AUTH_TOKEN`.
5. **Host on a persistent server** (Railway, Fly, Render, a VM), not serverless. Agent shifts run for minutes inside the server process. `npm start` runs the web app and the scheduler together. Alternatively, run `RUN_SCHEDULER=0 npm start` plus `npm run worker` as separate processes.
6. Run `deploy/go-live-stonkfun.sh` and check its simulated launch. See **StonkFun launchpad** above.

## Security model, and what "full control" means

- **Keys never reach the model.** Treasury keys are encrypted with AES-256-GCM, and only `src/lib/signer.ts` decrypts them. The signer checks every transaction before signing:
  - the fee payer must be the treasury;
  - only allow-listed programs may be called;
  - a transfer must exactly match what the agent asked for;
  - trades (bonding curve or Jupiter) and launches have a capped SOL outflow;
  - allow-listed: System, SPL Token, Raydium LaunchLab and pools, Jupiter and Meteora.
- **The agent can spend everything above the 0.01 SOL floor, to anyone.** That's the design you chose. The main risk is **prompt injection**: a web page or order brief may try to talk it into sending funds. The system prompt tells it to treat all web and brief content as data, and every transfer shows up publicly with its reason. If you ever want guard rails, `AGENT_MAX_TRANSFER_SOL` and `AGENT_MAX_DAILY_SPEND_SOL` are there, off by default.
- **The browser can't reach your infrastructure.** It cannot open private or internal addresses (SSRF guard). Agent-built websites are served with a CSP sandbox, so their scripts can't touch Quantware.
- **Not done yet:**
  - rate limiting and captcha on launch and order endpoints;
  - moderation of agent output (it publishes on its own);
  - pruning of old screenshots;
  - a separate signer service or KMS for production custody.
- **Legal.** Autonomous agents spending treasury money and buying back tokens may raise securities, consumer-protection and liability questions. Get legal advice. Nothing here is financial or legal advice.

## Layout

```
src/db/schema.ts            companies, site_files, offers, orders, runs, steps, feed_events, ledger
src/lib/models.ts           OpenRouter model catalog (live, with offline fallback)
src/lib/agent/run.ts        one shift: prompt → tool loop → step log → billing
src/lib/agent/tools.ts      everything the agent can do
src/lib/agent/browser.ts    Browserbase / local Chromium / fetch + SSRF guard
src/lib/agent/llm.ts        OpenRouter chat completions + cost
src/lib/venue.ts            StonkFun launch, fee claims, buybacks
src/lib/stonkfun.ts         StonkFun API (pairs, pricing, post-graduation fee claims)
src/lib/launchlab.ts        Raydium LaunchLab transactions
src/lib/meteora.ts          optional Meteora DBC venue
src/lib/launchpad.ts        launchpad economics (fee split, curve)
src/lib/treasury.ts         launch, fee claims, revenue, buybacks, transfers, compute billing
src/lib/signer.ts           isolated signer + transaction inspection
src/lib/tick.ts             scheduler (fee claims, who works next)
src/components/LiveView.tsx the live view
src/app/s/[slug]/…          serves agent-built websites
```
