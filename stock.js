// ---------- Seite einer Aktie (#aktie/AAPL) und Suchfeld der Seite „Suchen“ ----------
// Kurs mit Diagramm, Gesamtnote und Plan (wann und mit wie viel, dieselbe Rechnung wie Watchlist und Mia).
// Alles Weitere sind Zeilen mit kurzer Angabe, die beim Antippen aufgehen: Finanzkraft, Kennzahlen, Quartalszahlen, Konkurrenz …
// Kennzahlen aus stocks.json (an Börsentagen meist zweimal aus eToro-Tageskerzen, über den gemeinsamen Lader data.js), Live-Grafiken von
// TradingView für jedes Symbol.
// Suche mit Vorschlägen (Name oder Kürzel), Diagramm mit ein- und ausblendbaren Linien und Kennzahlen.
(() => {
  const A = (url, text) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${text}</a>`;
  const DOI = (doi, text) => A(`https://doi.org/${doi}`, text);
  const sign = (x, d = 1) => (Number.isFinite(x) ? (x > 0 ? "+" : "") + fmt(x, d) : "–");
  const pctCell = pcHtml;
  const price = x => (!Number.isFinite(x) ? "–" : x >= 1000 ? fmt(x, 0) : x >= 10 ? fmt(x, 2) : fmt(x, 4));
  const COST = 0.3;   // geschätzte Kosten hin und zurück in % (Spread)
  const S0 = window.DTD.shared;
  let data = null, current = null;
  const RECENT = "dtd-stock-recent";
  const recent = () => { const r = store.get(RECENT, []); return Array.isArray(r) ? r.filter(v => typeof v === "string").slice(0, 8) : []; };

  // ---------- Diagramm: Linien und Kennzahlen zum Ein- und Ausblenden ----------
  const avgOf = (x, d) => (Number.isFinite(x.last) && Number.isFinite(d) ? x.last / (1 + d / 100) : null);
  const MA = n => ({ id: "MASimple@tv-basicstudies", inputs: { length: n } });
  const IND = [
    { k: "ma20", group: "Linien", label: "Ø 20 Tage", study: MA(20), val: x => avgOf(x, x.d20), why: "kurzfristiger Trend – Rücksetzer bis hierher sind im Aufwärtstrend normal." },
    { k: "ma50", group: "Linien", label: "Ø 50 Tage", study: MA(50), val: x => avgOf(x, x.d50), why: "mittelfristiger Trend – in seiner Nähe wird gekauft." },
    { k: "ma200", group: "Linien", label: "Ø 200 Tage", study: MA(200), val: x => avgOf(x, x.d200), why: "langfristiger Trend und Verkaufslinie: Schließt der Kurs darunter, ist nach den Regeln der App Verkaufen dran." },
    { k: "bb", group: "Linien", label: "Bollinger-Bänder", study: "BB@tv-basicstudies", why: "Ø 20 Tage ± 2 Standardabweichungen: Am oberen Band läuft der Kurs gerade ungewöhnlich stark, am unteren ungewöhnlich schwach." },
    { k: "vol", group: "Kennzahlen", label: "Volumen", why: "wie viel gehandelt wird – Ausbrüche mit hohem Volumen sind verlässlicher." },
    { k: "rsi", group: "Kennzahlen", label: "RSI", study: "RSI@tv-basicstudies", why: "Stärke der letzten 14 Tage: über 70 überhitzt, unter 30 überverkauft – in starken Trends bleibt er oft lange oben." },
    { k: "macd", group: "Kennzahlen", label: "MACD", study: "MACD@tv-basicstudies", why: "Schwung: Kreuzt die MACD-Linie ihre Signallinie nach oben, nimmt der Aufwärtsschwung zu." },
    { k: "atr", group: "Kennzahlen", label: "ATR", study: "ATR@tv-basicstudies", val: x => x.atr, why: "durchschnittliche Tagesspanne der letzten 14 Tage – Grundlage für den Abstand des Stop-Loss." },
    { k: "lvl", group: "Marken", label: "Kauf, Stop, Verkaufslinie", why: "die Marken dieser Seite auf einer Skala mit Kurs, Ø-Linien und 52-Wochen-Spanne." },
  ];
  const chartSet = (() => {
    const c = store.get("dtd-stock-chart2", null) || {};
    const on = Array.isArray(c.on) ? c.on.filter(k => IND.some(i => i.k === k)) : ["ma50", "ma200", "vol"];
    return { style: c.style === "2" ? "2" : "1", on };
  })();
  const saveChart = () => store.set("dtd-stock-chart2", chartSet);
  // TradingView-Symbol für Werte ohne tägliche Kennzahlen (wie scripts/stock-universe.mjs)
  const SUFFIX = { DE: "XETR", L: "LSE", PA: "EURONEXT", AS: "EURONEXT", NV: "EURONEXT", BR: "EURONEXT", LSB: "EURONEXT", MI: "MIL", MC: "BME", ZU: "SIX", SW: "SIX", HK: "HKEX", OL: "OSL", ST: "OMXSTO", CO: "OMXCOP", HE: "OMXHEX", VI: "VIE", LS: "EURONEXT" };
  const tvGuess = q => { const t = q.trim().toUpperCase(); if (t.includes(":")) return t; const m = /^([A-Z0-9-]+)\.([A-Z]+)$/.exec(t); return m && SUFFIX[m[2]] ? `${SUFFIX[m[2]]}:${m[1].replace(/-/g, "_")}` : t; };

  // Daten über den gemeinsamen Lader (data.js): eine Aktien-Datei für alle Bereiche. Der gewählte Wert wird je Datenstand
  // einmal gezeichnet (vorher lud das Diagramm doppelt) – auch wenn die Daten erst nach dem Öffnen ankommen.
  let shown = null;
  function adopt(d) {
    if (!d || d === shown) return;
    data = d;
    shown = d;
    renderQuick();
    if (current && !$("aktie").hidden) show(current.query);
  }
  async function load() {
    const d = await window.DTD.shared.load("stocks");
    if (d) adopt(d);
    else if (current && !$("aktie").hidden) show(current.query);   // ohne Daten wenigstens das Diagramm
  }
  window.addEventListener("dtd:shared", e => { if (e.detail === "stocks" && (!$("aktie").hidden || !$("suchen").hidden)) adopt(window.DTD.shared.get("stocks")); });
  const find = q => {
    if (!data) return null;
    const s = q.trim().toUpperCase();
    return data.items.find(x => x.sym === s) || data.items.find(x => x.tv.toUpperCase() === s) || data.items.find(x => x.name.toUpperCase() === s)
      || data.items.find(x => x.sym.split(".")[0] === s.split(":").pop())
      // ein Name wie „Porr“ oder „Münchener Rück“: der beste Treffer, wenn ein Name oder Zusatzname so beginnt (nicht bei TradingView-Kürzeln)
      || (() => { if (s.includes(":")) return null; const hit = window.DTD.matchStocks(data.items, q, 1)[0]; return hit && window.DTD.matchRank(hit, q) <= 3 ? hit : null; })();
  };
  // Herkunft europäischer Werte: Land der Firma, Börse des Kurses (österreichische Werte bei eToro über Xetra) und weitere Namen
  const EXCH = { DE: "Xetra", VI: "Wiener Börse", PA: "Euronext Paris", NV: "Euronext Amsterdam", AS: "Euronext Amsterdam", BR: "Euronext Brüssel", LS: "Euronext Lissabon", MI: "Borsa Italiana", MC: "Börse Madrid", ZU: "SIX Zürich", SW: "SIX Zürich", ST: "Nasdaq Stockholm", CO: "Nasdaq Kopenhagen", HE: "Nasdaq Helsinki", OL: "Börse Oslo", L: "London Stock Exchange" };
  const LAND = { AT: "Österreich", DE: "Deutschland", CH: "der Schweiz", FR: "Frankreich", NL: "den Niederlanden", IT: "Italien", ES: "Spanien", BE: "Belgien", FI: "Finnland", DK: "Dänemark", SE: "Schweden", NO: "Norwegen", GB: "Großbritannien" };
  // Werte ohne eToro (Suche über window.DTD.stockPool): Börse aus dem TradingView-Kürzel
  const TVEX = { VIE: "Wiener Börse", XETR: "Xetra", EURONEXT: "Euronext", MIL: "Borsa Italiana", BME: "Börse Madrid", SIX: "SIX Zürich", OMXSTO: "Nasdaq Stockholm",
    OMXCOP: "Nasdaq Kopenhagen", OMXHEX: "Nasdaq Helsinki", OSL: "Börse Oslo", LSE: "London Stock Exchange" };
  const pool = () => (data ? window.DTD.stockPool(data) : []);
  const outsideOf = q => {
    const ext = pool().filter(x => x.outside), s = q.trim().toUpperCase();
    if (!ext.length) return null;
    return ext.find(x => x.sym === s) || (() => { if (s.includes(":")) return null; const hit = window.DTD.matchStocks(ext, q, 1)[0]; return hit && window.DTD.matchRank(hit, q) <= 3 ? hit : null; })();
  };
  function extOrigin(e) {
    const parts = [], ex = TVEX[e.sym.split(":")[0]];
    if (e.cc && LAND[e.cc]) parts.push(`Firma aus ${LAND[e.cc]}`);
    if (ex) parts.push(`Kurs von der ${ex}`);
    if (e.aka) parts.push(`auch: ${e.aka}`);
    return parts.length ? `<p class="muted small stock-origin">${esc(parts.join(" · "))}</p>` : "";
  }
  function origin(x) {
    const m = /\.([A-Z]+)$/.exec(x.sym), ex = m && EXCH[m[1]], parts = [];
    if (x.cc && LAND[x.cc]) parts.push(`Firma aus ${LAND[x.cc]}`);
    if (ex) parts.push(`Kurs von ${ex}${x.cc === "AT" && m[1] !== "VI" ? " (Heimatbörse: Wien)" : ""}`);
    if (x.aka) parts.push(`auch: ${x.aka}`);
    return parts.length ? `<p class="muted small stock-origin">${esc(parts.join(" · "))}</p>` : "";
  }
  // Seite „Suchen“: zuletzt angesehene und beliebte Werte unter dem Suchfeld
  function renderQuick() {
    const host = $("stockQuick");
    if (!host || $("suchen").hidden) return;
    const seen = data ? recent().map(v => pool().find(y => y.sym === v)).filter(Boolean).slice(0, 6) : [];
    const top = data ? data.items.filter(x => x.type === "Aktie" && !seen.includes(x)).slice(0, seen.length ? 4 : 6).concat(data.items.filter(x => x.type === "ETF" && !seen.includes(x)).slice(0, 2)) : [];
    const row = (label, list) => (list.length ? `<p class="quick-row"><span class="muted small">${label}</span> ${list.map(x => nameChip(x.sym, x.name)).join(" ")}</p>` : "");
    host.innerHTML = row("Zuletzt", seen) + row("Beliebt", top);
  }

  // ---------- Bewertung nach Faktoren ----------
  function factors(x) {
    const out = [];
    if (Number.isFinite(x.d200) && Number.isFinite(x.mom)) {
      const up = x.d200 > 0 && x.mom > 0, down = x.d200 < 0 && x.mom < 0;
      out.push({ v: up ? 1 : down ? -1 : 0, name: "Trend", value: `${sign(x.d200)} % zum 200-Tage-Schnitt`,
        text: up ? "Kurs über dem 200-Tage-Durchschnitt und positives Momentum – Aufwärtstrend nach der Trendfolge-Regel." : down ? "Kurs unter dem 200-Tage-Durchschnitt und negatives Momentum – Abwärtstrend." : "Uneinheitlich: Trend und Momentum zeigen in verschiedene Richtungen.",
        src: DOI("10.1016/j.jfineco.2011.11.003", "Moskowitz, Ooi &amp; Pedersen 2012") });
    }
    if (Number.isFinite(x.momRank)) {
      const hi = x.momRank >= 70, lo = x.momRank <= 30;
      out.push({ v: hi ? 1 : lo ? -1 : 0, name: "Momentum", value: `${sign(x.mom)} % (12 bis 1 Monat) · Rang ${x.momRank} von 100`,
        text: hi ? "Unter den stärksten Werten der letzten 12 Monate. Gewinner blieben im Schnitt noch 3–12 Monate leicht überdurchschnittlich – mit Crash-Gefahr nach Panikphasen." : lo ? "Unter den schwächsten Werten. Verlierer blieben im Schnitt eher Verlierer." : "Mittelfeld – kein Signal.",
        src: `${DOI("10.1111/j.1540-6261.1993.tb04702.x", "Jegadeesh &amp; Titman 1993")}, ${DOI("10.1016/j.jfineco.2015.12.002", "Daniel &amp; Moskowitz 2016")}` });
    }
    if (Number.isFinite(x.dHi52)) {
      const near = x.dHi52 > -5, far = x.dHi52 < -30;
      out.push({ v: near ? 1 : far ? -1 : 0, name: "52-Wochen-Hoch", value: `${sign(x.dHi52)} % zum Jahreshoch`,
        text: near ? "Nahe am Jahreshoch: Die Nähe zum 52-Wochen-Hoch erklärt einen großen Teil der Momentum-Gewinne." : far ? "Weit unter dem Jahreshoch – oft ein Zeichen anhaltender Schwäche." : "Weder nahe am Hoch noch weit darunter.",
        src: DOI("10.1111/j.1540-6261.2004.00695.x", "George &amp; Hwang 2004") });
    }
    if (Number.isFinite(x.vol60Rank)) {
      const hi = x.vol60Rank >= 70, lo = x.vol60Rank <= 30;
      out.push({ v: hi ? -1 : lo ? 1 : 0, name: "Schwankung", value: `${fmt(x.vol60, 1)} % p. a. · Rang ${x.vol60Rank} von 100`,
        text: hi ? "Sehr schwankend. Solche Aktien brachten im Schnitt risikobereinigt weniger – trotz Lotto-Reiz." : lo ? "Ruhig. Wenig schwankende Aktien schnitten risikobereinigt im Schnitt besser ab." : "Durchschnittliche Schwankung.",
        src: `${DOI("10.1111/j.1540-6261.2006.00836.x", "Ang u. a. 2006")}, ${DOI("10.1016/j.jfineco.2013.10.005", "Frazzini &amp; Pedersen 2014")}` });
    }
    if (Number.isFinite(x.beta)) {
      out.push({ v: 0, name: "Beta", value: fmt(x.beta, 2),
        text: x.beta > 1.3 ? "Bewegt sich deutlich stärker als der Markt. Hohes Beta wurde historisch nicht mit entsprechend mehr Rendite belohnt." : x.beta < 0.7 ? "Defensiv: schwankt weniger mit dem Gesamtmarkt." : "Bewegt sich etwa wie der Gesamtmarkt.",
        src: DOI("10.1016/j.jfineco.2013.10.005", "Frazzini &amp; Pedersen 2014") });
    }
    return out;
  }

  // ---------- Plan: wann und mit wie viel (plan.js – gleiche Rechnung wie Watchlist, Kaufideen und Mia) ----------
  const CUR = { USD: "$", EUR: "€", GBP: "£", GBX: "Pence" };
  const curOf = sym => { const c = window.DTD.pfCurrency ? window.DTD.pfCurrency(sym) : ""; return CUR[c] || c || ""; };
  const eur = v => `${fmt(v, 0)}\u00a0€`;
  const dLong = iso => new Date(`${String(iso).slice(0, 10)}T12:00:00Z`).toLocaleDateString("de-AT", { day: "numeric", month: "long" });
  const num = (l, v) => `<div><span>${l}</span> <span class="num">${v}</span></div>`;
  const pcs = q => `≈ ${fmt(q, q >= 10 ? 0 : q >= 1 ? 1 : 2)} Stück`;
  const planOf = x => (x && window.DTD.plan ? window.DTD.plan.get(x.sym) : null);
  const ownOf = x => (window.DTD.pfSnapshot ? (window.DTD.pfSnapshot().rows || []).find(r => r.sym === x.sym) || null : null);
  // Das Wichtigste gleich unter dem Kurs: was mit der eigenen Position, kaufen oder nicht, welche Note. Ein Tipp führt zur Begründung.
  let noted = "";   // für diesen Wert ist die Note gerechnet
  function answerHtml(x) {
    const D = window.DTD, p = planOf(x), own = ownOf(x), cur = curOf(x.sym) ? `\u00a0${curOf(x.sym)}` : "", sc = D.score ? D.score(x.sym) : null;
    const cell = (to, name, val, cls) => `<button type="button" class="sk-a" data-to="${to}"><span>${name}</span><b class="light ${cls}">${val}</b></button>`;
    const buy = () => {
      if (p.size && p.size.full) return ["Genug davon", "yellow"];
      const [lab, cls] = D.plan.label(p);
      return [p.state === "buy" ? "In der Kaufzone" : p.state === "wait" ? `Mit Limit bei ${price(p.entry)}${cur}` : p.state === "alert" ? `Erst über ${price(p.entry)}${cur}` : p.state === "watch" ? "Noch abwarten" : lab, cls];
    };
    return [
      own && own.verdict ? cell("skPlan", "Ihre Position", esc(own.verdict.label), own.verdict.cls) : "",
      p && p.state !== "nodata" && !(own && S0.noHold(x)) ? cell("skPlan", own ? "Nachkaufen?" : "Kaufen?", ...buy()) : "",
      sc && Number.isFinite(sc.note) ? cell("skNote", "Gesamtnote", `${sc.note} · ${D.scoreLabel(sc.note)}`, ({ up: "green", down: "red" })[D.scoreTone(sc.note)] || "") : noted === x.sym || x.type === "ETF" ? "" : cell("skNote", "Gesamtnote", "…", ""),
    ].join("");
  }
  function planHtml(x) {
    const p = planOf(x);
    if (!p || p.state === "nodata") return `<p class="muted">Für diesen Wert gibt es zu wenig Kursdaten. Im <a href="#setup">Day-Trade-Planer</a> können Sie Kurs und Schwankung selbst eintragen.</p>`;
    return p.state === "long" ? longHtml(x, p) : S0.noHold(x) ? neverHtml(x, p) : tradeHtml(x, p);
  }
  const ownHtml = own => (own && own.verdict ? `<p><b>Ihre Position:</b> ${esc(own.verdict.text)} <a href="#portfolio">Zum Depot</a></p>` : "");
  const miaBtn = x => `<button type="button" class="btn ghost" data-mia-open="stock:${esc(x.sym)}">Mia fragen</button>`;
  // Fonds aus den USA: In der EU fehlt ihnen das Basisinformationsblatt, also dürfen Broker sie Privatanlegern nicht verkaufen
  const usHtml = x => (S0.usFund(x) ? `<p class="small"><b>US-Fonds:</b> Broker in der EU dürfen ihn Privatkunden nicht verkaufen, weil das ${A("https://www.lynxbroker.de/service/produkte-und-regularien/regularien/basisinformationsblatt/", "Basisinformationsblatt")} fehlt. ${S0.twin(x) ? `Das nächste Gegenstück in Europa ist ${nameChip(S0.twin(x).sym, S0.twin(x).name)}.` : "Suchen Sie beim Broker einen ETF auf denselben Index mit dem Zusatz UCITS."}</p>` : "");
  // Zum Halten statt zum Handeln: breite ETFs, Anleihen und Geldmarkt – kein Einstieg, kein Stop, keine Grenze je Aktie
  function longHtml(x, p) {
    const P = window.DTD.plan, [lab, cls] = P.label(p), own = ownOf(x), how = P.howMuch(p), broad = p.kind === "broad";
    return `<div class="sk-plan">
        ${ownHtml(own)}
        <p class="sk-state">${own ? `<span class="muted">Nachkaufen?</span>` : ""}<span class="light ${cls}">${lab}</span></p>
        <p>${esc(P.when(p))}</p>
        ${how ? `<p>${esc(how)}</p>` : ""}
        ${usHtml(x)}
        ${broad && window.DTD.miaWissen ? window.DTD.miaWissen.chip("raten") : ""}
        <div class="btn-row">${broad ? `<a class="btn" href="#sparplan">Sparplan rechnen</a>` : ""}<a class="btn ghost" href="#wPortfolio">Aufteilung finden</a>${miaBtn(x)}</div>
      </div>
      ${broad && p.trade && p.trade.state !== "nodata" ? `<details class="scr-more" data-keep="skKurz"><summary>Als kurzer Trade gedacht?</summary><div>${tradeHtml(x, p.trade, true)}</div></details>` : ""}`;
  }
  // Nichts zum Halten: täglich gehebelte und umgekehrte Fonds, laufend getauschte Terminkontrakte
  function neverHtml(x, p) {
    const P = window.DTD.plan, own = ownOf(x), geared = p.why === "geared";
    return `<div class="sk-plan">
        ${own && own.verdict ? ownHtml(own) : `<p class="sk-state"><span class="light red">${P.label(p)[0]}</span></p><p>${esc(P.when(p))}</p>`}
        <p>${geared ? "Ein Beispiel: Der Index steigt um 10 % und fällt am nächsten Tag um 9,1 %. Er steht wieder dort, wo er war. Der dreifach gehebelte Fonds macht +30 % und −27,3 %, zusammen sind das −5,5 %."
          : "Ein Beispiel: Ist der nächste Kontrakt jeden Monat 2 % teurer als der alte, verliert der Fonds übers Jahr rund 21 %, obwohl der Preis des Rohstoffs gleich bleibt."}</p>
        ${geared && !(own && own.verdict) ? `<p class="small">So ging es wirklich aus: Von Dezember 2008 bis April 2009 stieg ein Index um rund 8 %, der dreifach gehebelte Fonds darauf verlor 53 %.</p>` : ""}
        <p class="muted small">Quellen: ${geared ? `${A("https://www.finra.org/rules-guidance/notices/09-31", "FINRA 09-31")}, ${A("https://www.sec.gov/files/investor/pubs/leveragedetfs-alert.htm", "SEC und FINRA")}, ${DOI("10.1137/090760805", "Avellaneda &amp; Zhang 2010")}` : A("https://www.cftc.gov/PressRoom/PressReleases/8167-20", "US-Aufsicht CFTC")}.</p>
        <div class="btn-row">${miaBtn(x)}</div>
      </div>`;
  }
  function tradeHtml(x, p, inner = false) {
    const P = window.DTD.plan, usf = S0.usFund(x);
    const [lab, cls] = P.label(p), c = curOf(x.sym), cur = c ? `\u00a0${c}` : "", z = p.size, c0 = P.cfg(), has = p.entry > 0 && !(z && z.full);
    const whole = z && z.src === "manual" ? "Kapitals" : "Depots", mk = window.DTD.market && window.DTD.market.overall;
    const own = ownOf(x);
    const full = !!(z && z.full), act = !full && (p.state === "buy" || p.state === "wait" || p.state === "alert");
    const sc = window.DTD.score ? window.DTD.score(x.sym) : null, note = sc && Number.isFinite(sc.note) ? sc.note : null;
    const clash = note === null ? "" : note >= 60 && !act && !full ? `Die Note ist gut (${note}), der Kurs macht aber noch nicht mit. Darum heißt es warten.` : note < 40 && act ? `Der Kurs passt, die Note ist aber schwach (${note}). Wenn überhaupt, dann klein.` : "";
    const test = window.DTD.model && window.DTD.model.ruleFacts ? window.DTD.model.ruleFacts() : null;
    const rows = has ? [
      num(p.entryType === "market" ? "Kauf zum Kurs von heute" : p.entryType === "limit" ? "Kauf mit Limit" : "Kauf erst ab", `<b>${price(p.entry)}</b>${cur}`),
      num("Stop-Loss", `<b>${price(p.stop)}</b>${cur} ${pctCell(p.stopPct)}`),
      num("Verkaufslinie, steigt mit", `<b>${price(p.s200)}</b>${cur} ${pctCell((p.s200 / p.entry - 1) * 100)}`),
      z && !z.need && !z.full ? num("Betrag", `<b>${eur(z.eur)}</b>${Number.isFinite(z.qty) ? ` <span class="muted">${pcs(z.qty)}</span>` : ""}`) : "",
      z && !z.need && !z.full ? num("Verlust, falls der Stop greift", eur(z.loss)) : "",
    ].join("") : "";
    // Kurse in Euro für Broker, die in Euro abrechnen (Trade Republic, Scalable)
    const code = window.DTD.pfCurrency ? window.DTD.pfCurrency(x.sym) : "", rate = code === "EUR" ? 1 : code && window.DTD.pfRateOn ? window.DTD.pfRateOn(code, null) : null;
    const inEur = v => (rate > 0 ? `${price(v / rate)}\u00a0€` : `${price(v)}${cur}`), conv = code !== "EUR" && rate > 0;
    const steps = act && !usf ? `
          <h3>Trade Republic oder Scalable Capital</h3>
          <ol class="steps">
            <li><b>${esc(nameOf(x.sym, x.name))}</b> suchen und ${p.entryType === "market" ? `mit Limit nahe ${v(inEur(p.entry))} kaufen` : p.entryType === "limit" ? `eine Limit-Order bei ${v(inEur(p.entry))} aufgeben` : `erst kaufen, wenn der Kurs über ${v(inEur(p.entry))} steigt – setzen Sie dafür hier den Alarm`}.${z && !z.need && !z.full ? ` Betrag: rund ${v(eur(z.eur))}.` : ""}</li>
            <li>Gleich nach dem Kauf eine Verkaufs-Order vom Typ „Stop“ bei ${v(inEur(p.stop))} anlegen. Sie bleibt dort liegen.</li>
            <li>Verkaufen, wenn der Kurs unter der Verkaufslinie schließt, heute ${v(inEur(p.s200))}. Steht die Aktie in Ihrem <a href="#pfForm">Depot</a>, meldet die App das auf der Startseite.</li>
          </ol>
          <p class="muted small">${conv ? `In Euro umgerechnet zum EZB-Kurs; der Kurs beim Broker weicht leicht ab. ` : ""}Bei Trade Republic gelten Limit und Stop nur für ganze Stücke. Stand Dezember 2026: ${A("https://support.traderepublic.com/de-de/689-Welche-Orderarten-werden-angeboten", "Orderarten bei Trade Republic")}, ${A("https://www.broker-test.at/news/trade-republic-fuehrt-trailing-stop-und-stop-limit-ein/", "broker-test.at")}, ${A("https://at.scalable.capital/en/product-news/take-profit-stop-loss", "Stop-Orders bei Scalable")}.</p>
          <h3>eToro</h3>
          <ol class="steps">
            <li>${v(esc(x.sym))} suchen und ${A(`https://www.etoro.com/markets/${encodeURIComponent(x.sym.toLowerCase())}`, "öffnen ↗")}, „Handeln“ und „Kaufen“ wählen, Hebel ${v("x1")}.</li>
            <li>${p.entryType === "market" ? "Als Trade eröffnen" : `Als Order zum Kurs ${v(price(p.entry))} anlegen`}, „Stop-Loss“ auf ${v(price(p.stop))}. „Take-Profit“ brauchen Sie nicht; verlangt eToro einen Wert, setzen Sie ihn weit nach oben.</li>
            <li>Verkaufen, wenn der Kurs unter der Verkaufslinie schließt, heute ${v(price(p.s200))}.</li>
          </ol>` : "";
    const fit = act && window.DTD.model ? window.DTD.model.fitText(x.sym, z && !z.need ? z.eur : 0) : "", tested = window.DTD.model ? window.DTD.model.ruleHtml(x.sym) : "";
    const btns = [
      p.alarm && !full ? `<button type="button" class="btn${p.state === "buy" ? " ghost" : ""}" data-plan-alarm="${esc(x.sym)}">${p.state === "buy" ? "Stop-Alarm setzen" : `Alarm ${p.alarm.dir === "up" ? "über" : "unter"} ${price(p.alarm.price)}`}</button>` : "",
      inner ? "" : miaBtn(x),
    ].join("");
    return `<div class="sk-plan">
        ${inner ? "" : ownHtml(own)}
        <p class="sk-state">${own && !inner ? `<span class="muted">Nachkaufen?</span>` : ""}<span class="light ${cls}">${lab}</span></p>
        <p>${esc(P.when(p))}</p>
        ${inner ? "" : usHtml(x)}${p.kind === "gold" ? `<p class="small">Edelmetalle werfen keine Zinsen oder Dividenden ab. Als kleine Beimischung können sie ein Depot ruhiger machen, als Kern taugen sie nicht.</p>` : ""}
        ${clash ? `<p class="small muted">${clash}</p>` : ""}
        ${rows ? `<div class="pf-nums">${rows}</div>` : ""}
        ${full && p.entry > 0 ? `<p><b>${esc(P.howMuch(p))}</b></p>` : ""}
        ${fit ? `<p class="small">${fit}</p>` : ""}
        ${z && z.need ? `<p class="small">Für den Betrag fehlt Ihr Depotwert: <a href="#pfForm">Depot eintragen</a> oder <button type="button" class="link-btn" data-mia-open="set:miaPlan">Kapital angeben</button>.</p>` : ""}
        ${btns ? `<div class="btn-row">${btns}</div>` : ""}
      </div>
      ${has ? `<details class="scr-more" data-keep="skBild"><summary>Kauf, Stop und Verkaufslinie im Bild</summary>${levelLadder(ladderRows(x, p))}</details>` : ""}
      ${steps ? `<details class="scr-more" data-keep="skBroker"><summary>So geben Sie den Kauf ein</summary><div>${steps}</div></details>` : ""}
      <details class="scr-more" data-keep="skRegeln"><summary>Wie der Plan gerechnet ist</summary><div>
        <ul class="checklist">
          <li><b>Wann:</b> nur im Aufwärtstrend und nahe am 50-Tage-Schnitt, nicht mitten im Höhenflug. Was zuletzt gut lief, lief im Schnitt noch Monate weiter (${DOI("10.1111/j.1540-6261.1993.tb04702.x", "Jegadeesh &amp; Titman 1993")}).</li>
          <li><b>Stop:</b> drei normale Tagesspannen (ATR) unter dem Kauf, damit gewöhnliches Schwanken ihn nicht auslöst. Er bleibt dort. Stops helfen nur, wenn Kurse Trends haben (${DOI("10.1016/j.finmar.2013.07.001", "Kaminski &amp; Lo 2014")}).</li>
          <li><b>Verkauf:</b> ohne festes Ziel. Schließt der Kurs unter dem 200-Tage-Schnitt, der Verkaufslinie, wird verkauft. Sie steigt mit der Aktie von selbst mit; liegt sie über dem Stop, kommt sie zuerst. So bleiben die wenigen großen Gewinner im Depot, die das Ergebnis tragen${test ? `: Im Test endeten nur ${fmt(test.win, 0)} % der Käufe mit Gewinn, im Schnitt mit +${fmt(test.avgWin, 0)} %` : ""}.</li>
          <li><b>Betrag:</b> Greift der Stop, ist höchstens ${fmt(c0.risk, c0.risk % 1 ? 1 : 0)} % Ihres ${whole} weg; in einer Aktie stecken höchstens ${c0.max} %${z && z.spec ? ", bei spekulativen Firmen die Hälfte" : ""}. <button type="button" class="link-btn" data-mia-open="set:miaPlan">Ändern</button></li>
          ${mk ? `<li><b>Marktlage heute:</b> ${({ green: "Rückenwind", yellow: "gemischt", red: "Gegenwind" })[mk.light] || "–"} (<a href="#markt">Markt</a>). Bei Gegenwind sind kleinere Beträge vernünftig (${DOI("10.1111/jofi.12513", "Moreira &amp; Muir 2017")}).</li>` : ""}
        </ul>
        <p class="muted small">Mechanische Regel, keine Anlageberatung. Vor dem Klick: <a href="#psychCheck">Psychologie-Check</a>.</p></div></details>
      ${tested ? `<details class="scr-more" data-keep="skTest"><summary>Hat die Regel bisher funktioniert?</summary><div>${tested}</div></details>` : ""}
      ${Number.isFinite(x.atr) && x.atr > 0 ? `<details class="scr-more" data-keep="skTag"><summary>Nur für heute: Tagestrade</summary><div>${dayHtml(x, cur)}</div></details>` : ""}`;
  }
  // Tagestrade: halbe Tagesspanne Stop, ganze Tagesspanne Ziel, vor Börsenschluss verkaufen
  function dayHtml(x, cur) {
    const P = window.DTD.plan, base = P.base().value, c = P.cfg(), stopD = x.atr / 2, tgtD = x.atr, last = x.last, stopPct = stopD / last * 100;
    const amount = base ? Math.min(base * c.risk / stopPct, base * c.max / 100) : null, need = (stopD + last * COST / 100) / (stopD + tgtD) * 100;
    const ev = window.DTD.miaWissen ? window.DTD.miaWissen.chip("handeln") : "";
    return `<div class="pf-nums">${num("Kauf zum Kurs von heute", `<b>${price(last)}</b>${cur}`)}${num("Stop-Loss", `<b>${price(last - stopD)}</b>${cur} ${pctCell(-stopPct, 2)}`)}${num("Ziel", `<b>${price(last + tgtD)}</b>${cur} ${pctCell(tgtD / last * 100, 2)}`)}${amount ? num("Betrag", `<b>${eur(amount)}</b>`) : ""}${num("Nötige Trefferquote nach Kosten", `${fmt(need, 0)} %`)}</div>
      <p class="small">Stop eine halbe, Ziel eine ganze normale Tagesspanne entfernt, spätestens 15 Minuten vor Börsenschluss verkaufen. Ehrlich gesagt: Von den Daytradern in Brasilien, die länger als 300 Tage durchhielten, verloren 97 % Geld.</p>${ev}<div class="btn-row"><button type="button" class="btn ghost" data-day-plan="${esc(x.tv || x.sym)}">Tagestrade genau planen</button></div>`;
  }

  function recBar(r) {
    const total = r.sb + r.b + r.h + r.s + r.ss;
    if (!total) return "";
    const part = (n, cls, label) => (n ? `<span class="rb ${cls}" style="flex:${n}" title="${label}: ${n}">${n}</span>` : "");
    return `<div class="recbar" role="img" aria-label="${r.sb} starker Kauf, ${r.b} Kauf, ${r.h} Halten, ${r.s} Verkauf, ${r.ss} starker Verkauf">
      ${part(r.sb, "r1", "Starker Kauf")}${part(r.b, "r2", "Kauf")}${part(r.h, "r3", "Halten")}${part(r.s, "r4", "Verkauf")}${part(r.ss, "r5", "Starker Verkauf")}</div>
      <div class="recleg"><span>Starker Kauf ${r.sb}</span><span>Kauf ${r.b}</span><span>Halten ${r.h}</span><span>Verkauf ${r.s}</span><span>Starker Verkauf ${r.ss}</span></div>
      <p class="muted small">${total} Analysten${/^\d{4}-\d\d-\d\d/.test(r.period || "") ? `, Stand ${dLong(r.period)}` : ""}, Quelle Finnhub</p>`;
  }

  // Kennzahlen (nächtlich von Finnhub, nur US-Aktien) und Links zu Insider-, Investoren- und Konferenz-Seiten
  // Quartalszahlen: letzte 4 Quartale Ist gegen Erwartung (Finnhub, nachts), nächster Termin aus den Aktien-Daten
  function earnHtml(x, it) {
    const e = it && Array.isArray(it.earn) ? it.earn : [];
    const next = x.earn && x.earn.date ? `<p class="small"><b>Nächste Zahlen:</b> ${new Date(`${x.earn.date}T12:00:00Z`).toLocaleDateString("de-AT", { weekday: "long", day: "2-digit", month: "long" })}${x.earn.hour === "bmo" ? ", vor Börsenbeginn" : x.earn.hour === "amc" ? ", nach Börsenschluss" : ""}${Number.isFinite(x.earn.eps) ? ` · erwartet ${fmt(x.earn.eps, 2)} je Aktie` : ""}</p>` : "";
    if (!e.length) return `${next}<p class="muted small">${x.sym.includes(".") ? "Die Quartalszahlen-Historie gibt es nur für US-Aktien." : "Die Quartalszahlen-Historie kommt mit dem nächsten nächtlichen Lauf."}</p>`;
    const beats = e.filter(q => q.a > q.e).length, sps = e.map(q => q.sp).filter(Number.isFinite), avg = sps.length ? sps.reduce((s, v) => s + v, 0) / sps.length : null;
    const max = Math.max(1, ...sps.map(v => Math.min(Math.abs(v), 100)));
    const rows = e.map(q => { const v = Number.isFinite(q.sp) ? Math.max(-100, Math.min(100, q.sp)) : null; return `<tr><td>${q.q && q.y ? `Q${q.q} ${q.y}` : esc(q.p)}<div class="muted small">bis ${new Date(`${q.p}T12:00:00Z`).toLocaleDateString("de-AT", { month: "short", year: "numeric" })}</div></td><td class="num"><b>${fmt(q.a, 2)}</b><div class="muted small">erwartet ${fmt(q.e, 2)}</div></td>
      <td class="num">${Number.isFinite(q.sp) ? `<span class="${q.sp < 0 ? "down" : "up"}">${q.sp > 0 ? "+" : ""}${fmt(q.sp, 0)} %</span>` : "–"}${v !== null ? `<span class="eb" aria-hidden="true"><i class="${v < 0 ? "neg" : "pos"}" style="${v < 0 ? "right:50%" : "left:50%"};width:${(Math.abs(v) / max * 50).toFixed(1)}%"></i></span>` : ""}</td></tr>`; }).join("");
    return `${next}<p class="small">In <b>${beats} von ${e.length}</b> Quartalen über der Erwartung der Analysten${avg !== null ? ` · im Schnitt <span class="${avg < 0 ? "down" : "up"}">${avg > 0 ? "+" : ""}${fmt(avg, 0)} %</span>` : ""}. ${beats === e.length ? "Durchgehend übertroffen – das ist bei großen Firmen häufig, weil sie die Erwartungen gezielt niedrig halten." : beats <= 1 ? "Meist enttäuscht – ein Warnsignal." : ""}</p>
      <div class="table-wrap"><table class="scr earn-t"><thead><tr><th>Quartal</th><th class="num">Gewinn je Aktie</th><th class="num">Überraschung</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="hint">Gewinn je Aktie (bereinigt) laut Finnhub. Nach deutlichen Überraschungen driftet der Kurs oft noch Wochen in dieselbe Richtung – bei großen Aktien heute schwächer.</p>`;
  }
  async function fillFund(x) {
    const f = window.DTD.fundData ? await window.DTD.fundData() : null;
    const el = $("skFund");
    if (!el || !isOpen(x)) return;
    const it = f && f.items ? f.items[x.sym] : null, us = !x.sym.includes(".");
    const A = (u, t) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${t}</a>`;
    const n = (v, d = 1, suf = "") => (Number.isFinite(v) ? `${fmt(v, d)}${suf}` : "–");
    const links = [
      us ? A(`http://openinsider.com/screener?s=${encodeURIComponent(x.sym)}`, "Insider-Geschäfte bei OpenInsider ↗") : null,
      us ? A(`https://www.dataroma.com/m/stock.php?sym=${encodeURIComponent(x.sym)}`, "Große Investoren bei Dataroma ↗") : null,
      A("https://quartr.com/app", "Telefonkonferenzen in der Quartr-App ↗"),
      it && it.web ? A(it.web.replace(/"/g, ""), "Webseite der Firma ↗") : null,
    ].filter(Boolean).join(" · ");
    const ee = $("skEarn");
    if (ee) ee.innerHTML = earnHtml(x, it);
    hintTo("skWerte", it && Number.isFinite(it.pe) ? `KGV ${fmt(it.pe, it.pe >= 100 ? 0 : 1)}` : it && it.ind ? indName(it.ind) : "");
    hintTo("skFirma", it && it.ind ? indName(it.ind) : "");
    if (!(x.earn && x.earn.date) && it && Array.isArray(it.earn) && it.earn.length) hintTo("skZahlen", `${it.earn.filter(q => q.a > q.e).length} von ${it.earn.length} über Erwartung`);
    if (!it) {
      el.innerHTML = `<p class="muted small">${us ? (f ? "Für diese Aktie liefert Finnhub keine Kennzahlen." : "Die Kennzahlen sind gerade nicht erreichbar.") : "Kennzahlen gibt es hier nur für US-Aktien."}</p><p class="small">${links}</p>`;
      return;
    }
    // Finnhub gibt den Börsenwert in Millionen an – bei Firmen mit Sitz im Ausland teils in der Heimatwährung (TSMC in
    // Taiwan-Dollar, Sony in Yen). Dort und bei unmöglichen Werten (über 10 Billionen) keine Dollar-Angabe.
    const abroad = it.cty && it.cty !== "US";
    const T = (k, l) => (window.DTD.term ? window.DTD.term(k, l, x.sym) : l);
    const cap = Number.isFinite(it.mcap) && !abroad && it.mcap < 1e7 ? it.mcap : null;
    const ins = it.ins, mcap = cap === null ? "–" : cap >= 1e6 ? `${fmt(cap / 1e6, 2)} Bio. $` : cap >= 1000 ? `${fmt(cap / 1000, 1)} Mrd. $` : `${fmt(cap, 0)} Mio. $`;
    el.innerHTML = `<div class="stats-grid">
        ${kpi(T("kgv", "KGV"), n(it.pe))}${kpi(T("kuv", "KUV"), n(it.ps))}${kpi(T("kbv", "Kurs/Buchwert"), n(it.pb))}${kpi(T("umsatz", "Umsatzwachstum"), n(it.revG, 1, " %"), it.revG < 0 ? "down" : "up")}
        ${kpi(T("gewinn", "Gewinnwachstum"), n(it.epsG, 1, " %"), it.epsG < 0 ? "down" : "up")}${kpi(T("marge", "Nettomarge"), n(it.netM, 1, " %"))}${kpi(T("ekr", "Eigenkapitalrendite"), n(it.roe, 1, " %"))}${kpi(T("schulden", "Schulden/Eigenkapital"), n(it.de, 2))}
        ${kpi(T("dividende", "Dividendenrendite"), n(it.div, 2, " %"))}${kpi(T("boersenwert", "Börsenwert"), mcap)}${kpi("Branche", esc(it.ind ? indName(it.ind) : "–"))}
        ${kpi(T("insider", "Insider (90 Tage)"), ins ? `${ins.buyers} kaufen · ${ins.sellers} verkaufen` : "–")}
      </div>
      <p class="hint">KGV = Kurs geteilt durch den Gewinn je Aktie der letzten 12 Monate: unter 15 gilt meist als günstig, über 30 als teuer – je nach Branche sehr verschieden. Insider-Käufe am Markt haben mehr Aussagekraft als Verkäufe.${abroad ? ` <b>Sitz außerhalb der USA (${esc(it.cty)}):</b> Die Firma meldet meist nicht nach SEC-Formular 4, die Insider-Zahlen sind nur eingeschränkt vergleichbar; Finnhub rechnet hier teils in der Heimatwährung – Bewertungen mit Vorsicht lesen.` : ""} Stand ${new Date(f.updated).toLocaleDateString("de-DE")}, Quelle Finnhub.</p>
      <p class="small">${links}</p>`;
  }

  const ladderRows = (x, p) => [
    { label: "Kurs jetzt", v: x.last, kind: "now" },
    p && p.entry > 0 && p.entryType !== "market" ? { label: "Kauf", v: p.entry, kind: "buy" } : null,
    p && p.stop > 0 ? { label: "Stop-Loss", v: p.stop, kind: "stop" } : null,
    { label: "50-Tage-Schnitt", v: avgOf(x, x.d50), kind: "avg" },
    { label: p && p.stop > 0 ? "Verkaufslinie (Ø 200)" : "200-Tage-Schnitt", v: avgOf(x, x.d200), kind: p && p.stop > 0 ? "stop" : "avg" },
    { label: "52-Wochen-Hoch", v: x.hi52, kind: "range" },
    { label: "52-Wochen-Tief", v: x.lo52, kind: "range" },
  ];
  // Unter „Diagramm einstellen“: was jede eingeblendete Linie bedeutet, mit dem heutigen Wert aus den eToro-Tageskerzen
  function chartInfo(x) {
    const act = IND.filter(i => chartSet.on.includes(i.k) && i.k !== "lvl");
    const line = i => {
      const v = x && i.val ? i.val(x) : null;
      const now = !Number.isFinite(v) ? "" : i.k === "atr" ? ` <b class="num">${price(v)}</b> <span class="muted">(${fmt(x.atrPct, 2)} % vom Kurs)</span>`
        : ` <b class="num">${price(v)}</b>, <span class="muted">Kurs</span> ${pctCell((x.last / v - 1) * 100)} <span class="muted">${x.last >= v ? "darüber" : "darunter"}</span>`;
      return `<li><span class="tchip-dot"></span><b>${i.label}</b>${now}: ${i.why}</li>`;
    };
    const lvl = chartSet.on.includes("lvl") && x ? levelLadder(ladderRows(x, planOf(x)), (planOf(x) || {}).stop > 0 ? "Kauf, Stop und Verkaufslinie aus dem Plan unten" : "Wo der Kurs steht") : "";
    return (act.length ? `<ul class="chart-legend">${act.map(line).join("")}</ul>` : `<p class="muted small">Keine Linien eingeblendet. Oben antippen, was Sie sehen möchten.</p>`) + lvl
      + `<p class="hint">Weitere Kennzahlen, Farben und Längen: im Diagramm auf „Indikatoren“ tippen. Ihre Auswahl bleibt in diesem Browser gespeichert.</p>`;
  }

  // Zeile zum Aufklappen: Titel, kurze Angabe rechts, Inhalt erst beim Antippen (fold.js)
  const foldCard = (key, name, title, hint, body) => `<article class="card" data-section="${name}" data-fold="${key}">
        <div class="card-head"><h2 class="card-title">${title}</h2><span class="muted small" id="${key}H">${hint}</span></div>
        ${body}
      </article>`;
  const hintTo = (key, text) => { const el = $(`${key}H`); if (el) el.textContent = text || ""; };
  // Analysten in Kurzform: „51 von 62 für Kauf“
  const recShort = r => { const n = r ? r.sb + r.b + r.h + r.s + r.ss : 0; return n ? `${r.sb + r.b} von ${n} für Kauf` : ""; };

  function render(x, q, ext = null) {
    const host = $("stockBody");
    const tv = x ? x.tv : ext && ext.tv ? ext.tv : tvGuess(q), over = !!(ext && ext.asOf), rated = !!x && S0.rated(x);   // over: Handel eingestellt
    const spans = !!x && /^(share|theme|broad)$/.test(S0.kind(x));   // Kursspanne rechnet mit der Rendite von Aktien
    const T = (k, l) => (window.DTD.term && x ? window.DTD.term(k, l, x.sym) : l);   // Kennzahl antippen → Erklärung
    const share = x && x.type === "Aktie", cur = x ? curOf(x.sym) : "";
    const dates = window.DTD.nextMarketDates ? window.DTD.nextMarketDates() : [];
    const f = x ? factors(x) : [], score = f.reduce((s, y) => s + y.v, 0);
    const title = x ? nameOf(x.sym, x.name) : ext ? ext.name : q.toUpperCase();
    host.innerHTML = `
      <section class="block" data-section="Überblick">
        <div class="stock-head">
          <div>
            <p class="eyebrow">${x ? `${esc(x.type)} · ${esc(x.sym)}` : over ? `${esc(ext.type || "Aktie")} · ${esc(ext.sym)} · nicht mehr gehandelt` : ext ? `Aktie · ${esc(ext.sym)} · nicht bei eToro` : esc(q.toUpperCase())}</p>
            <h1 class="stock-name">${esc(title)}</h1>${x ? origin(x) : ext && !over ? extOrigin(ext) : ""}
            ${x ? `<p class="stock-price">${price(x.last)}${cur ? `<i>${esc(cur)}</i>` : ""} <span class="${x.chg1d < 0 ? "down" : "up"}">${sign(x.chg1d, 2)} %</span></p>
              <p class="muted small">${S0.priceText(x)}. Laufend im Diagramm.</p>${Math.abs(x.chg1d) >= 3 ? `<p class="why" data-why="${esc(x.sym)}"></p>` : ""}` : over ? `<p class="ext-note">Wird nicht mehr gehandelt. Letzter Kurs vom ${dLong(ext.asOf)}: <b class="num">${price(ext.last)}${curOf(ext.sym) ? `\u00a0${esc(curOf(ext.sym))}` : ""}</b>. Meist steckt eine Übernahme oder Pleite dahinter. Kennzahlen, Note und Plan gibt es deshalb nicht mehr.${ownOf(ext) ? ` Die Aktie steht noch in Ihrem <a href="#portfolio">Depot</a>.` : ""}</p>` : ext ? `<p class="muted ext-note">Bei eToro nicht handelbar – darum ohne tägliche Kennzahlen, Note und Plan. Kurs und Diagramm kommen live von TradingView. Bei Trade Republic und anderen Brokern finden Sie die Aktie über ihren Namen.</p>`
              : `<p class="muted">Nicht unter den ${data ? data.count : "beliebtesten"} Werten mit täglichen Kennzahlen – unten nur Live-Daten von TradingView.</p>`}
          </div>
          <div class="btn-row">${x && window.DTD.watch ? window.DTD.watch.button(x.sym) : ""}${x && window.DTD.compare ? window.DTD.compare.button(x.sym) : ""}${x ? "" : `<a class="btn ghost" href="https://www.tradingview.com/symbols/${encodeURIComponent(tv.replace(":", "-"))}/" target="_blank" rel="noopener noreferrer">Bei TradingView öffnen ↗</a>`}</div>
        </div>
        ${x ? `<div class="sk-answer" id="skAnswer">${answerHtml(x)}</div>` : ""}
        <div class="widget big-chart" id="skChart"></div>
        ${x ? `<div class="stats-grid sk-perf">
          ${kpi(T("rendite", "1 Monat"), sign(x.ret1m) + " %", x.ret1m < 0 ? "down" : "up")}
          ${kpi(T("rendite", "3 Monate"), sign(x.ret3m) + " %", x.ret3m < 0 ? "down" : "up")}
          ${kpi(T("rendite", "12 Monate"), sign(x.ret12m) + " %", x.ret12m < 0 ? "down" : "up")}
        </div>` : ""}
        <details class="scr-more" data-keep="skTools"><summary>Diagramm einstellen</summary><div>
          <div class="chart-tools" id="skTools">
            <div class="seg chart-seg" role="group" aria-label="Diagramm-Art">
              <button type="button" data-cstyle="1" aria-pressed="${chartSet.style === "1"}">Kerzen</button>
              <button type="button" data-cstyle="2" aria-pressed="${chartSet.style === "2"}">Linie</button>
            </div>
            ${["Linien", "Kennzahlen", "Marken"].map(g => { const its = IND.filter(i => i.group === g && (i.k !== "lvl" || x)); return its.length ? `<div class="tchips" role="group" aria-label="${g}"><span class="tchips-lbl">${g}</span>${its.map(i => `<button type="button" class="tchip" data-ind="${i.k}" aria-pressed="${chartSet.on.includes(i.k)}">${i.label}</button>`).join("")}</div>` : ""; }).join("")}
          </div>
          <div id="skChartInfo" class="chart-info"></div></div></details>
      </section>

      ${x ? `<section class="block" data-section="Plan">
        <h2 class="card-title">Kaufen: wann und mit wie viel</h2>
        <div id="skPlan">${planHtml(x)}</div>
      </section>` : ""}
      ${rated ? `<section class="block" data-section="Note">
        <h2 class="card-title">${window.DTD.term ? window.DTD.term("note", "Gesamtnote", x.sym) : "Gesamtnote"}</h2>
        <div id="skNote"><p class="muted small">Rechne die Note …</p></div>
      </section>` : ""}

      ${share ? foldCard("skKraft", "Finanzkraft", "Finanzkraft", "", `<div id="skFin"><p class="muted small">Prüfe die Bilanz …</p></div>`)
        + foldCard("skWerte", "Kennzahlen", "Kennzahlen", "", `<div id="skFund">${skel("Lade Kennzahlen …")}</div>`)
        + foldCard("skZahlen", "Quartalszahlen", "Quartalszahlen", x.earn && x.earn.date ? `am ${dLong(x.earn.date)}` : "", `<div id="skEarn">${skel("Lade die Quartalszahlen …")}</div>`)
        + foldCard("skRivalen", "Konkurrenz", "Konkurrenz", "", `<div id="skPeers">${skel("Lade die Branche …")}</div>`) : ""}
      ${share ? foldCard("skAehnlich", "Ähnliche", "Ähnliche Aktien", "", `<div id="skSimilar"><p class="muted small">Suche Werte mit ähnlichem Profil …</p></div>`) : ""}
      ${x ? foldCard("skRisiko", spans ? "Kursspanne" : "Schwankung", spans ? "Kursspanne" : "Schwankung", Number.isFinite(x.vol60) ? `schwankt ${fmt(x.vol60, 0)} % im Jahr` : "", `${spans ? `<div id="skSpan"></div>
          <details class="scr-more" data-keep="skMehr"><summary>Weitere Werte</summary><div>` : ""}<div class="pf-nums">
          ${num(T("d200", "Zum 200-Tage-Schnitt"), pctCell(x.d200))}
          ${num(T("schwankung", "Schwankung, letzte 60 Tage"), `${fmt(x.vol60, 1)} % im Jahr`)}
          ${num(T("atr", "Normale Tagesspanne (ATR)"), `${fmt(x.atrPct, 2)} %`)}
          ${num(T("rueckgang", "Größter Rückgang in 12 Monaten"), pctCell(-x.mdd))}
          ${num(T("beta", "Beta"), fmt(x.beta, 2))}</div>
          <p class="hint">Beta 1 heißt: bewegt sich etwa wie der Gesamtmarkt. Darüber stärker, darunter ruhiger.</p>${spans ? "</div></details>" : ""}`) : ""}
      ${share ? foldCard("skExperten", "Experten", "Analysten", recShort(x.rec), `
          ${x.rec ? recBar(x.rec) : `<p class="muted">Für diese Aktie liegen keine Empfehlungen vor, Finnhub liefert sie vor allem für US-Aktien.</p>`}
          <p class="small"><b>Wie viel taugt das?</b> Strategien nach den Empfehlungen brachten vor Kosten über 4 % pro Jahr Mehrrendite, nach Kosten nicht verlässlich mehr als null (${DOI("10.1111/0022-1082.00336", "Barber u. a., JF 2001")}). Analysten von Banken, die selbst an der Firma verdienen, empfehlen zu optimistisch (${DOI("10.1093/rfs/12.4.653", "Michaely &amp; Womack, RFS 1999")}).</p>
          ${Number.isFinite(x.crowd) ? `<p class="small"><b>eToro-Anleger:</b> ${fmt(x.crowd, 0)} % der Positionen in diesem Wert setzen auf steigende Kurse. Vorsicht: Was viele Kleinanleger gleichzeitig kaufen, lief danach im Schnitt eher schlechter (${DOI("10.1111/jofi.13183", "Barber u. a., JF 2022")}).</p>` : ""}`) : ""}
      ${foldCard("skPresse", "Nachrichten", "Nachrichten", "", `<div id="skNewsList" class="sk-news-list"></div><div class="widget" id="skNews" style="height:420px"></div>`)}
      ${rated ? foldCard("skStudien", "Forschung", "Forschung", f.length ? (score >= 2 ? "eher dafür" : score <= -2 ? "eher dagegen" : "gemischt") : "", `
          <p class="small">${score >= 2 ? "Die belegten Faktoren sprechen <b>eher für</b> diesen Wert." : score <= -2 ? "Die belegten Faktoren sprechen <b>eher gegen</b> diesen Wert." : "Die belegten Faktoren ergeben <b>ein gemischtes Bild</b>."} Faktoren erklären nur kleine Unterschiede im Durchschnitt vieler Aktien. Für einen einzelnen Wert bleibt das Ergebnis weitgehend offen.</p>
          <div class="factor-list">${f.map(y => `<div class="factor"><div class="factor-head"><b>${y.name}</b><span class="light ${y.v > 0 ? "green" : y.v < 0 ? "red" : "yellow"}">${y.v > 0 ? "dafür" : y.v < 0 ? "dagegen" : "neutral"}</span></div>
            <div class="factor-val">${y.value}</div><p>${y.text}</p><p class="muted small">${y.src}</p></div>`).join("")}</div>`) : ""}
      ${dates.length ? foldCard("skTermine", "Termine", "Markttermine", `ab ${dates[0].day}. ${dates[0].mon}`, `<div class="timeline">${dates.slice(0, 3).map(dd => `<div class="when-card"><div class="when-date"><b>${dd.day}</b><span>${dd.mon}</span></div><div class="when-text"><b>${dd.title}</b><p>${dd.text}</p></div></div>`).join("")}</div>`) : ""}
      ${foldCard("skFirma", "Firma", x && !share ? "Über den Fonds" : "Über die Firma", "", `<div id="skSteck"></div><div class="widget" id="skProfile" style="height:360px"></div>`)}`;

    // Live-Diagramm von TradingView (funktioniert für jedes Symbol) mit den gewählten Linien und Kennzahlen
    const drawChart = () => {
      const el = $("skChart");
      if (!el) return;
      const phone = window.matchMedia("(max-width: 720px)").matches;
      const panes = ["rsi", "macd", "atr"].filter(k => chartSet.on.includes(k)).length;
      el.style.height = `${(phone ? 360 : 500) + panes * (phone ? 90 : 110)}px`;
      const studies = IND.filter(i => i.study && chartSet.on.includes(i.k)).map(i => i.study);
      window.DTD.tvChart("skChart", tv, { style: chartSet.style, studies, hideVolume: !chartSet.on.includes("vol"), compact: phone });
    };
    const drawInfo = () => { const el = $("skChartInfo"); if (el) el.innerHTML = chartInfo(x); };
    drawChart();
    drawInfo();
    if (share) fillFund(x);
    if (x) fillNote(x);
    host.querySelectorAll("[data-cstyle]").forEach(b => b.addEventListener("click", () => {
      chartSet.style = b.dataset.cstyle; saveChart();
      host.querySelectorAll("[data-cstyle]").forEach(o => o.setAttribute("aria-pressed", String(o.dataset.cstyle === chartSet.style)));
      drawChart();
    }));
    host.querySelectorAll("[data-ind]").forEach(b => b.addEventListener("click", () => {
      const k = b.dataset.ind, on = !chartSet.on.includes(k);
      chartSet.on = on ? [...chartSet.on, k] : chartSet.on.filter(v => v !== k);
      saveChart();
      b.setAttribute("aria-pressed", String(on));
      if (k !== "lvl") drawChart();
      drawInfo();
    }));
    // schwere Fenster erst laden, wenn die Zeile aufgeklappt ist
    whenNear($("skNews"), () => { if ($("skNews")) tvWidget("skNews", "timeline", { ...COMMON, feedMode: "symbol", symbol: tv, displayMode: "regular", width: "100%", height: "100%" }); });
    whenNear($("skProfile"), () => { if ($("skProfile")) tvWidget("skProfile", "symbol-profile", { ...COMMON, symbol: tv, width: "100%", height: "100%" }); });
    if (window.DTD.fillNews) window.DTD.fillNews($("skNewsList"), x ? x.sym : q.trim().toUpperCase());
    if (window.DTD.fillWhy) window.DTD.fillWhy(host);
    if (x) S0.load("fx").then(drawPlan);          // Wechselkurs für die Beträge in Euro
    if (x) fillModel(x);
    // Zukunftsfirma: unser Steckbrief mit Quellen steht vor dem Firmenprofil von TradingView
    if (share) S0.load("firms").then(() => { const el = $("skSteck"), html = isOpen(x) && window.DTD.firmHtml ? window.DTD.firmHtml(x.sym) : ""; if (el && html) { el.innerHTML = html; hintTo("skFirma", "mit Steckbrief"); } });
    window.dispatchEvent(new CustomEvent("dtd:sections", { detail: "aktie" }));
  }
  const isOpen = x => !!current && current.query === x.sym;
  // Note, Finanzkraft, Konkurrenz und ähnliche Werte brauchen mehrere Dateien – sie kommen kurz nach dem Kurs
  function fillNote(x) {
    if (!window.DTD.scoreReady) return;
    window.DTD.scoreReady().then(() => {
      if (!isOpen(x)) return;
      const put = (id, fn) => { const el = $(id); if (el && fn) el.innerHTML = fn(x.sym); };
      put("skNote", sym => window.DTD.scoreCard(sym) || `<p class="muted small">Für diesen Wert reichen die Daten nicht für eine Note.</p>`);
      put("skPeers", window.DTD.peersHtml);
      put("skSimilar", window.DTD.similarHtml);
      put("skFin", window.DTD.finCard);
      const fs = window.DTD.finStrength ? window.DTD.finStrength(x.sym) : null, pr = window.DTD.peersRank ? window.DTD.peersRank(x.sym) : null;
      hintTo("skKraft", fs ? `${fs.label}, ${fs.p} von ${fs.n}` : "keine Jahreswerte");
      hintTo("skRivalen", pr ? `Platz ${pr.rank} von ${pr.of}` : "");
      hintTo("skAehnlich", window.DTD.similar ? window.DTD.similar(x.sym, 3).map(r => nameOf(r.sym, r.y.name)).filter(n => n.length <= 18).slice(0, 1).map(n => `z. B. ${n}`).join("") : "");
      noted = x.sym;
      drawPlan();                                 // Rolle (spekulativ) und Depotwert sind jetzt da
    });
  }
  // Kursspanne, Regel-Test und Wirkung aufs Depot kommen aus dem Rechenmodell (modell.js)
  function fillModel(x) {
    const M = window.DTD.model;
    if (!M) return;
    M.load().then(d => {
      if (!d || !isOpen(x)) return;
      if ($("skSpan")) M.fillSpan(x);
      const hint = $("skSpan") ? M.spanHint(x) : "";
      if (hint) hintTo("skRisiko", hint);
      drawPlan();
    });
  }
  function drawPlan() {
    const el = $("skPlan"), x = current && data ? find(current.query) : null;
    if (!el || !x || !isOpen(x)) return;
    redraw(el, planHtml(x));
    if ($("skAnswer")) redraw($("skAnswer"), answerHtml(x));
  }
  document.addEventListener("click", e => {
    const b = e.target.closest(".sk-a[data-to]"), to = b && $(b.dataset.to);
    if (to) jumpTo(to.closest(".block") || to);
  });
  for (const ev of ["dtd:plan", "dtd:portfolio", "dtd:market"]) window.addEventListener(ev, () => { if (!$("aktie").hidden) drawPlan(); });

  // Eingabe → Wert: genaues Kürzel oder genauer Name, sonst der beste Vorschlag (z. B. „apple“ → AAPL). Werte, die eToro nicht führt
  // (OMV, Post …), bekommen eine eigene Ansicht mit dem Diagramm der Heimatbörse; ihr genaues Kürzel geht vor: VIE:DOC ist DO & CO,
  // nicht das US-Kürzel DOC
  function resolve(q) {
    const s = q.trim().toUpperCase(), over = data ? data.gone.find(y => y.sym === s || (y.name || "").toUpperCase() === s) : null;
    if (over) return { x: null, ext: over, sym: over.sym };
    let ext = pool().find(y => y.outside && y.sym === q.trim().toUpperCase()) || null, x = ext ? null : find(q);
    if (!x && !ext) ext = outsideOf(q);
    if (!x && !ext && data) { const best = window.DTD.matchStocks(pool(), q, 1)[0] || null; if (best && best.outside) ext = best; else x = best; }
    return { x, ext, sym: x ? x.sym : ext ? ext.sym : null };
  }
  let drawn = "";   // schon gezeichnet: „Zurück“ findet die Seite so vor, wie sie war
  function show(q) {
    if (!q || !q.trim()) return;
    const { x, ext, sym } = resolve(q);
    current = { query: sym || q.trim() };
    store.set("dtd-stock", current.query);
    if (sym) store.set(RECENT, [sym, ...recent().filter(v => v !== sym)].slice(0, 8));
    const want = `aktie/${encodeURIComponent(current.query)}`;
    if (location.hash !== `#${want}` && /^#aktie(\/|$)/.test(location.hash)) window.DTD.readdress(want);   // Name eingetippt oder alte Schreibweise
    drawn = `${current.query}|${data ? data.updated : ""}`;
    render(x, ext ? ext.sym : q.trim(), ext);
    document.title = `${$("stockBody").querySelector(".stock-name").textContent} · RojkoMoney`;
  }
  // Seite einer Aktie (#aktie/AAPL) – aufgerufen von showView (app.js)
  window.DTD.showStock = q => {
    current = { query: q };
    const d = window.DTD.shared.get("stocks");
    if (d && d !== shown) return adopt(d);
    if (!data) { $("stockBody").innerHTML = `<section class="block">${skel("Lade die Aktie …", 5)}</section>`; load(); return; }
    if (drawn === `${q}|${data.updated}`) { const n = $("stockBody").querySelector(".stock-name"); if (n) document.title = `${n.textContent} · RojkoMoney`; return; }
    show(q);
  };
  // Seite „Suchen“: Vorschläge beim Tippen, im leeren Feld die zuletzt angesehenen
  window.DTD.startSearch = () => {
    const input = $("stockInput");
    $("stockForm").addEventListener("submit", e => { e.preventDefault(); const q = input.value.trim(); if (q) window.DTD.openStock(resolve(q).sym || q); });
    window.DTD.attachSuggest(input, {
      source: text => (!data ? [] : text ? window.DTD.matchStocks(pool(), text, 8) : recent().map(v => pool().find(y => y.sym === v)).filter(Boolean)),
      onPick: sym => window.DTD.openStock(sym),
      emptyTitle: "Zuletzt angesehen",
    });
    window.DTD.shared.load("stocks").then(d => { adopt(d); renderQuick(); });
  };
  window.addEventListener("dtd:view", e => { if (e.detail === "suchen") { $("stockInput").value = ""; renderQuick(); } });
  // Von überall eine Aktie öffnen
  window.DTD.openStock = sym => {
    const to = `#aktie/${encodeURIComponent(sym)}`;
    if (location.hash === to) window.scrollTo({ top: 0, behavior: "smooth" }); else location.hash = to;
  };
  // „Tagestrade genau planen“: Kürzel in den Day-Trade-Planer übernehmen
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-day-plan]");
    if (!b) return;
    $("symbolInput").value = b.dataset.dayPlan;
    if (initialized.has("setup")) loadSymbol(b.dataset.dayPlan.toUpperCase());
    location.hash = "setup";
  });
  window.DTD.stockData = () => data || window.DTD.shared.get("stocks");
  window.DTD.reloadStocks = async () => {
    const before = data && data.updated;
    const next = await window.DTD.shared.load("stocks", true);
    if (!next || next.updated === before) return false;
    if (!$("aktie").hidden) adopt(next); else data = shown = next;
    return true;
  };
})();
