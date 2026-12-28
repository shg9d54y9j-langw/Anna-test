// ---------- Marktlage-Cockpit ----------
// Liest data/market.json (berechnet in jeder Runde des Live-Wächters) und zeigt Gesamtampel, eine Zeile je Markt und Live-Kurse.
(() => {
  const RAW = "https://raw.githubusercontent.com/shg9d54y9j-langw/Anna-test/live-data/market.json";
  const get = url => fetch(url, { cache: "no-store" }).then(r => (r.ok ? r.json() : null)).catch(() => null);
  const n1 = x => fmt(x, 1), sign1 = x => (Math.round(x * 10) > 0 ? "+" : "") + fmt(x, 1);
  const LIGHT_TEXT = { green: "Rückenwind", yellow: "Gemischt", red: "Gegenwind", unknown: "Keine Daten" };
  const SRC = (url, text) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${text}</a>`;
  let market = null;

  function priceFmt(x) {
    if (!Number.isFinite(x)) return "–";
    return x >= 1000 ? fmt(x, 0) : x >= 10 ? fmt(x, 2) : fmt(x, 4);
  }
  function dist(p) {
    if (!Number.isFinite(p)) return "";
    const w = Math.min(50, Math.abs(p) * 2.5);   // 20 % Abstand füllen die halbe Leiste
    return `<div class="dist" role="img" aria-label="${sign1(p)} % zum 200-Tage-Durchschnitt"><i></i><b class="${p >= 0 ? "up" : "down"}" style="width:${w}%"></b></div>`;
  }
  // Eine Zeile je Markt: Name und Lage links, Kurs und heutige Bewegung rechts; antippen zeigt Abstand zum Trend, 12 Monate, Schwankung
  const row = (key, name, light, txt, mid, val, small, body) => `<details class="pf-card mk-row" data-keep="mk-${key}">
      <summary class="pf-row"><span class="pf-who"><b>${name}</b></span><span class="pf-state"><span class="light ${light}">${txt}</span></span><span class="mk-mid">${mid}</span><span class="pf-worth"><b class="num">${val}</b><small class="num">${small}</small></span></summary>
      <div class="pf-body">${body}</div></details>`;
  const num = (l, v) => `<div><span>${l}</span> <span class="num">${v}</span></div>`;
  const pct = x => (Number.isFinite(x) ? `<span class="${x < 0 ? "down" : "up"}">${sign1(x)} %</span>` : "–");
  function assetRow(a) {
    const has = Number.isFinite(a.last);
    const trendTxt = a.light === "green" ? "Aufwärtstrend" : a.light === "red" ? "Abwärtstrend" : a.light === "yellow" ? "Uneinheitlich" : "Keine Daten";
    return row(esc(a.key || a.name), esc(a.name), a.light, trendTxt, dist(a.distSma200), has ? priceFmt(a.last) : "–", pct(a.chg1d),
      `<div class="pf-nums">${num("Abstand zum 200-Tage-Schnitt", pct(a.distSma200))}${num("12 Monate", pct(a.ret12m))}${num("Schwankung (20 Tage, pro Jahr)", Number.isFinite(a.vol20) ? `${n1(a.vol20)} %` : "–")}</div>`);
  }
  function macroRow(key, m) {
    if (!m) return "";
    if (key === "curve") return row(key, "Zinskurve", m.light, m.light === "red" ? "Invertiert" : m.light === "yellow" ? "Flach" : "Normal", "", `${sign1(m.value)}`, "Prozentpunkte",
      `<p class="small">10-jährige minus 3-Monats-Zinsen in den USA. Unter null ging den meisten US-Rezessionen seit den 1960ern voraus, oft 6–18 Monate vorher – auf die lange Phase 2022–2024 folgte zunächst keine. Ein Rahmen, kein Tagessignal.${m.days12m ? ` In den letzten 12 Monaten ${m.invertedDays12m} von ${m.days12m} Tagen unter null.` : ""}</p>
       <p class="muted small">Stand ${dateShort(m.asOf)} · ${SRC("https://doi.org/10.1162/003465398557320", "Estrella &amp; Mishkin 1998")}</p>`);
    if (key === "nfci") return row(key, "Finanzbedingungen", m.light, m.light === "red" ? "Straff" : m.light === "yellow" ? "Neutral" : "Locker", "", fmt(m.value, 2), "0 = normal",
      `<p class="small">Wie leicht Firmen an Geld kommen, gemessen von der Chicago Fed: 0 ist der langjährige Durchschnitt, über 0 sind Kredit und Liquidität knapper als üblich.</p>
       <p class="muted small">Stand ${dateShort(m.asOf)} · ${SRC("https://www.chicagofed.org/research/data/nfci/about", "Chicago Fed")}</p>`);
    if (key === "dollar") return row(key, "US-Dollar", "", m.trend ? m.trend[0].toUpperCase() + m.trend.slice(1) : "–", dist(m.distSma200), fmt(m.value, 1), Number.isFinite(m.ret1m) ? `${pct(m.ret1m)} im Monat` : "",
      `<p class="small">Wert gegenüber den Währungen der wichtigsten Handelspartner${Number.isFinite(m.distSma200) ? `, ${sign1(m.distSma200)} % zum 200-Tage-Schnitt` : ""}. Steigt der Dollar, sind US-Aktien in Euro mehr wert – die Gewinne amerikanischer Exporteure leiden.</p>
       <p class="muted small">Stand ${dateShort(m.asOf)} · Fed (FRED)</p>`);
    return "";
  }
  const dateShort = iso => (iso ? new Date(iso).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "2-digit" }) : "–");

  // compact: Startseite – eine Zeile mit Ampel, beim Antippen die Gründe
  function heroHtml(d, compact) {
    const o = d.overall || { light: "unknown" };
    const spx = (d.assets || []).find(a => a.key === "spx") || {};
    const size = Number.isFinite(o.sizeFactor) ? Math.round(o.sizeFactor * 100) : null;
    const reason = [];
    if (Number.isFinite(spx.distSma200)) reason.push(`S&amp;P 500 ${spx.distSma200 > 0 ? "über" : "unter"} dem 200-Tage-Schnitt`);
    if (Number.isFinite(spx.vol20)) reason.push(`Schwankung ${spx.vol20 < d.rules.volCalm ? "ruhig" : spx.vol20 > d.rules.volHigh ? "hoch" : "erhöht"} (${n1(spx.vol20)} % p. a.)`);
    if (d.macro && d.macro.nfci) reason.push(`Finanzbedingungen ${d.macro.nfci.value > 0 ? "straffer" : "lockerer"} als im Schnitt`);
    const age = (Date.now() - new Date(d.updated)) / 6e4;
    const title = o.light === "green" ? "Rückenwind für Käufer" : o.light === "red" ? "Gegenwind – vorsichtig sein" : o.light === "yellow" ? "Gemischte Lage" : "Noch keine Marktdaten";
    if (compact) return `<article class="card" data-fold="ovMarket"><div class="card-head"><h2 class="card-title">Marktlage</h2><span class="light ${o.light}">${title}</span></div>
      <p class="small">${reason.join(" · ") || "Die Werte erscheinen nach der nächsten Runde des Live-Wächters."}${size !== null && size < 100 ? ` · neue Positionen mit ${size} % der üblichen Größe` : ""}.</p>
      <p><a class="btn ghost" href="#markt">Marktlage im Detail</a></p></article>`;
    return `<section class="hero ${o.light}">
      <div class="hero-top">
        <span class="light big ${o.light}">${LIGHT_TEXT[o.light]}</span>
        <span class="muted small">Marktlage · Stand ${new Date(d.updated).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })} Uhr${age > 90 ? " (außerhalb der Börsenzeit normal)" : ""}</span>
      </div>
      <div class="hero-title" style="margin-top:14px">${title}</div>
      <p class="hero-sub">${reason.join(" · ") || "Die Werte erscheinen nach der nächsten Runde des Live-Wächters."}</p>
      <div class="hero-grid">
        ${kpi("Empfohlene Positionsgröße", size !== null ? `${size} %` : "–")}
        ${kpi("S&P 500 Trend", Number.isFinite(spx.distSma200) ? `${sign1(spx.distSma200)} %` : "–", spx.distSma200 < 0 ? "down" : "up")}
        ${kpi("Schwankung 20 Tage", Number.isFinite(spx.vol20) ? `${n1(spx.vol20)} %` : "–")}
        ${kpi("Punkte", Number.isFinite(o.score) ? `${o.score > 0 ? "+" : ""}${o.score} von ±${o.parts}` : "–")}
      </div>
      <details class="more"><summary>Warum diese Größe?</summary><p class="small">Positionsgröße: Anteil Ihrer normalen Größe, damit das Risiko gleich bleibt – bei doppelter Schwankung nur halb so groß (${SRC("https://doi.org/10.1111/jofi.12513", "Moreira &amp; Muir, Journal of Finance 2017")}). Trend: Kurs über dem 200-Tage-Durchschnitt und positive 12-Monats-Rendite (${SRC("https://doi.org/10.1016/j.jfineco.2011.11.003", "Moskowitz, Ooi &amp; Pedersen 2012")}, ${SRC("https://www.aqr.com/Insights/Research/Journal-Article/A-Century-of-Evidence-on-Trend-Following-Investing", "Hurst, Ooi &amp; Pedersen 2017")}).</p></details>
    </section>`;
  }

  function render() {
    const host = $("cockpit");
    if (host) {
      if (!market) {
        host.innerHTML = `<section class="hero"><div class="hero-title">Marktlage wird geladen …</div><p class="hero-sub">Die Werte berechnet der Live-Wächter an Börsentagen etwa alle 15 Minuten.</p></section>`;
      } else {
        const d = market;
        redraw(host, `${heroHtml(d, false)}
          <article class="card"><div class="card-head"><h2 class="card-title">Märkte</h2><span class="muted small">Trend und heutige Bewegung</span></div>
            <div class="pf-list">${(d.assets || []).map(assetRow).join("")}</div>
            ${d.macro ? `<h3 class="row-h">Rahmen für die nächsten Monate</h3><div class="pf-list">${["curve", "nfci", "dollar"].map(k => macroRow(k, d.macro[k])).join("")}</div>` : ""}
          </article>
          <article class="card" data-fold="ampeln"><div class="card-head"><h2 class="card-title">So entstehen die Ampeln</h2></div>
            <ul class="checklist">
              <li><b>Trend</b> grün: Kurs über dem Durchschnitt der letzten 200 Handelstage <i>und</i> positive 12-Monats-Rendite; rot: beides negativ; sonst gelb. Trendfolge ist über mehr als 100 Jahre und viele Märkte belegt, hat aber Fehlsignale in Seitwärtsphasen.</li>
              <li><b>Schwankung</b>: Standardabweichung der Tagesrenditen der letzten 20 Tage aufs Jahr gerechnet. Unter ${d.rules.volCalm} % ruhig, über ${d.rules.volHigh} % hoch. Hohe Schwankung hält meist eine Weile an – deshalb kleinere Positionen.</li>
              <li><b>Gesamtampel</b>: Punkte für den S&amp;P-500-Trend (±1), die Schwankung (+1/0/−1) und die Finanzbedingungen (±1). Ab 2 Punkten grün, ab 0 gelb, darunter rot.</li>
              <li><b>Zinskurve</b> und <b>Dollar</b> sind Rahmen für Wochen und Monate, keine Signale für den einzelnen Handelstag.</li>
              <li>Quellen: Kurse aus eToro-Marktdaten, Makrodaten von ${SRC("https://fred.stlouisfed.org/", "FRED (Federal Reserve Bank of St. Louis)")}. Veröffentlicht werden nur abgeleitete Kennzahlen.${(d.errors || []).length ? ` Hinweise dieser Runde: ${esc(d.errors.join(" · "))}` : ""}</li>
            </ul>
          </article>`);
      }
    }
    const ov = $("ovMarket");
    if (ov) ov.innerHTML = market ? heroHtml(market, true) : "";
  }

  async function load() {
    const t = Date.now();
    const [local, raw] = await Promise.all([get(`data/market.json?t=${t}`), get(`${RAW}?t=${t}`)]);
    const next = [local, raw].filter(d => d && d.updated && d.overall).sort((a, b) => new Date(b.updated) - new Date(a.updated))[0] || null;
    if (loadedOnce && (!next || (market && next.updated === market.updated))) return;   // nichts Neues → nichts neu zeichnen
    loadedOnce = true;
    if (next) market = next;
    window.DTD.market = market;
    window.dispatchEvent(new Event("dtd:market"));
    render();
  }
  let loadedOnce = false;
  window.DTD.loadMarketLive = () => tvWidget("marketOverview", "market-overview", {
    ...COMMON, dateRange: "1D", showChart: true, width: "100%", height: "100%", showSymbolLogo: true, showFloatingTooltip: true,
    plotLineColorGrowing: PAL.up, plotLineColorFalling: PAL.down, gridLineColor: TV.grid, scaleFontColor: TV.muted,
    belowLineFillColorGrowing: "rgba(23,115,74,0.12)", belowLineFillColorFalling: "rgba(179,38,58,0.10)",
    belowLineFillColorGrowingBottom: "rgba(23,115,74,0)", belowLineFillColorFallingBottom: "rgba(179,38,58,0)",
    symbolActiveColor: TV.hover,
    tabs: [
      { title: "Indizes", symbols: [{ s: "FOREXCOM:SPXUSD", d: "S&P 500" }, { s: "FOREXCOM:NSXUSD", d: "Nasdaq 100" }, { s: "XETR:DAX", d: "DAX" }, { s: "TVC:VIX", d: "VIX (Angst-Index)" }] },
      { title: "Rohstoffe", symbols: [{ s: "TVC:GOLD", d: "Gold" }, { s: "TVC:USOIL", d: "Öl (WTI)" }, { s: "TVC:SILVER", d: "Silber" }] },
      { title: "Krypto & Devisen", symbols: [{ s: "BITSTAMP:BTCUSD", d: "Bitcoin" }, { s: "BITSTAMP:ETHUSD", d: "Ethereum" }, { s: "FX:EURUSD", d: "EUR/USD" }] },
    ],
  });

  render();
  load();
  setInterval(() => { if (!document.hidden) load(); }, 60 * 1000);   // jede Minute auf Neues prüfen
  document.addEventListener("visibilitychange", () => { if (!document.hidden) load(); });
})();
