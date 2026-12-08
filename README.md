# Long-Tail Radar

**Scan before you buy. Nightwatch after you buy.**

A native Android app for Solana Seeker that finds long-tail tokens moving right now, shows the on-chain facts behind each one in plain language, lets you buy through your own wallet, and then keeps watching the token for you: you get a push notification when the creator wallet sells, liquidity is pulled or selling turns heavy.

Built for the **Long Tail: CoinGecko API Hackathon on Solana**, Seeker Mobile Apps track.

> Data by CoinGecko API

**APK:** see [Releases](../../releases) · **Demo video:** _link added at submission_

---

## Why

Most tokens people actually trade sit far outside the top 100. On a phone, you usually meet them in a post on X or Telegram, and have seconds to decide. Scanners help before the buy and then go quiet, but on long-tail tokens the damage usually comes after: the creator dumps, liquidity disappears, holders rush for the exit. Long-Tail Radar covers both sides.

## What it does

|                    |                                                                                                                                                                                                                                                         |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Radar**          | Trending and new Solana pools from CoinGecko, refreshed every minute, with quick flags (thin liquidity, under 1 hour old, more sellers than buyers, sharp 1h drop).                                                                                     |
| **Scan**           | Paste an address or any link that contains one (pump.fun, DexScreener, Solscan…), or **share it to the app** from X, Telegram or a browser.                                                                                                             |
| **Before you buy** | Mint and freeze authority, honeypot flag, top-10 holder share, creator wallet share, liquidity, pool age, CoinGecko's GT score, recent buy/sell flow and creator selling. Each check shows its number and source; worst first; unknown stays unknown.   |
| **Buy**            | A Jupiter quote (amount out, minimum after slippage, price impact, route), signed and sent by your wallet through Seeker Connect / Mobile Wallet Adapter. The app never holds keys or funds.                                                            |
| **Nightwatch** (guard) | One tap after you buy. A backend checks the token every minute and sends a push notification when: the **creator wallet sells**, **liquidity falls 40%+**, or **selling outweighs buying 3:1 in 10 minutes**. Tapping the alert opens the token's scan. |

Alerts and checks describe what the data shows. The app never says buy, sell or wait.

---

## How CoinGecko API is used

CoinGecko onchain data is the core of every screen, read through the app's own backend so the API key never ships in the APK (`backend/src/proxy.ts`).

| Endpoint                                                                       | Used for                                                                                                              |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `/onchain/networks/solana/trending_pools`, `/new_pools` (`include=base_token`) | the Radar feeds and their quick flags                                                                                 |
| `/onchain/networks/solana/tokens/{mint}/info`                                  | mint/freeze authority, honeypot, holders count and top-10 share, creator wallet and its share, GT score and its parts |
| `/onchain/networks/solana/tokens/{mint}/pools`                                 | liquidity, pool age, most liquid pool (also used by Nightwatch every minute)                                               |
| `/onchain/networks/solana/pools/{pool}/trades`                                 | recent buy/sell flow, creator selling on the scan, and Nightwatch's creator-sold and heavy-selling alerts                  |
| `/onchain/networks/solana/pools/{pool}/ohlcv/{timeframe}`                      | price history (client in `lib/coingecko.ts`)                                                                          |

CoinGecko data is attributed on every screen where it appears.

## How Solana Mobile is used

- Scaffolded with `npx solana-mobile@latest create` from the official **expo-kit-minimal** template.
- **Seeker Connect / Mobile Wallet Adapter** for connecting and signing (`components/seeker-wallet-provider.tsx`). Buying signs and sends a Jupiter swap transaction with the user's wallet (`components/buy-card.tsx`, `lib/jupiter.ts`). The Wallet tab keeps the template's connect / sign-message flow.
- Things that only make sense on a phone: **Android share target** (share a token link from any app), **push notifications** that arrive with the app closed and open the token when tapped.
- Mainnet by default (the radar shows mainnet tokens and Jupiter routes on mainnet); devnet can be selected on the Wallet tab.

---

## Architecture

```
Android app (Expo, React Native, Solana Kit)
  ├─ Radar / Scan / Token / Nightwatch screens
  ├─ Seeker Connect (MWA) ── wallet signs Jupiter swaps
  └─ HTTPS ──► backend Worker (Cloudflare)
                 ├─ /onchain/...  CoinGecko proxy (allow-listed, cached, key added server-side)
                 ├─ /guard/...    watch registration, alert history
                 ├─ cron, every minute: check watched tokens on CoinGecko pools + trades
                 └─ Expo push ──► FCM ──► phone
```

## Run it

**App**

```bash
npm install
npx eas-cli build --platform android --profile development   # or download the APK from Releases
npx expo start --dev-client
```

The app talks to the deployed backend by default. To use your own, copy `.env.example` to `.env` and set `EXPO_PUBLIC_BACKEND_URL`. Push alerts need your own Firebase `google-services.json` (not committed) and an FCM V1 key in your Expo project.

**Backend** (`backend/`, see its README)

```bash
cd backend
npm install
npx wrangler d1 create long-tail-radar        # put the id in wrangler.jsonc
npx wrangler d1 execute long-tail-radar --remote --file=sql/schema.sql
npx wrangler secret put COINGECKO_API_KEY
npx wrangler deploy
```

**Tests**

```bash
npm test               # app: scan rules, parsers, Jupiter amounts, Nightwatch client, template tests
cd backend && npm test # proxy allow-list, alert rules, end-to-end watcher on a local D1
```

## Built during the hackathon

The project was created on 7 December 2026 from the official Solana Mobile template; everything beyond the template (radar, scan, buy, Nightwatch, share target, backend) was written during the hackathon.

## Screenshots

_Added at submission._

## Licence

Apache-2.0 (from the template).
