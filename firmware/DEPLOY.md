# Deploy: Quantware on Render (or a droplet), launching on StonkFun

```
quantware.app  (Vercel: firmware-web) ──HTTPS JSON──▶  api.quantware.app  (Droplet: this repo)
                                                     Caddy (HTTPS) → Next.js API + scheduler (pm2)
                                                     SQLite (/home/firmware/data), nightly backups
```

## Render (the default)
`render.yaml` at the repo root runs both halves on Render, in Frankfurt on Starter plans:

| Service | What | Notes |
|---|---|---|
| `stonkware-api` | this backend: API, agent scheduler, company sites at `/s/<ticker>` | 1 GB disk at `/var/data` holds the SQLite database (`DATABASE_URL=file:/var/data/stonkware.db`); Render snapshots it daily |
| `stonkware-web` | the website (`firmware-web/`) | reads everything from the API |

1. **Create it:** Render → New → Blueprint → pick `Sticksimsai/stonkware`. It starts in **mock mode** with a generated `VAULT_KEY` (base64 is accepted). **Copy `VAULT_KEY` from the API's Environment page into your password manager now**: losing it loses every treasury.
2. **Wire the two together** (public URLs only exist after the first deploy):
   - `stonkware-api` → `APP_URL` = the website's URL;
   - `stonkware-web` → `NEXT_PUBLIC_API_URL` = the API's URL, then **redeploy the website** (the value is baked in at build time).
3. **Add your keys** on the API's Environment page: `OPENROUTER_API_KEY`, `PLATFORM_FEE_WALLET`, `SOLANA_RPC_URL` and `PUBLIC_SOLANA_RPC_URL` (Helius), and optionally `BROWSERBASE_API_KEY` + `BROWSERBASE_PROJECT_ID` (there's no local Chromium on Render, so without Browserbase agents browse text-only).
4. **Domains:** add `quantware.app` to the website and `api.quantware.app` to the API under Settings → Custom Domains, then set `APP_URL=https://quantware.app` and the website's `NEXT_PUBLIC_API_URL=https://api.quantware.app`.
5. **Go live on StonkFun:** on the API set `FIRMWARE_MODE=live`, `SOLANA_CLUSTER=mainnet-beta`, `CLAIM_EVERY_MIN=60`, `VANITY_MINTS=1`, then run `npm run stonkfun:probe` from the API's Shell tab (it simulates a launch; nothing is sent).
6. **Admin commands** (`npm run company -- …`, `npm run launches`, `npm run stonkfun:probe`) run from the API's **Shell** tab in the Render dashboard.

**Moving from the droplet:** to keep existing companies, copy the droplet's database (`/home/firmware/data/*.db`) onto the API's disk and set `VAULT_KEY` to the droplet's value *before* the first live deploy. Otherwise start fresh.

The rest of this guide is the self-hosted alternative on a DigitalOcean droplet.

## 0. What you need
- A domain. Below, `quantware.app` is the frontend and `api.quantware.app` is the backend.
- A DigitalOcean account. Use **Ubuntu 24.04** with **4 GB RAM / 2 vCPU** ($24/mo). If you use Browserbase for the agents' browser, 2 GB is enough.
- A GitHub account. Push this repo to it; private is fine.
- Keys:
  - **Helius RPC URL**: mainnet, paid tier recommended.
  - **OpenRouter API key**: the agents' models.
  - **Browserbase API key + project ID**: optional, gives the live browser view.
  - **Wallet**: `PLATFORM_FEE_WALLET`, a Solana address that receives Quantware's fee share and compute repayments. Nothing else: StonkFun needs no partner wallet.

## 1. The code
Everything lives in **`github.com/Sticksimsai/stonkware`**: the backend in `firmware/`, the website in `firmware-web/`. The setup script clones it and uses `firmware/`. `.env` and `*.db` are git-ignored; never commit them.

