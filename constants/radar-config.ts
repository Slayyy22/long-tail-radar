// Where the app reads market data from. All CoinGecko calls go through our own backend
// (backend/ in this repo), which adds the API key server-side: no key ships in the APK.
// The URL is not a secret. Override it with EXPO_PUBLIC_BACKEND_URL to use your own deployment;
// set it to an empty string to read CoinGecko's keyless onchain API directly instead.
const DEFAULT_BACKEND_URL = 'https://long-tail-radar.stockpass-dev.workers.dev'
export const BACKEND_URL = (process.env.EXPO_PUBLIC_BACKEND_URL ?? DEFAULT_BACKEND_URL).replace(/\/$/, '')

export const ATTRIBUTION = 'Data by CoinGecko API'
export const ATTRIBUTION_URL = 'https://www.coingecko.com/en/api'

export const NETWORK = 'solana'
