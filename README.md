# Regime Radar

**Is this coin trending, ranging, or panicking?** Regime Radar answers with one badge, the exact rule that fired, and what a regime filter would have done over the same window. Built on the CoinMarketCap Pro API for **Build with CMC: API Hackathon Round 2** (dashboards + trading tools tracks).

## Run it

Open `index.html` in any browser. No build step, no dependencies.

- **Demo Mode** (default): full pipeline on bundled synthetic data shaped like the CMC OHLCV response — 180 daily candles for BTC, ETH, SOL, BNB, XRP. No key needed.
- **Live Mode**: paste a CoinMarketCap Pro API key (the hackathon's free Startup tier works). The key is stored only in your browser's localStorage and sent only to CoinMarketCap.

## CMC endpoints used

| Endpoint | Job |
|---|---|
| `GET /v1/cryptocurrency/map?symbol=…` | Resolve a symbol/name search to a stable CMC ID |
| `GET /v3/cryptocurrency/quotes/latest?id=…&convert=USD` | Live price + 24h change header |
| `GET /v2/cryptocurrency/ohlcv/historical?id=…&count=180&interval=daily` | Daily candles for ADX/ATR/regime computation (Startup-tier endpoint) |
| `GET /v2/cryptocurrency/ohlcv/latest?id=…` | Append today's in-progress candle |
| `GET /v3/cryptocurrency/quotes/historical?id=…` | Fallback when the tier caps the OHLCV window; candles derived from daily quotes and labelled as approximations in-app |

Base URL `https://pro-api.coinmarketcap.com`, auth via `X-CMC_PRO_API_KEY` header. One OHLCV call per coin view, cached per session to conserve credits.

**CORS note:** the CMC Pro API sends no browser CORS headers, so Live Mode in a browser needs a proxy. The app has an optional proxy-prefix field — point it at a proxy you control (a proxy sees your key in transit). The same fetch code runs unchanged server-side, where no proxy is needed.

## Methodology

Indicators are computed in-browser from daily OHLCV: **ADX(14)**, **+DI/−DI**, **ATR(14)**, Wilder smoothing. Regime rules (the UI prints the exact rule that fired):

- **Panic** — ATR% ≥ 2× its trailing-60-day median *and* the day closed down
- **Trending Up / Down** — ADX ≥ 25, direction from +DI vs −DI
- **Ranging** — ADX < 25

The backtest panel compares *long only while the prior day's regime is Trending Up* against buy & hold over the same window: total return, max drawdown, days in market, entries.

## Honest limitations

- ADX lags: it confirms trends after they start and exits late. The badge can read Trending Up days into a reversal.
- The 25 threshold and 14-period window are conventions; borderline days classify differently under other windows.
- The backtest is a single-window illustration with no fees, slippage, or funding. It is not expected performance and not financial advice.
- Demo Mode data is synthetic (seeded generator in `tools/gen-data.cjs` in the build repo) and labelled as such in the UI. Live Mode uses real CMC data.

## Provenance

The regime rules come from the builder's 14-day paper tests of regime-gated strategies (ADX ≥ 25 trend gate, ATR panic rules) run before this hackathon. Regime Radar turns that research into a public instrument on CMC data.

## Files

- `index.html` — page + styles
- `app.js` — UI, Demo/Live data layers, CMC fetch code
- `engine.js` — ADX/ATR/regime/backtest engine (shared verbatim with the stats run that produced the submission numbers)
- `data.js` — bundled synthetic demo dataset

Built by George Agbe (Lagos, Nigeria) · GitHub: georgeonweb3 · X: @georgebuilding2
