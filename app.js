// Regime Radar app — Demo Mode (bundled data) + Live Mode (CoinMarketCap Pro API).
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const COLORS = { "TRENDING UP": "#3fb68b", "TRENDING DOWN": "#f47067", RANGING: "#d8a13c", PANIC: "#ff4d6d", WARMUP: "#39424f" };
  const BADGE_CLASS = { "TRENDING UP": "up", "TRENDING DOWN": "down", RANGING: "range", PANIC: "panic", WARMUP: "range" };
  const CMC = "https://pro-api.coinmarketcap.com";
  let mode = "demo";
  let currentSym = "BTC";
  let liveCache = {};

  const fmtPrice = (p) => p >= 100 ? "$" + p.toLocaleString("en-US", { maximumFractionDigits: 2 }) : "$" + p.toFixed(p >= 1 ? 3 : 5);
  const fmtPct = (x) => (x >= 0 ? "+" : "") + x.toFixed(1) + "%";

  // ---------- rendering ----------
  function render(sym, name, candles, sourceLabel, quote) {
    const a = RR.analyze(candles);
    const cur = a.current;
    $("coinName").textContent = name + " (" + sym + ")";
    $("price").textContent = fmtPrice(quote && quote.price != null ? quote.price : cur.price);
    const chg = quote && quote.change24h != null ? quote.change24h : cur.dayChange;
    $("chg").textContent = fmtPct(chg) + " (24h)";
    $("chg").className = "chg " + (chg >= 0 ? "pos" : "neg");
    const badge = $("badge");
    badge.textContent = cur.regime.label;
    badge.className = "badge " + BADGE_CLASS[cur.regime.label];
    $("ruleLine").innerHTML = "<b>Rule fired:</b> " + cur.regime.rule;
    $("srcLine").textContent = sourceLabel;
    $("adxV").textContent = cur.adx.toFixed(1);
    $("adxS").textContent = cur.adx >= 40 ? "Strong trend" : cur.adx >= 25 ? "Trend established" : cur.adx >= 20 ? "Weak / forming" : "No trend";
    $("adxBar").style.width = Math.min(100, cur.adx) + "%";
    $("atrV").textContent = cur.atrPct.toFixed(2) + "%";
    $("atrS").textContent = "ATR " + fmtPrice(cur.atr) + " per day";
    $("atrBar").style.width = Math.min(100, cur.atrPct * 8) + "%";
    $("pdiV").textContent = cur.plusDI.toFixed(1);
    $("mdiV").textContent = cur.minusDI.toFixed(1);
    $("btGatedRet").textContent = fmtPct(a.bt.gatedReturn * 100);
    $("btHoldRet").textContent = fmtPct(a.bt.holdReturn * 100);
    $("btGatedDD").textContent = (a.bt.gatedDD * 100).toFixed(1) + "%";
    $("btHoldDD").textContent = (a.bt.holdDD * 100).toFixed(1) + "%";
    $("btDays").textContent = a.bt.daysIn + " / " + a.bt.totalDays;
    $("btDaysAll").textContent = a.bt.totalDays + " / " + a.bt.totalDays;
    $("btTrades").textContent = a.bt.trades;
    drawChart(candles, a.regimes);
    drawEquity(a.bt);
    document.querySelectorAll("#coinBar button[data-sym]").forEach((b) => b.classList.toggle("on", b.dataset.sym === sym));
  }

  function setupCanvas(cv, h) {
    const dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth || cv.parentElement.clientWidth - 36;
    cv.width = w * dpr; cv.height = h * dpr;
    cv.style.height = h + "px";
    const ctx = cv.getContext("2d");
    ctx.scale(dpr, dpr);
    return { ctx, w, h };
  }

  function drawChart(candles, regimes) {
    const { ctx, w, h } = setupCanvas($("chart"), 300);
    const stripH = 16, padR = 56, padT = 8, padB = 6;
    const plotH = h - stripH - padT - padB - 8;
    const plotW = w - padR - 6;
    let hi = -Infinity, lo = Infinity;
    candles.forEach((c) => { hi = Math.max(hi, c.h); lo = Math.min(lo, c.l); });
    const pad = (hi - lo) * 0.05; hi += pad; lo -= pad;
    const X = (i) => 6 + (i / (candles.length - 1)) * plotW;
    const Y = (p) => padT + (1 - (p - lo) / (hi - lo)) * plotH;
    ctx.strokeStyle = "#232b3a"; ctx.fillStyle = "#8b98a9"; ctx.font = "10px monospace";
    for (let g = 0; g <= 4; g++) {
      const p = lo + ((hi - lo) * g) / 4, y = Y(p);
      ctx.beginPath(); ctx.moveTo(6, y); ctx.lineTo(6 + plotW, y); ctx.stroke();
      ctx.fillText(p >= 100 ? p.toFixed(0) : p.toFixed(2), 10 + plotW, y + 3);
    }
    const cw = Math.max(1.5, (plotW / candles.length) * 0.65);
    candles.forEach((c, i) => {
      const up = c.c >= c.o;
      ctx.strokeStyle = up ? "#3fb68b" : "#f47067";
      ctx.fillStyle = up ? "#3fb68b" : "#f47067";
      ctx.beginPath(); ctx.moveTo(X(i), Y(c.h)); ctx.lineTo(X(i), Y(c.l)); ctx.stroke();
      const y1 = Y(Math.max(c.o, c.c)), y2 = Y(Math.min(c.o, c.c));
      ctx.fillRect(X(i) - cw / 2, y1, cw, Math.max(1, y2 - y1));
    });
    // regime strip
    const sy = padT + plotH + 8;
    regimes.forEach((r, i) => {
      ctx.fillStyle = COLORS[r.label] || "#39424f";
      const x1 = X(i), x2 = i + 1 < candles.length ? X(i + 1) : x1 + plotW / candles.length;
      ctx.fillRect(x1, sy, Math.max(1, x2 - x1), stripH);
    });
    ctx.fillStyle = "#8b98a9";
    ctx.fillText(candles[0].t, 6, h - 1);
    const last = candles[candles.length - 1].t;
    ctx.fillText(last, 6 + plotW - ctx.measureText(last).width, h - 1);
  }

  function drawEquity(bt) {
    const { ctx, w, h } = setupCanvas($("equity"), 150);
    const all = bt.gatedCurve.concat(bt.holdCurve);
    let hi = Math.max(...all), lo = Math.min(...all);
    const pad = (hi - lo) * 0.08 || 0.1; hi += pad; lo -= pad;
    const X = (i) => 4 + (i / (bt.gatedCurve.length - 1)) * (w - 8);
    const Y = (v) => 6 + (1 - (v - lo) / (hi - lo)) * (h - 24);
    ctx.strokeStyle = "#232b3a";
    ctx.beginPath(); ctx.moveTo(4, Y(1)); ctx.lineTo(w - 4, Y(1)); ctx.stroke();
    const line = (curve, color) => {
      ctx.strokeStyle = color; ctx.lineWidth = 1.8; ctx.beginPath();
      curve.forEach((v, i) => (i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v))));
      ctx.stroke(); ctx.lineWidth = 1;
    };
    line(bt.holdCurve, "#8b98a9");
    line(bt.gatedCurve, "#58a6ff");
    ctx.font = "10px monospace";
    ctx.fillStyle = "#58a6ff"; ctx.fillText("— regime-gated", 8, h - 4);
    ctx.fillStyle = "#8b98a9"; ctx.fillText("— buy & hold", 110, h - 4);
  }

  // ---------- demo ----------
  function loadDemo(sym) {
    const d = window.RR_DEMO[sym];
    if (!d) return;
    currentSym = sym;
    render(sym, d.name, d.candles, "DEMO · synthetic seeded data shaped like CMC OHLCV · 180 daily candles ending 2026-12-09", null);
  }

  // ---------- live ----------
  function cmcFetch(path) {
    const key = $("apiKey").value.trim();
    const proxy = $("proxy").value.trim();
    const url = proxy ? proxy + encodeURIComponent(CMC + path) : CMC + path;
    return fetch(url, { headers: { "X-CMC_PRO_API_KEY": key, Accept: "application/json" } })
      .then((r) => r.json().then((j) => {
        if (j.status && j.status.error_code) throw new Error("CMC " + j.status.error_code + ": " + j.status.error_message);
        return j;
      }));
  }
  function setStatus(msg, cls) { const s = $("liveStatus"); s.textContent = msg; s.className = "status " + (cls || ""); }

  async function resolveId(query) {
    const j = await cmcFetch("/v1/cryptocurrency/map?symbol=" + encodeURIComponent(query.toUpperCase()));
    const hit = (j.data || []).find((d) => d.is_active === 1) || (j.data || [])[0];
    if (!hit) throw new Error("No active CMC listing for '" + query + "'");
    return hit;
  }

  async function loadLive(query) {
    const key = $("apiKey").value.trim();
    if (!key) { setStatus("Paste your CMC API key first (free Startup tier from the hackathon works).", "err"); return; }
    localStorage.setItem("rr_cmc_key", key);
    localStorage.setItem("rr_proxy", $("proxy").value.trim());
    setStatus("Resolving " + query + " on CMC…");
    try {
      const meta = await resolveId(query);
      const id = meta.id, sym = meta.symbol, name = meta.name;
      if (liveCache[id]) { render(sym, name, liveCache[id].candles, liveCache[id].src, liveCache[id].quote); setStatus("Loaded " + sym + " from session cache (saves API credits).", "ok"); return; }
      setStatus("Fetching quotes + OHLCV for " + sym + "…");
      const q = await cmcFetch("/v3/cryptocurrency/quotes/latest?id=" + id + "&convert=USD");
      const qd = q.data[id] || q.data[String(id)];
      const quote = { price: qd.quote.USD.price, change24h: qd.quote.USD.percent_change_24h };
      let candles = null, src = "";
      try {
        const o = await cmcFetch("/v2/cryptocurrency/ohlcv/historical?id=" + id + "&count=180&interval=daily&convert=USD");
        const rows = (o.data[id] || o.data[String(id)] || {}).quotes || [];
        candles = rows.map((r) => ({ t: r.time_open.slice(0, 10), o: r.quote.USD.open, h: r.quote.USD.high, l: r.quote.USD.low, c: r.quote.USD.close, v: r.quote.USD.volume }));
        src = "LIVE · CMC /v2/cryptocurrency/ohlcv/historical · " + candles.length + " daily candles";
        // append today's in-progress candle
        const lat = await cmcFetch("/v2/cryptocurrency/ohlcv/latest?id=" + id + "&convert=USD");
        const ld = lat.data[id] || lat.data[String(id)];
        if (ld && ld.quote && ld.quote.USD) {
          const u = ld.quote.USD;
          const today = (ld.last_updated || "").slice(0, 10);
          if (today && (!candles.length || candles[candles.length - 1].t !== today)) {
            candles.push({ t: today, o: u.open, h: u.high, l: u.low, c: u.close, v: u.volume });
            src += " + today's candle from /v2/cryptocurrency/ohlcv/latest";
          }
        }
      } catch (e) {
        // Startup tier caps historical OHLCV window; fall back to historical quotes (Basic+).
        const hq = await cmcFetch("/v3/cryptocurrency/quotes/historical?id=" + id + "&count=180&interval=daily&convert=USD");
        const rows = (hq.data[id] || hq.data[String(id)] || {}).quotes || [];
        candles = rows.map((r, i) => {
          const p = r.quote.USD.price;
          const prev = i ? rows[i - 1].quote.USD.price : p;
          return { t: r.timestamp.slice(0, 10), o: prev, h: Math.max(prev, p), l: Math.min(prev, p), c: p, v: r.quote.USD.volume_24h || 0 };
        });
        src = "LIVE · CMC /v3/cryptocurrency/quotes/historical (OHLCV window capped on this tier; candles derived from daily quotes — ATR/ADX are approximations here)";
      }
      if (!candles || candles.length < 40) throw new Error("Not enough history returned (" + (candles ? candles.length : 0) + " candles) to seed ADX.");
      liveCache[id] = { candles, src, quote };
      currentSym = sym;
      render(sym, name, candles, src, quote);
      setStatus("Live data loaded for " + sym + " (" + candles.length + " candles).", "ok");
    } catch (e) {
      setStatus("Live fetch failed: " + e.message + " — if this is a CORS/network error, set a CORS proxy you control above (CMC sends no browser CORS headers). Demo Mode still works.", "err");
    }
  }

  // ---------- wiring ----------
  const bar = $("coinBar");
  Object.keys(window.RR_DEMO).forEach((sym) => {
    const b = document.createElement("button");
    b.textContent = sym; b.dataset.sym = sym;
    b.onclick = () => (mode === "demo" ? loadDemo(sym) : loadLive(sym));
    bar.insertBefore(b, bar.querySelector(".search"));
  });
  $("searchBtn").onclick = () => {
    const q = $("searchInput").value.trim();
    if (!q) return;
    if (mode === "demo") {
      const sym = Object.keys(window.RR_DEMO).find((s) => s === q.toUpperCase() || window.RR_DEMO[s].name.toLowerCase() === q.toLowerCase());
      if (sym) loadDemo(sym);
      else { setStatus("Demo Mode bundles BTC, ETH, SOL, BNB, XRP. Switch to Live Mode to search any CMC listing.", "err"); }
    } else loadLive(q);
  };
  $("searchInput").addEventListener("keydown", (e) => { if (e.key === "Enter") $("searchBtn").click(); });
  $("modeDemo").onclick = () => setMode("demo");
  $("modeLive").onclick = () => setMode("live");
  function setMode(m) {
    mode = m;
    $("modeDemo").classList.toggle("on", m === "demo");
    $("modeLive").classList.toggle("on", m === "live");
    $("footSrc").textContent = m === "demo"
      ? "Demo Mode: synthetic seeded data shaped like the CMC OHLCV response (180 daily candles, ending 2026-12-09). Switch to Live Mode for real CoinMarketCap data."
      : "Live Mode: real CoinMarketCap Pro API data. Your key stays in this browser.";
    if (m === "demo") loadDemo(currentSym in window.RR_DEMO ? currentSym : "BTC");
    else loadLive(currentSym);
  }
  const savedKey = localStorage.getItem("rr_cmc_key");
  const savedProxy = localStorage.getItem("rr_proxy");
  if (savedKey) $("apiKey").value = savedKey;
  if (savedProxy) $("proxy").value = savedProxy;
  window.addEventListener("resize", () => { if (mode === "demo") loadDemo(currentSym); });
  const deep = new URLSearchParams(location.search).get("coin");
  loadDemo(deep && deep.toUpperCase() in window.RR_DEMO ? deep.toUpperCase() : "BTC");
})();
