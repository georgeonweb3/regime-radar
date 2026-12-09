// Regime Radar engine — ADX(14)/ATR(14) Wilder, regime classification, gated backtest-lite.
// Used identically by the browser app (window.RR) and the Node stats run (module.exports).
(function (global) {
  "use strict";

  function trueRanges(c) {
    const tr = [c[0].h - c[0].l];
    for (let i = 1; i < c.length; i++) {
      tr.push(Math.max(c[i].h - c[i].l, Math.abs(c[i].h - c[i - 1].c), Math.abs(c[i].l - c[i - 1].c)));
    }
    return tr;
  }

  // Wilder smoothing
  function wilder(values, period) {
    const out = new Array(values.length).fill(null);
    let sum = 0;
    for (let i = 0; i < period; i++) sum += values[i];
    out[period - 1] = sum;
    for (let i = period; i < values.length; i++) {
      out[i] = out[i - 1] - out[i - 1] / period + values[i];
    }
    return out;
  }

  function computeIndicators(candles, period) {
    period = period || 14;
    const n = candles.length;
    const tr = trueRanges(candles);
    const plusDM = [0], minusDM = [0];
    for (let i = 1; i < n; i++) {
      const up = candles[i].h - candles[i - 1].h;
      const down = candles[i - 1].l - candles[i].l;
      plusDM.push(up > down && up > 0 ? up : 0);
      minusDM.push(down > up && down > 0 ? down : 0);
    }
    const trS = wilder(tr, period);
    const pS = wilder(plusDM, period);
    const mS = wilder(minusDM, period);
    const atr = [], plusDI = [], minusDI = [], dx = [];
    for (let i = 0; i < n; i++) {
      if (trS[i] == null) { atr.push(null); plusDI.push(null); minusDI.push(null); dx.push(null); continue; }
      atr.push(trS[i] / period);
      const p = (pS[i] / trS[i]) * 100;
      const m = (mS[i] / trS[i]) * 100;
      plusDI.push(p); minusDI.push(m);
      dx.push(p + m === 0 ? 0 : (Math.abs(p - m) / (p + m)) * 100);
    }
    // ADX = Wilder average of DX (seeded with mean of first `period` DX values)
    const adx = new Array(n).fill(null);
    const firstDx = dx.findIndex((v) => v != null);
    if (firstDx >= 0 && firstDx + period - 1 < n) {
      let seed = 0;
      for (let i = firstDx; i < firstDx + period; i++) seed += dx[i];
      adx[firstDx + period - 1] = seed / period;
      for (let i = firstDx + period; i < n; i++) {
        adx[i] = (adx[i - 1] * (period - 1) + dx[i]) / period;
      }
    }
    return { atr, plusDI, minusDI, adx };
  }

  function median(arr) {
    const s = arr.filter((v) => v != null).slice().sort((a, b) => a - b);
    if (!s.length) return null;
    const mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  }

  // Regime rules (printed verbatim in the UI when they fire):
  //  PANIC: ATR% >= 2x trailing-60d median ATR% AND close down on the day
  //  TRENDING UP: ADX >= 25 and +DI > -DI
  //  TRENDING DOWN: ADX >= 25 and -DI > +DI
  //  RANGING: ADX < 25
  function classifyRegimes(candles, ind) {
    const n = candles.length;
    const atrPct = candles.map((c, i) => (ind.atr[i] == null ? null : (ind.atr[i] / c.c) * 100));
    const regimes = [];
    for (let i = 0; i < n; i++) {
      if (ind.adx[i] == null) { regimes.push({ label: "WARMUP", rule: "ADX needs 28+ candles to seed" }); continue; }
      const window = atrPct.slice(Math.max(0, i - 59), i + 1);
      const med = median(window);
      const downDay = i > 0 && candles[i].c < candles[i - 1].c;
      if (med != null && atrPct[i] >= 2 * med && downDay) {
        regimes.push({ label: "PANIC", rule: "ATR% " + atrPct[i].toFixed(2) + " >= 2x 60d median " + med.toFixed(2) + " and close down on the day" });
      } else if (ind.adx[i] >= 25 && ind.plusDI[i] > ind.minusDI[i]) {
        regimes.push({ label: "TRENDING UP", rule: "ADX " + ind.adx[i].toFixed(1) + " >= 25 and +DI " + ind.plusDI[i].toFixed(1) + " > -DI " + ind.minusDI[i].toFixed(1) });
      } else if (ind.adx[i] >= 25) {
        regimes.push({ label: "TRENDING DOWN", rule: "ADX " + ind.adx[i].toFixed(1) + " >= 25 and -DI " + ind.minusDI[i].toFixed(1) + " > +DI " + ind.plusDI[i].toFixed(1) });
      } else {
        regimes.push({ label: "RANGING", rule: "ADX " + ind.adx[i].toFixed(1) + " < 25 — no dominant trend" });
      }
    }
    return { regimes, atrPct };
  }

  // Backtest-lite: long only while regime (known at prior close) is TRENDING UP.
  // Ungated = buy & hold over the same window. No fees/slippage — labelled illustrative.
  function backtest(candles, regimes) {
    let gatedEq = 1, holdEq = 1, gPeak = 1, hPeak = 1, gDD = 0, hDD = 0, daysIn = 0, trades = 0, inPos = false;
    const gatedCurve = [1], holdCurve = [1];
    for (let i = 1; i < candles.length; i++) {
      const ret = candles[i].c / candles[i - 1].c - 1;
      holdEq *= 1 + ret;
      const wantIn = regimes[i - 1].label === "TRENDING UP";
      if (wantIn && !inPos) { trades++; inPos = true; }
      if (!wantIn) inPos = false;
      if (inPos) { gatedEq *= 1 + ret; daysIn++; }
      gPeak = Math.max(gPeak, gatedEq); hPeak = Math.max(hPeak, holdEq);
      gDD = Math.min(gDD, gatedEq / gPeak - 1); hDD = Math.min(hDD, holdEq / hPeak - 1);
      gatedCurve.push(gatedEq); holdCurve.push(holdEq);
    }
    return {
      gatedReturn: gatedEq - 1, holdReturn: holdEq - 1,
      gatedDD: gDD, holdDD: hDD,
      daysIn, totalDays: candles.length - 1, trades,
      gatedCurve, holdCurve
    };
  }

  function analyze(candles) {
    const ind = computeIndicators(candles, 14);
    const { regimes, atrPct } = classifyRegimes(candles, ind);
    const bt = backtest(candles, regimes);
    const last = candles.length - 1;
    return {
      ind, regimes, atrPct, bt,
      current: {
        regime: regimes[last],
        adx: ind.adx[last], plusDI: ind.plusDI[last], minusDI: ind.minusDI[last],
        atr: ind.atr[last], atrPct: atrPct[last],
        price: candles[last].c,
        dayChange: (candles[last].c / candles[last - 1].c - 1) * 100
      }
    };
  }

  const api = { computeIndicators, classifyRegimes, backtest, analyze };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.RR = api;
})(typeof window !== "undefined" ? window : globalThis);
