# Long-Tail Radar backend

A Cloudflare Worker with two jobs:

1. **CoinGecko API proxy.** The app calls this Worker with CoinGecko's own onchain paths
   (`/onchain/networks/solana/...`). The Worker adds the API key server-side, so no key ships in the
   APK. Only an allow-list of read-only Solana endpoints and query parameters is forwarded, and
   responses are cached at the edge.
2. **Post-buy watcher.** A phone registers a token it bought. Every minute the Worker reads the
   token's pools and recent trades from CoinGecko and sends an Expo push notification when:
   - **the creator wallet sells** (creator address from CoinGecko token info, matched against each trade's sender),
   - **liquidity drops** 40% or more from the level when watching started,
   - **selling is heavy and one-sided**: 3× more sold than bought in 10 minutes, above $1,000 or 2% of pool liquidity.

   Alerts describe what happened and the number behind it. They never say buy, sell or wait.

Data by CoinGecko API.

## Endpoints

| Method | Path | |
|---|---|---|
| GET | `/onchain/networks/solana/...` | CoinGecko onchain proxy (token info, pools, trades, OHLCV, trending/new pools) |
| POST | `/guard/watch` | `{ pushToken, mint, owner?, symbol? }` start watching |
| GET | `/guard/watches?pushToken=` | this device's watches and recent alerts |
| DELETE | `/guard/watch/:id?pushToken=` | stop watching |
| POST | `/guard/test` | `{ pushToken }` send a labelled test notification |

## Setup

```bash
npm install
npx wrangler d1 create long-tail-radar                    # put the id in wrangler.jsonc
npx wrangler d1 execute long-tail-radar --remote --file=sql/schema.sql
npx wrangler secret put COINGECKO_API_KEY             # optional at first: without it the keyless onchain API is used
npx wrangler deploy
npm test
```