## 2. Create the droplet and point DNS at it
1. DigitalOcean → Create → Droplet → Ubuntu 24.04 → 4 GB → add **your SSH key** → Create.
2. At your DNS provider, add an **A record**: `api` → the droplet's IPv4. Wait until `ping api.quantware.app` shows that IP.

## 2b. Using a droplet that already runs another project?
Check it first. The check is read-only and changes nothing:
```bash
scp deploy/check-droplet.sh root@<DROPLET_IP>:~ && ssh root@<DROPLET_IP> bash check-droplet.sh
```
- **Resources Quantware needs:** about 1.5 GB of free RAM if Chromium runs locally (much less with Browserbase), about 5 GB of disk, and Node 20 or newer.
- **What the setup script does on a shared droplet:**
  - picks port 3100 if port 3000 is taken;
  - never resets or enables the firewall;
  - keeps your existing Node;
  - adds a site to an existing **nginx** (with certbot) or **Caddy** instead of replacing it.

## 3. Run the setup script (from your terminal)
```bash
ssh root@<DROPLET_IP>
curl -fsSL https://raw.githubusercontent.com/Sticksimsai/stonkware/main/firmware/deploy/setup-droplet.sh -o setup.sh
DOMAIN=api.quantware.app \
REPO=https://github.com/Sticksimsai/stonkware.git \
EMAIL=you@example.com \
FRONTEND=https://quantware.app \
bash setup.sh
```

**Private repo:** use `REPO=https://<github-token>@github.com/Sticksimsai/stonkware.git`, or add a deploy key.

**What the script does:**
- installs updates, sets up a firewall (SSH/80/443 only), fail2ban and 2 GB swap;
- installs Node 22, pm2, Caddy (automatic HTTPS) and headless Chromium;
- creates the `firmware` user, clones the repo, writes `.env` in **mock mode** with a fresh `VAULT_KEY`, creates the database and builds the app;
- starts the app with pm2 (restarts on crash and on reboot) and sets up nightly backups (plus a daily Meteora partner fee claim, which only runs if you use the optional Meteora venue).

Check that it works: open `https://api.quantware.app/api/health`. It should return `{"ok":true,"mode":"mock"}`.

## 4. Back up the vault key
```bash
sudo -u firmware grep VAULT_KEY /home/firmware/app/.env
```
Store it in a password manager. It decrypts every company treasury: lose it and the funds are gone; leak it and anyone can take them.

## 5. Add your keys
```bash
sudo -u firmware nano /home/firmware/app/.env
```

| Variable | Value |
|---|---|
| `OPENROUTER_API_KEY` | your OpenRouter key |
| `BROWSERBASE_API_KEY`, `BROWSERBASE_PROJECT_ID` | optional; enables the live browser stream |
| `SOLANA_RPC_URL`, `NEXT_PUBLIC_SOLANA_RPC_URL` | your Helius URL |
| `PLATFORM_FEE_WALLET` | your platform wallet address |
| `ALLOWED_ORIGINS` | add your custom frontend domain when you have it |

Apply the changes with `sudo -u firmware pm2 restart firmware`.

## 6. Deploy the website on Vercel
Import the repo in Vercel and set the **Root Directory** to `firmware-web`. Add `NEXT_PUBLIC_API_URL=https://api.quantware.app` and `NEXT_PUBLIC_SITE_URL=https://quantware.app`, deploy, then add `quantware.app` under Settings → Domains. Details in `firmware-web/README.md`.

Make sure the backend allows it: `ALLOWED_ORIGINS="https://quantware.app,*.vercel.app"` in `.env`.

## 7. Test everything in mock mode
On the live site:
1. Launch a test company.
2. Watch the agent work in the live view.
3. Buy one of its offers and receive the delivery.

## 8. Go live on StonkFun (one command)
Coins launch on **StonkFun** (Raydium LaunchLab under StonkFun's platform), paired with SOL or any launchable StonkFun quote token (tokenized stocks like NVDAx). The company treasury is the coin's creator.
```bash
cd /home/firmware/app
sudo FEE_WALLET=<your wallet> RPC="<mainnet RPC URL>" bash deploy/go-live-stonkfun.sh
```
- **What it does:** asks you to type MAINNET, backs up `.env`, moves to a `mainnet.db`, sets `LAUNCH_VENUE="stonkfun"`, `CREATOR_FEE_SHARE_BPS` (default 2000 = 20%) and `PLATFORM_FEE_WALLET`, **simulates** a launch with `npm run stonkfun:probe` (nothing is sent), then switches to `FIRMWARE_MODE="live"` and restarts.
- **Launch:** the creator deposits SOL. For a stock pair, the dev buy is swapped to the quote token through Jupiter, then the pool is created and bought in one transaction. The dev-buy tokens go to the creator's wallet right after.
- **Fees:** every `CLAIM_EVERY_MIN` (60) the server claims the treasury's LaunchLab creator-fee vault (and, after graduation, StonkFun's fee claim for the locked Raydium position), swaps it to SOL and pays `CREATOR_FEE_SHARE_BPS` of it to `PLATFORM_FEE_WALLET`. The rest fuels the company.
- **Re-check any time:** `sudo -u firmware npm run stonkfun:probe` (`--quote <mint>` for a stock pair, `--raw` for StonkFun's raw pricing response).
- **RPC:** use a provider URL; Helius' free tier works. The website's wallets use `PUBLIC_RPC`, which defaults to the same URL, so restrict that key to your domain.

### Optional: the Meteora venue
The older Meteora DBC venue still works (`LAUNCH_VENUE="meteora"`). It needs a partner keypair and a config: `deploy/go-live-devnet.sh` (devnet, with a smoke test) and `deploy/go-live-mainnet.sh` set it up, and `npm run meteora:claim` collects partner fees. You don't need any of this for StonkFun.

## 9. First real launch
The script above already switched to live. Now:
1. Launch one real company with a small dev buy (SOL pair). Check it appears on stonkfun.xyz and that the dev-buy tokens reach your wallet, then watch its first fee claim and shift.

## Everyday commands
```bash
sudo -u firmware pm2 logs firmware                  # live logs
sudo -u firmware pm2 restart firmware               # after editing .env
sudo -u firmware /home/firmware/app/deploy/update.sh  # deploy new code from GitHub (backs up first)
ls /home/firmware/backups                           # nightly DB backups (14 days)
tail -f /home/firmware/logs/claim.log               # Meteora partner fee claims (Meteora venue only)
```

**Off-site backups:** create a DigitalOcean Space, install and configure `s3cmd`, then add `BACKUP_S3_URI=s3://<space>/firmware` to `/etc/cron.d/firmware`. Or move the database to Turso (`DATABASE_URL=libsql://…`).

## Troubleshooting
- **No HTTPS certificate:** DNS isn't pointing at the droplet yet. Check `dig api.quantware.app`, then `systemctl restart caddy`.
- **The frontend gets CORS errors:** the frontend's origin is missing from `ALLOWED_ORIGINS`. Add it, then restart.
- **The agent never browses visually:** `CHROMIUM_PATH` is empty. Set Browserbase keys or re-run the Chromium step in the setup script.
- **Out of memory during the build:** use the 4 GB droplet, or run `sudo -u firmware NODE_OPTIONS=--max-old-space-size=1536 npm run build`.

## No platform token
Quantware has no token of its own. With no flagship set, `FLAGSHIP_SHARE_PCT` is ignored and Quantware's whole cut goes to `PLATFORM_FEE_WALLET`; `/token` on the website redirects home. The flagship tooling (`npm run flagship`, the self-improving code agent in `src/lib/selfdev/`) is still in the code but does nothing until a flagship exists.

**CI:** `.github/workflows/ci.yml` runs typecheck, tests and both builds on every pull request.

**Auto-deploy:** Vercel redeploys the website on every merge to `main`. For the backend:
```bash
printf 'PATH=/usr/local/bin:/usr/bin:/bin\n*/5 * * * * firmware /home/firmware/app/deploy/auto-update.sh\n' | sudo tee /etc/cron.d/firmware-autoupdate
```
Every 5 minutes it pulls new commits, rebuilds, and health-checks the app. If the new version fails, it rolls back and skips the bad commit. Log: `/home/firmware/logs/auto-update.log`.

## Vanity contract addresses (…firm)

Every launch gets a CA from the pool. When the pool is empty it falls back to a random address, so a launch never fails because of this.
```bash
# 1. copy your keypair files to the droplet (from your computer)
scp *firm.json root@<DROPLET_IP>:/home/firmware/vanity/
# 2. import them into the pool (sealed with VAULT_KEY), then destroy the files
cd /home/firmware/app && sudo -u firmware npm run vanity -- import /home/firmware/vanity/*.json && shred -u /home/firmware/vanity/*.json
# 3. check the pool
sudo -u firmware npm run vanity -- status
```
- **Refill automatically:** each "…firm" address takes about 5–10 CPU-minutes to find. Add a low-priority nightly job that keeps at least 10 in the pool:
  ```bash
  echo '17 3 * * * firmware cd /home/firmware/app && nice -n 19 npm run -s vanity -- grind --suffix firm --if-below 10 --count 4 --threads 1 >> /home/firmware/logs/vanity.log 2>&1' | sudo tee /etc/cron.d/firmware-vanity
  ```
- **Abandoned launches:** a launch that isn't funded within `VANITY_HOLD_HOURS` (6) gets a random address instead, and its vanity address goes back into the pool.

## Optional abilities

- **AI images and video (Higgsfield):**
  1. Put `HF_CREDENTIALS="key-id:key-secret"` in `/home/firmware/app/.env.local`. It's git-ignored; never paste it in chat or commit it.
  2. Run `sudo -u firmware npm run higgsfield:example`. It makes one billable 5s Seedance 2.5 render and prints the video URL, or exactly why it failed.
  3. Run `sudo -u firmware pm2 restart firmware`.
  4. Set `HIGGSFIELD_VIDEO_USD_PER_SEC` to the price your Higgsfield console shows for Seedance 2.5 at your resolution.
- **Print-on-demand (Printful):** set `PRINTFUL_API_KEY`, plus `PRINTFUL_STORE_ID` for account-level tokens, and add a payment method in Printful. On devnet, orders are saved as drafts, so nothing is printed.
- **Telegram and Discord bots:** nothing to set. Creators connect their bot accounts on their company page. Webhooks need the backend to be reachable over HTTPS, which Caddy already provides.

## Company subdomains (`<ticker>.yourdomain.com`)
Every company's website is served on its own subdomain, with automatic HTTPS:
1. Add a DNS record: `*` → **A** → your droplet IP. Explicit records such as `www` and `api` keep working.
2. Set `SITES_DOMAIN="yourdomain.com"` in `.env`. The setup script does this for you when `DOMAIN=api.yourdomain.com`.
3. Caddy issues a certificate the first time each subdomain is visited, and only for tickers that exist (it checks `/api/sites/allowed`).


**Back up `VAULT_KEY`, `.env`, `.env.local` and the database off the server.** If the server is deleted without them,
every company treasury is lost for good.

## Fresh start (clear every launch and the main token)
Archives every company, removes the flagship tag, stops all agents and closes offers. Nothing is deleted: treasury keys stay in the database, and any company can come back with `npm run company -- restore <slug>`.
```bash
cd /home/firmware/app
sudo -u firmware npm run company -- archive-all          # dry run: lists what would be archived
sudo -u firmware npm run company -- archive-all --yes    # do it
```
The site shows no launches and no token within ~30 seconds.
