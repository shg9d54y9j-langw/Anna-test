// ---------- Depot: eigene Aktien mit Kaufpreis – Gewinn/Verlust, Risiko, halten oder raus, Ausstiegs-Plan, Nachrichten ----------
// Hier entstehen auch der Steuer-Schätzer (Seite „Journal“) sowie Sicherung und Handy-Meldungen (Seite „Einstellungen“).
// Der Bestand bleibt nur in diesem Browser (localStorage, Schlüssel dtd-portfolio) – er wird nirgends hochgeladen, auch nicht ins
// öffentliche Repository. Kennzahlen: stocks.json (eToro-Kurse, Trend, Schwankung, Analysten, Quartalszahlen; an Börsentagen meist zweimal),
// swing.json (Plan der Kaufideen), data/firms.json (Steckbriefe der Zukunftsfirmen). Nachrichten: TradingView je Kürzel.
// Regeln wie bei den Kaufideen: Aufwärtstrend = über dem 200-Tage-Schnitt, 50er darüber, Momentum positiv; Stop 3 Tagesspannen (ATR)
// unter dem Kauf, verkauft wird unter der Verkaufslinie (200-Tage-Schnitt).
(() => {
  const KEY = "dtd-portfolio", SEEN = "dtd-portfolio-seen";
  const sign = (x, d = 1) => (Number.isFinite(x) ? (x > 0 ? "+" : "") + fmt(x, d) : "–");
  const pc = pcHtml;
  const price = x => (!Number.isFinite(x) ? "–" : x >= 1000 ? fmt(x, 0) : x >= 1 ? fmt(x, 2) : fmt(x, 4));
  const px = x => (!Number.isFinite(x) ? null : x >= 1 ? Math.round(x * 100) / 100 : Math.round(x * 10000) / 10000);
  const dDate = iso => (iso ? new Date(`${String(iso).slice(0, 10)}T12:00:00Z`).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }) : "–");
  const num = parseNum;   // app.js
  const SYM = /^[A-Z0-9][A-Z0-9.\-_]{0,19}$/;
  // Währung aus dem Börsenkürzel; Londoner Werte notieren teils in Pence, teils in Dollar – dort keine Angabe
  const CUR = { DE: "EUR", PA: "EUR", AS: "EUR", MI: "EUR", MC: "EUR", BR: "EUR", LS: "EUR", HE: "EUR", VI: "EUR", NV: "EUR", ZU: "CHF", SW: "CHF", CO: "DKK", ST: "SEK", OL: "NOK", HK: "HKD", T: "JPY", KS: "KRW", KQ: "KRW" };
  const currency = sym => { const m = /\.([A-Z]+)$/.exec(sym); return m ? CUR[m[1]] || "" : "USD"; };
  const SIGN = { USD: "$", EUR: "€", GBP: "£" };
  const cs = sym => { const c = currency(sym); return c ? `\u00a0${SIGN[c] || c}` : ""; };
  const money = (v, sym) => (Number.isFinite(v) ? `${v < 0 ? "−" : v > 0 ? "+" : ""}${fmt(Math.abs(v), 2)}${cs(sym)}` : "–");

  // Nachkäufe und Teilverkäufe: lots = Käufe {q Stück, p Preis, d Datum}, sells = Verkäufe. Kaufpreis und Stück der Position
  // ergeben sich daraus nach dem gleitenden Durchschnittspreis (so rechnet die österreichische KESt je Depot): ein Kauf mischt den
  // Durchschnitt neu, ein Verkauf ändert ihn nicht.
  const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
  const okTrade = l => l && Number.isFinite(l.q) && l.q > 0 && Number.isFinite(l.p) && l.p > 0;
  // t = Zeitpunkt der Eingabe: ordnet Käufe und Verkäufe am selben Tag in der Reihenfolge, in der sie eingetragen wurden;
  // s = Depot, aus dem der Eintrag importiert wurde (tr Trade Republic, sc Scalable Capital, ot anderes) – fehlt bei Handeingaben;
  // e = Kaufpreis je Stück in Euro, wenn er so eingegeben wurde (dann rechnet das Depot damit statt über den Wechselkurs)
  const cleanTrades = a => (Array.isArray(a) ? a.filter(okTrade).map(l => ({ q: l.q, p: l.p, d: DAY_RE.test(l.d || "") ? l.d : null, t: Number.isFinite(l.t) ? l.t : 0,
    ...(/^[a-z]{2}$/.test(l.s || "") ? { s: l.s } : {}), ...(Number.isFinite(l.e) && l.e > 0 ? { e: l.e } : {}) })) : []);
  const DEPOT = { tr: "Trade Republic", sc: "Scalable Capital", ot: "anderes Depot" };
  // Käufe und Verkäufe in der richtigen Reihenfolge, auf Wunsch nur bis zu einem Tag
  const events = (lots, sells, until = null) => [...lots.map((l, i) => ({ ...l, k: "b", i })), ...(sells || []).map((s, i) => ({ ...s, k: "s", i: 1e4 + i }))]
    .filter(e => !until || !e.d || e.d <= until)
    .sort((a, b) => ((a.d || "") < (b.d || "") ? -1 : (a.d || "") > (b.d || "") ? 1 : (a.t || 0) - (b.t || 0) || a.i - b.i));
  function avgAt(h, until = null) {
    let held = 0, avg = 0;
    for (const e of events(h.lots, h.sells, until)) { if (e.k === "b") { avg = (held * avg + e.q * e.p) / (held + e.q); held += e.q; } else held = Math.max(0, held - e.q); }
    return { held: Math.round(held * 1e6) / 1e6, avg };
  }
  function derive(h) {
    if (!h.lots || !h.lots.length) return h;
    const a = avgAt(h);
    return { ...h, buy: px(a.avg) || h.buy, qty: a.held > 0 ? a.held : null, date: h.lots.map(l => l.d).filter(Boolean).sort()[0] || h.date };
  }
  // ---------- Depot in Euro: EZB-Referenzkurse (fx-data/fx.json, Einheiten je 1 Euro) ----------
  // Kaufkosten zum Kurs am Kauftag (je Kauf, gleitender Durchschnitt wie bei der KESt), Wert zum letzten Kurs. Ohne Kaufdatum
  // gilt der letzte Kurs – dann bleibt der Währungseffekt unbekannt. London-Werte (Pence oder Dollar) bleiben außen vor.
  const fxData = () => (window.DTD.shared ? window.DTD.shared.get("fx") : null);
  function rateOn(cur, iso) {
    if (cur === "EUR") return 1;
    const fx = fxData(), r = fx && fx.rates && fx.rates[cur];
    if (!r || !fx.dates.length) return null;
    const day = iso && DAY_RE.test(iso) ? iso : fx.dates[fx.dates.length - 1];
    if (day < fx.dates[0]) return null;
    let lo = 0, hi = fx.dates.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (fx.dates[mid] <= day) lo = mid; else hi = mid - 1; }
    for (let i = lo; i >= 0; i--) if (r[i] > 0) return r[i];
    return null;
  }
  // Euro-Werte einer Position: Wert, Kosten, Ergebnis, Kurs- und Währungseffekt (null, wenn Stück, Kurs oder Wechselkurs fehlen)
  function euro(h, x) {
    const cur = currency(h.sym);
    if (!cur || !x || !Number.isFinite(x.last) || !(h.qty > 0)) return null;
    const now = rateOn(cur, null);
    if (!now) return null;
    let costEur = 0, held = 0, dated = true;
    const lots = h.lots && h.lots.length ? h.lots : [{ q: h.qty, p: h.buy, d: h.date, e: h.eb }];
    for (const e of events(lots, h.sells)) {
      if (e.k === "b") { const r = rateOn(cur, e.d) || now; if (!e.d && cur !== "EUR") dated = false; costEur += e.q * (cur !== "EUR" && e.e > 0 ? e.e : e.p / r); held += e.q; }
      else if (held > 0) { const q = Math.min(e.q, held); costEur *= (held - q) / held; held -= q; }
    }
    if (!(held > 0) || !(costEur > 0)) return null;
    const value = h.qty * x.last / now, costLocal = h.qty * h.buy, buyRate = costLocal / costEur;
    const gain = value - costEur, fxEffect = cur === "EUR" || !dated ? 0 : h.qty * x.last * (1 / now - 1 / buyRate);
    return { cur, value, cost: costEur, gain, stock: gain - fxEffect, fx: fxEffect, dated, pct: (value / costEur - 1) * 100 };
  }
  // Durchschnittlicher Kaufpreis je Stück in Euro an einem Tag, jeder Kauf zum Kurs seines Tages; null, wenn dafür ein Kurs oder Datum fehlt
  function avgEurAt(h, until) {
    const cur = currency(h.sym);
    let held = 0, cost = 0;
    for (const e of cur ? events(h.lots, h.sells, until) : []) {
      if (e.k === "b") {
        const r = cur !== "EUR" && !(e.e > 0) ? (e.d ? rateOn(cur, e.d) : null) : 1;
        if (!r) return null;
        cost += e.q * (cur !== "EUR" && e.e > 0 ? e.e : e.p / r); held += e.q;
      } else if (held > 0) { const q = Math.min(e.q, held); cost *= (held - q) / held; held -= q; }
    }
    return held > 0 ? cost / held : null;
  }
  // Abgeschlossener Trade aus dem Journal in Euro. Verkäufe aus dem Depot tragen ihr Ergebnis schon mit (ge: Kauf und Verkauf zum Kurs
  // ihres Tages, so zählt es auch bei der KESt), alle anderen werden zum EZB-Kurs am Verkaufstag umgerechnet. null = Kurs unbekannt.
  const tradeCur = t => (t.cur === "EUR" || t.cur === "USD" ? t.cur : currency(String(t.sym || "")));
  function tradeEur(t) {
    if (Number.isFinite(t.ge)) return t.ge;
    const c = tradeCur(t), r = c ? rateOn(c, String(t.ts || "").slice(0, 10)) : null;
    return r ? (t.out - t.in) * t.qty * (t.dir === "Short" ? -1 : 1) / r : null;
  }
  // Von Hand berichtigte Zahlen: Das genaue Euro-Ergebnis eines Verkaufs aus dem Depot verschiebt sich um den Unterschied. Ohne
  // Wechselkurs fällt es weg, dann rechnet tradeEur zum Kurs am Verkaufstag
  function tradeFix(a, b) {
    if (!Number.isFinite(a.ge)) return b;
    const { ge, ...x } = b, c = tradeCur(a), r = c ? rateOn(c, String(a.ts || "").slice(0, 10)) : null;
    return r ? { ...x, ge: Math.round((a.ge / a.qty + ((b.out - a.out) - (b.in - a.in)) / r) * b.qty * 100) / 100 } : x;
  }
  window.DTD.tradeFix = tradeFix;
  window.DTD.tradeCur = tradeCur;
  window.DTD.tradeEur = tradeEur;
  // Kurs in der Währung der Börse, dahinter der Euro-Kurs, wie ihn Trade Republic und Scalable anzeigen
  const inE = (v, sym) => { const c = currency(sym), r = c && c !== "EUR" ? rateOn(c, null) : null; return r && Number.isFinite(v) ? v / r : null; };
  const both = (v, sym) => { const e = inE(v, sym); return `<b class="num">${price(v)}${cs(sym)}</b>${e !== null ? ` <span class="muted num">≈\u00a0${price(e)}\u00a0€</span>` : ""}`; };
  const eur = (v, sign = false) => (Number.isFinite(v) ? `${sign ? (v < 0 ? "−" : v > 0 ? "+" : "±") : v < 0 ? "−" : ""}${fmt(Math.abs(v), Math.abs(v) >= 1000 ? 0 : 2)} €` : "–");
  let list = read(), stocks = null, firms = null, loading = false, editId = null;
  const open = { exit: new Set(), news: new Set(), chart: new Set(), more: new Set() };
  function read() {
    const raw = store.get(KEY, []);
    return (Array.isArray(raw) ? raw : []).filter(h => h && typeof h.sym === "string" && SYM.test(h.sym) && Number.isFinite(h.buy) && h.buy > 0)
      .map((h, i) => {
        const o = { id: String(h.id || `p${Date.now().toString(36)}${i}`), sym: h.sym, buy: h.buy, qty: Number.isFinite(h.qty) && h.qty > 0 ? h.qty : null,
          date: DAY_RE.test(h.date || "") ? h.date : null, stop: Number.isFinite(h.stop) && h.stop > 0 ? h.stop : null, note: String(h.note || "").slice(0, 200) };
        if (Number.isFinite(h.eb) && h.eb > 0) o.eb = h.eb;
        const lots = cleanTrades(h.lots), sells = cleanTrades(h.sells);
        if (lots.length) { delete o.eb; o.lots = lots; if (sells.length) o.sells = sells; return derive(o); }
        return o;
      });
  }
  // erste Aktion an einer Position ohne Kaufliste: bisherigen Kauf als ersten Eintrag übernehmen
  const withLots = ({ eb, ...h }) => (h.lots && h.lots.length ? h : { ...h, lots: [{ q: h.qty, p: h.buy, d: h.date, t: 0, ...(eb ? { e: eb } : {}) }], sells: [] });
  let trade = null;   // offenes Formular { id, kind: "buy" | "sell" }
  const save = () => store.set(KEY, list);
  const item = sym => (stocks ? stocks.items.find(x => x.sym === sym) : null);
  const profile = sym => (firms && firms.firms ? firms.firms[sym] : null);
  const gone = sym => window.DTD.shared.gone(sym);   // Handel eingestellt: { name, last, asOf } oder null

  // ---------- Regeln ----------
  const avgFrom = (last, d) => (Number.isFinite(last) && Number.isFinite(d) ? last / (1 + d / 100) : null);
  function trend(x) {
    const s50 = avgFrom(x.last, x.d50), s200 = avgFrom(x.last, x.d200);
    if (![x.last, x.atr, s50, s200].every(Number.isFinite) || !(x.atr > 0)) return { kind: "nodata", s50, s200 };
    if (x.d200 > 0 && s50 > s200 && x.mom > 0) return { kind: "up", s50, s200 };
    if (x.d200 < 0 && (s50 < s200 || x.mom < 0)) return { kind: "down", s50, s200 };
    return { kind: "flat", s50, s200 };
  }
  // Risiko: Schwankung, größter Rückgang im Jahr und Beta je 0–3 Punkte, spekulative Firmen +2
  function risk(x, f) {
    const pts = (v, cuts) => (Number.isFinite(v) ? cuts.filter(c => v > c).length : 1);
    const vol = Number.isFinite(x.vol60) ? x.vol60 : x.vol20, spec = Boolean(f && f.role === "spec");
    const p = pts(vol, [25, 40, 60]) + pts(x.mdd, [20, 35, 50]) + pts(x.beta, [0.8, 1.2, 1.6]) + (spec ? 2 : 0);
    const [label, cls, plain] = p <= 2 ? ["Solide", "green", "eher ein sicheres Ding"] : p <= 5 ? ["Mittel", "yellow", "normales Aktienrisiko"] : ["Riskant", "red", "kann schnell viel verlieren"];
    const why = [
      Number.isFinite(vol) ? `schwankt ${fmt(vol, 0)} % im Jahr` : null,
      Number.isFinite(x.mdd) ? `größter Rückgang in 12 Monaten −${fmt(x.mdd, 0)} %` : null,
      Number.isFinite(x.beta) ? `bewegt sich etwa ${fmt(x.beta, 1)}-mal so stark wie der S&P 500` : null,
      spec ? "im Steckbrief als spekulativ eingestuft" : null,
    ].filter(Boolean);
    return { label, cls, plain, why, p };
  }
  // Wann verkaufen – wie bei den Kaufideen: Der Stop vom Kauf (der eigene, sonst 3 Tagesspannen unter dem Kaufpreis) bleibt liegen, und
  // verkauft wird, wenn der Kurs unter der Verkaufslinie schließt. Was höher liegt, kommt zuerst: „stop“, dazu „via“, welche Marke es ist.
  // Fonds je nach Art (data.js, kind): Breite ETFs, Anleihen, Geldmarkt und Gold ohne eigenen Stop sind zum Halten da, der Trend ist dort
  // kein Verkaufsgrund (Vermögen → Forschung). Themen-Fonds folgen den Regeln für Aktien. Gehebelte Fonds und laufend getauschte
  // Terminkontrakte sind nichts zum Halten, egal wie der Kurs steht.
  const NOHOLD = {
    geared: ["gehebelt, nur für einen Tag gebaut", "Dieser Fonds ist gehebelt oder umgekehrt, aber nur für jeweils einen Tag. Über Wochen frisst das Auf und Ab den Wert auf. Ein Beispiel der US-Aufsicht FINRA: Der Index stieg in fünf Monaten um rund 8 %, der dreifach gehebelte Fonds darauf verlor 53 %. Zum Halten ist so etwas nicht gebaut."],
    roll: ["Terminkontrakte, nichts zum Halten", "Der Fonds hält Terminkontrakte und tauscht sie laufend gegen neue. Sind die neuen teurer, kostet jeder Tausch Geld, auch wenn der Preis von Öl oder Gas gleich bleibt. Zum jahrelangen Halten ist so etwas nicht gebaut."],
  };
  function verdict(h, x) {
    const t = trend(x), F = window.DTD.shared, kind = F.kind(x);
    if (F.noHold(x)) return { key: "sell", why: kind, label: "Nichts zum Halten", cls: "red", short: NOHOLD[kind][0], text: NOHOLD[kind][1], line: px(t.s200), stop: h.stop || null, via: h.stop ? "own" : null };
    if (t.kind === "nodata") return null;
    const line = px(t.s200), c = cs(h.sym), at = `200-Tage-Schnitt, ${price(line)}${c}`, under = x.d200 < 0;
    if (F.holds(x) && !h.stop && kind !== "broad") {
      const keep = { key: "hold", label: "Halten", cls: "green", line, stop: null, via: null };
      if (kind === "bond") return { ...keep, text: `Anleihen sind der ruhige Teil des Depots. Halten, solange die Aufteilung zu Ihnen passt.${currency(h.sym) === "USD" ? " Sie laufen hier in Dollar: Der Wechselkurs kann mehr ausmachen als die Zinsen." : ""}` };
      if (kind === "cash") return { ...keep, text: `Geldmarkt ist ein Parkplatz mit Zinsen. Halten, bis Sie das Geld brauchen oder anlegen.${currency(h.sym) === "USD" ? " Er läuft hier in Dollar: Der Wechselkurs kann mehr ausmachen als die Zinsen." : ""}` };
      return under ? { ...keep, key: "etf", text: `Der Kurs liegt unter dem 200-Tage-Schnitt (${price(line)}${c}). Als kleine Beimischung ist das kein Grund zu verkaufen. War es als kurzer Trade gedacht, ist hier der Ausstieg.` }
        : { ...keep, text: "Edelmetalle werfen keine Zinsen oder Dividenden ab, sie sind eine Beimischung. Halten, solange der Anteil klein bleibt." };
    }
    if (kind === "broad" && !h.stop) return under
      ? { key: "etf", label: "Halten", cls: "green", line, stop: null, via: null, text: `Der Kurs liegt unter dem 200-Tage-Schnitt (${price(line)}${c}). Bei einem breiten ETF, den Sie über Jahre halten, ist das kein Grund zu verkaufen. War er als kurzer Trade gedacht, ist hier der Ausstieg.` }
      : { key: "hold", label: "Halten", cls: "green", line, stop: null, via: null, text: "Einen breiten ETF halten Sie einfach weiter – Monat für Monat, auch durch Rückschläge." };
    if (under) {
      const out = { line, stop: h.stop && h.stop < x.last ? h.stop : px(x.last - 3 * x.atr), via: "late" };   // nur für den, der trotzdem hält
      return x.d200 >= -1
        ? { ...out, key: "edge", label: "An der Verkaufslinie", cls: "yellow", text: `Der Kurs liegt hauchdünn unter der Verkaufslinie (${at}). Rutscht er mehr als 1 % darunter, verkaufen.` }
        : { ...out, key: "sell", label: "Verkauf prüfen", cls: "red", short: "unter der Verkaufslinie (200-Tage-Schnitt)", text: `Der Kurs liegt ${fmt(-x.d200, x.d200 > -10 ? 1 : 0)} % unter der Verkaufslinie (${at}). Nach den Regeln der App ist das der Ausstieg.${kind === "theme" ? " Dieser Fonds deckt nur einen Teil des Marktes ab und kann viele Jahre unten bleiben." : ""}` };
    }
    const first = h.stop || px(h.buy - 3 * x.atr), early = first > line && first < x.last, via = !early ? "line" : h.stop ? "own" : "first";
    const until = { line: `bis der Kurs unter der Verkaufslinie schließt (${at})`, own: `bis Ihr Stop bei ${price(first)}${c} greift`, first: `bis der Stop vom Kauf greift (${price(first)}${c}, drei Tagesspannen unter dem Kaufpreis)` }[via];
    const out = { line, stop: early ? first : line, via, cls: "green" }, ext = (x.last - t.s50) / x.atr;
    if (t.kind === "up" && ext > 3 && x.last >= h.buy * 1.2) return { ...out, key: "run", label: "Laufen lassen", text: `Starker Lauf, gerade überhitzt. Nicht nachkaufen, aber halten, ${until}. Ist Ihnen der Weg dorthin zu weit, verkaufen Sie die Hälfte: Das machte die Rückschläge im Test kleiner, kostete aber Rendite.` };
    if (t.kind === "up") return { ...out, key: "hold", label: "Halten", text: `Der Aufwärtstrend ist intakt. Halten, ${until}.` };
    return { ...out, key: "holdstop", label: "Halten, beobachten", cls: "yellow", text: `Der Trend ist unklar, der Kurs liegt aber noch über der Verkaufslinie. Nicht nachkaufen und halten, ${until}.` };
  }
  const MARK = { line: "Verkaufslinie", own: "Ihr Stop", first: "Stop vom Kauf", late: "Stop, falls Sie halten" };
  // Hinweise: Ereignisse (mit Datum, einmal je Tag) und Zustände (melden sich einmal, bis sie vorbei sind)
  function alerts(h, x) {
    const out = [], add = (key, level, text) => out.push({ key: `${h.sym}:${key}`, level, text });
    if (!x && gone(h.sym)) add("gone", "warn", "Wird nicht mehr gehandelt – Verkauf eintragen, wenn dafür Geld oder eine andere Aktie kam.");
    if (!x) return out;
    const v = verdict(h, x), eu = euro(h, x), pl = eu ? eu.pct : (x.last / h.buy - 1) * 100;
    if (x.chg1d <= -5) add(`drop:${x.asOf}`, "high", `Kurs ${sign(x.chg1d)} % am letzten Handelstag – Nachrichten prüfen.`);
    else if (x.chg1d >= 7) add(`jump:${x.asOf}`, "info", `Kurssprung ${sign(x.chg1d)} % am letzten Handelstag – Nachrichten prüfen.`);
    if (v && v.why) add("kind", "warn", v.why === "geared" ? "Gehebelter Fonds, nur für einen Tag gebaut – nichts zum Halten." : "Fonds mit Terminkontrakten – nichts zum Halten.");
    else if (v && v.key === "sell") add("trend", "high", "Unter der Verkaufslinie (200-Tage-Schnitt) – Verkauf prüfen.");
    else if (v && v.key === "edge") add("edge", "warn", "Genau an der Verkaufslinie (200-Tage-Schnitt) – in den nächsten Tagen im Blick behalten.");
    if (h.stop && x.last <= h.stop) add(`stop:${h.stop}`, "high", `Kurs ${price(x.last)}${cs(h.sym)} liegt unter Ihrem Stop ${price(h.stop)}${cs(h.sym)}. Prüfen Sie beim Broker, ob die Position noch offen ist.`);
    else if (h.stop && x.last <= h.stop * 1.03) add(`nearstop:${h.stop}`, "warn", `Kurs nur ${fmt((x.last / h.stop - 1) * 100, 1)} % über Ihrem Stop ${price(h.stop)}.`);
    const earnIn = x.earn && x.earn.date ? Math.round((Date.parse(`${x.earn.date}T12:00:00Z`) - Date.now()) / 864e5) : null;
    if (earnIn !== null && earnIn >= 0 && earnIn <= 7) add(`earn:${x.earn.date}`, "info", `Quartalszahlen am ${dDate(x.earn.date)} – der Kurs kann stark springen.`);
    const total = r => (r ? r.sb + r.b + r.h + r.s + r.ss : 0), buy = r => (total(r) ? (r.sb + r.b) / total(r) : null);
    if (x.rec && x.recPrev && total(x.rec) >= 5 && total(x.recPrev) >= 5 && buy(x.rec) - buy(x.recPrev) <= -0.1) add(`down:${x.rec.period}`, "warn", `Analysten skeptischer: ${fmt((buy(x.rec) - buy(x.recPrev)) * 100, 0)} Punkte weniger Kaufempfehlungen als im Vormonat.`);
    const calm = !h.stop && window.DTD.shared.holds(x);   // zum Halten gedacht: Gewinn und Verlust sind kein Anlass zu handeln
    if (pl <= -20 && !calm) add("loss20", "warn", `Minus ${fmt(-pl, 0)} % seit dem Kauf – Plan prüfen: Gilt der Kaufgrund noch?`);
    if (pl >= 50 && !(x.d200 < 0) && !calm && !(v && v.why)) add("gain50", "info", `Plus ${fmt(pl, 0)} % seit dem Kauf – laufen lassen, solange der Kurs über dem 200-Tage-Schnitt liegt.`);
    if (x.dHi52 >= -0.5) add(`high:${x.asOf}`, "info", "Neues Jahreshoch – für sich allein kein Grund zu verkaufen.");
    return out;
  }
  // Wer die KESt abführt (Stand Dezember 2026, Quellen im Broker-Vergleich, bot.js)
  const KEST = "Trade Republic zieht sie seit April 2025 selbst ab, Scalable Capital seit Oktober 2026 bei neuen Konten. Bei ausländischen Brokern wie eToro gehört sie in die Beilage E1kv.";
  // Ausstiegs-Plan, wenn der Besitzer raus will
  function exitPlan(h, x, v) {
    const a = x.atr, pl = (x.last / h.buy - 1) * 100, amt = h.qty ? (x.last - h.buy) * h.qty : null;
    const dropped = x.chg1d <= -3 || x.ret1m <= -10;
    const best = v && v.key === "sell" ? (dropped ? "bounce" : "now") : "staged";
    const opt = (key, title, body) => `<div class="exit-opt${key === best ? " best" : ""}"><p class="exit-title"><b>${title}</b>${key === best ? ` <span class="light green">Empfehlung</span>` : ""}</p>${body}</div>`;
    const eu = euro(h, x), res = eu ? `${eur(eu.gain, true)} (${pc(eu.pct)})` : `${pc(pl)}${amt !== null ? ` (${money(amt, h.sym)})` : ""}`;
    const n = q => fmt(q, q % 1 ? (q < 1 ? 4 : 2) : 0), at = f => `${both(px(x.last + f * a), h.sym)} (${pc(f * a / x.last * 100)})`;
    return `<div class="exit-plan">
      <p class="small"><b>Ausstiegs-Plan</b> – ${v && v.key === "sell" ? "die Regeln sagen ohnehin: raus." : "die Regeln sagen eigentlich halten; wenn Sie trotzdem raus wollen, am besten gestaffelt."} Kurs vom ${dDate(x.asOf)}: ${price(x.last)}${cs(h.sym)}.</p>
      ${opt("now", "1 · Sofort ganz raus", `<ol class="steps"><li>Beim Broker die Aktie öffnen und <b>${h.qty ? `alle ${n(h.qty)} Stück` : "alles"} verkaufen</b>.</li><li>Ergebnis jetzt etwa ${res}.</li></ol>`)}
      ${opt("staged", "2 · Gestaffelt raus", `<ol class="steps"><li>Die Hälfte jetzt verkaufen${h.qty ? ` (${n(Math.round(h.qty / 2 * 1e4) / 1e4)} Stück)` : ""}.</li><li>Für den Rest eine <b>Stop-Order</b> bei ${at(-2)} und einen <b>Kursalarm</b> bei ${at(2)}. Was zuerst kommt, beendet den Trade.</li></ol>`)}
      ${dropped ? opt("bounce", "3 · Nicht am Tief verkaufen: Erholung abwarten", `<ol class="steps"><li>Nach dem Rückgang (${pc(x.chg1d)} am letzten Tag, ${pc(x.ret1m)} im Monat) nicht in Panik verkaufen.</li><li><b>Kursalarm</b> zum Verkaufen bei ${at(1)} und <b>Stop-Order</b> bei ${at(-1.5)} – so sind Sie in wenigen Tagen draußen, bei einer Erholung zu einem besseren Kurs.</li></ol>`) : ""}
      <p class="hint">Steuer in Österreich: 27,5 % KESt auf Gewinne. ${KEST} Verluste zählen nur gegen Gewinne desselben Kalenderjahres: Ein Verkauf mit Verlust vor dem 31.12. kann Steuern senken. Keine Steuerberatung.</p>
    </div>`;
  }

  // Diagramm: Kurs-Leiter mit Kaufpreis, Stops und Durchschnitten, darunter die Tageskerzen der letzten 12 Monate
  function chartBlock(h, x, v, tv) {
    const t = x ? trend(x) : {};
    const ladder = x && window.DTD.levelLadder ? window.DTD.levelLadder([
      { label: "Kurs jetzt", v: x.last, kind: "now", from: h.buy },
      { label: "Ihr Kauf", v: h.buy, kind: "buy" },
      h.stop ? { label: "Ihr Stop", v: h.stop, kind: "stop" } : v && (v.via === "first" || v.via === "late") ? { label: v.via === "first" ? "Stop vom Kauf" : "Stop, wer hält", v: v.stop, kind: "stop" } : null,
      { label: "50-Tage-Schnitt", v: t.s50, kind: "avg" },
      v && v.via ? { label: "Verkaufslinie (Ø 200)", v: t.s200, kind: "stop" } : { label: "200-Tage-Schnitt", v: t.s200, kind: "avg" },
      { label: "52-Wochen-Hoch", v: x.hi52, kind: "range" },
      { label: "52-Wochen-Tief", v: x.lo52, kind: "range" },
    ], `Wo der Kurs steht · ${window.DTD.shared.priceText(x)}`) : "";
    return `<div class="pf-chart">${ladder}<div class="big-chart" id="pfChart-${esc(h.id)}" data-tv="${esc(tv)}"></div>
      <p class="small muted">Tageskerzen der letzten 12 Monate, live von TradingView. Die 50- und 200-Tage-Linie und Ihre Marken stehen in der Leiste darüber.</p></div>`;
  }

  // ---------- Anzeige ----------
  function card(h) {
    const x = item(h.sym), f = profile(h.sym), P = window.DTD.plan, g = x ? null : gone(h.sym);
    const v = x ? verdict(h, x) : null, r = x ? risk(x, f) : null, A = alerts(h, x);
    const pl = x ? (x.last / h.buy - 1) * 100 : null, amt = x && h.qty ? (x.last - h.buy) * h.qty : null;
    const name = (x && x.name) || (g && g.name) || (f && f.name) || "";
    const tv = (x && x.tv) || (f && f.tv) || h.sym;
    const total = q => (q ? q.sb + q.b + q.h + q.s + q.ss : 0);
    const view = x ? [
      x.rec && total(x.rec) >= 3 ? `Analysten: ${fmt((x.rec.sb + x.rec.b) / total(x.rec) * 100, 0)} % Kauf, ${fmt(x.rec.h / total(x.rec) * 100, 0)} % Halten, ${fmt((x.rec.s + x.rec.ss) / total(x.rec) * 100, 0)} % Verkauf (${total(x.rec)})` : null,
      Number.isFinite(x.momRank) ? `Momentum-Rang ${x.momRank} von 100` : null,
      P && P.get(h.sym).state !== "nodata" ? `Für einen neuen Kauf: ${P.label(P.get(h.sym))[0]}` : null,
      f ? `Zukunftsfirma: ${{ leader: "Marktführer", supplier: "Zulieferer", challenger: "Herausforderer", spec: "spekulativ" }[f.role] || ""}` : null,
    ].filter(Boolean) : [];
    const shown = A.filter(a => !/:(trend|edge|kind|gone)$/.test(a.key));   // steht schon in der Einschätzung
    const e = euro(h, x), own = !!e && e.cur !== "EUR", paidEur = own && (h.lots && h.lots.length ? h.lots.every(l => l.e > 0) : h.eb > 0), inEur = own ? `${price(e.cost / h.qty)}\u00a0€` : "";
    const n = A.filter(a => a.level !== "info").length, qty = h.qty ? `${fmt(h.qty, h.qty % 1 ? 2 : 0)} Stück` : "";
    // Zeile: Name, Einschätzung und heutige Bewegung links, Wert und Ergebnis rechts – alles Weitere erst beim Antippen
    return `<details class="pf-card" data-id="${esc(h.id)}" data-keep="pos-${esc(h.id)}">
      <summary class="pf-row">
        <span class="pf-who"><b>${esc(nameOf(h.sym, name))}</b>${n ? `<i class="pf-n" title="${n} ${n === 1 ? "Hinweis" : "Hinweise"}">${n}<span class="sr-only"> ${n === 1 ? "Hinweis" : "Hinweise"}</span></i>` : ""}<small>${esc(h.sym)}${qty ? ` · ${qty}` : ""}</small></span>
        <span class="pf-state">${v ? `<span class="light ${v.cls}">${v.label}</span>` : g ? `<span class="light yellow">Nicht mehr gehandelt</span>` : `<span class="light">Keine Daten</span>`}</span>
        <span class="pf-day">${x && Number.isFinite(x.chg1d) ? `${dayWord(x.asOf)} ${pc(x.chg1d)}` : ""}</span>
        <span class="pf-worth"><b class="num">${e ? eur(e.value) : x ? price(x.last) : "–"}</b><small class="num">${e ? pc(e.pct) : x ? pc(pl) : "–"}</small></span>
      </summary>
      <div class="pf-body">
      <div class="pf-nums">
        <div><span>${h.lots && h.lots.length > 1 ? "Ø Kauf" : "Kauf"}</span> <span>${paidEur && !e.dated ? `<b class="num">${inEur}</b> <span class="num">≈ ${price(h.buy)}${cs(h.sym)}</span>` : `<b class="num">${price(h.buy)}${cs(h.sym)}</b>`}${qty ? ` · ${qty}` : ""}${h.lots && h.lots.length > 1 ? ` <span class="muted">(${h.lots.length} Käufe)</span>` : ""}</span></div>
        ${own && e.dated ? `<div><span>In Euro bezahlt</span> <span><b class="num">${inEur}</b> <span class="muted">je Stück</span></span></div>` : own && !paidEur ? `<div><span>In Euro</span> <span><b class="num">≈ ${inEur}</b> <span class="muted">zum heutigen Kurs</span></span></div>` : ""}
        <div><span>Jetzt</span> <span>${x ? both(x.last, h.sym) : "–"}</span></div>
        ${x && Number.isFinite(x.chg1d) ? `<div><span>${dayCap(dayWord(x.asOf, true))}</span> <span>${pc(x.chg1d)}${e ? ` <span class="num">(${eur(e.value - e.value * 100 / (100 + x.chg1d), true)})</span>` : ""}</span></div>` : ""}
        <div><span>Ergebnis</span> <span>${e ? `<b class="num ${e.gain < 0 ? "down" : "up"}">${eur(e.gain, true)}</b> <span class="num">(${pc(e.pct)})</span>` : `<b class="num">${x ? pc(pl) : "–"}</b>${amt !== null ? ` <span class="num">${money(amt, h.sym)}</span>` : ""}`}</span></div>
        ${own && e.dated ? `<div class="pf-eur"><span>Davon</span> <span>Kurs <span class="num">${eur(e.stock, true)}</span>, Währung <span class="num">${eur(e.fx, true)}</span></span></div>` : ""}
        ${v && v.stop ? `<div><span>${MARK[v.via]}</span> <span>${both(v.stop, h.sym)} <span class="num">(${pc((v.stop / x.last - 1) * 100)})</span></span></div>` : ""}
        ${r ? `<div><span>Risiko</span> <span class="light ${r.cls}">${r.label}</span></div>` : ""}
      </div>
      ${shown.length ? `<ul class="pf-alerts">${shown.map(a => `<li class="${a.level}">${a.text}</li>`).join("")}</ul>` : ""}
      ${g ? `<p class="small"><b>Letzter Kurs vom ${dDate(g.asOf)}: ${price(g.last)}${cs(h.sym)}.</b> Seither gibt es keinen Handel mehr, meist wegen einer Übernahme oder Pleite. Im Depotwert zählt die Aktie nicht mit. Kam dafür Geld oder eine andere Aktie, tragen Sie den Verkauf ein.</p>
        <div class="btn-row pf-actions"><button type="button" class="btn ghost" data-act="lotsell" aria-expanded="${!!(trade && trade.id === h.id && trade.kind === "sell")}">Verkauf eintragen</button><button type="button" class="btn ghost" data-act="edit">Bearbeiten</button><button type="button" class="btn ghost" data-act="del">Entfernen</button></div>`
        : v ? `<p class="small"><b>Einschätzung:</b> ${v.text}</p>` : `<p class="small muted">Für ${esc(nameOf(h.sym, name))} liegen keine täglichen Kennzahlen vor. Nachrichten und Diagramm gibt es trotzdem.</p>`}
      ${r || f ? `<details class="pf-why" data-keep="why-${esc(h.id)}"><summary>Warum? ${r ? "Risiko, Analysten" : ""}${r && f ? " und " : ""}${f ? "Zukunftsthema" : ""}</summary>
        ${r ? `<p class="small"><b>Wie die Aktie gesehen wird:</b> ${r.label} – ${r.plain}: ${r.why.join(", ")}.${view.length ? ` ${view.join(" · ")}.` : ""}</p>` : ""}
        ${f ? `<p class="small muted"><b>Zukunftsthema:</b> ${esc(f.why)}</p>` : ""}</details>` : ""}
      ${h.note ? `<p class="small muted">Notiz: ${esc(h.note)}</p>` : ""}
      ${g ? "" : (() => {
        // die häufigen Knöpfe sichtbar, der Rest hinter „Mehr …“ – weniger auf einmal
        const more = open.more.has(h.id) || !!(trade && trade.id === h.id);
        return `<div class="btn-row pf-actions">
        <button type="button" class="btn ghost" data-open="${esc(h.sym)}">Zur Aktie</button>
        ${x ? `<button type="button" class="btn ghost" data-act="exit" aria-expanded="${open.exit.has(h.id)}">Ich will raus – Plan</button>` : ""}
        <button type="button" class="btn ghost" data-act="chart" aria-expanded="${open.chart.has(h.id)}">Diagramm</button>
        <button type="button" class="btn ghost" data-act="news" aria-expanded="${open.news.has(h.id)}">Nachrichten</button>
        <button type="button" class="btn ghost pf-more-btn" data-act="more" aria-expanded="${more}">${more ? "Weniger" : "Mehr …"}</button>
      </div>${more ? `<div class="btn-row pf-actions pf-more">
        <button type="button" class="btn ghost" data-act="lotbuy" aria-expanded="${!!(trade && trade.id === h.id && trade.kind === "buy")}">Nachkauf eintragen</button>
        <button type="button" class="btn ghost" data-act="lotsell" aria-expanded="${!!(trade && trade.id === h.id && trade.kind === "sell")}">Verkauf eintragen</button>
        <button type="button" class="btn ghost" data-act="edit">Bearbeiten</button>
        <a class="btn ghost" href="https://www.tradingview.com/symbols/${encodeURIComponent(tv.replace(":", "-"))}/" target="_blank" rel="noopener noreferrer">Kurs live ↗</a>
        <button type="button" class="btn ghost" data-act="del">Entfernen</button>
      </div>` : ""}`;
      })()}
      ${trade && trade.id === h.id ? tradeForm(h, x) : ""}
      ${h.lots && (h.lots.length > 1 || (h.sells && h.sells.length)) ? tradeLog(h) : ""}
      ${open.chart.has(h.id) ? chartBlock(h, x, v, tv) : ""}
      ${x && open.exit.has(h.id) ? exitPlan(h, x, v) : ""}
      ${open.news.has(h.id) ? `<div class="pf-news-list" data-news-fill="${esc(h.sym)}"></div><div class="pf-news" id="pfNews-${esc(h.id)}" data-tv="${esc(tv)}"></div>
        <p class="small muted">Mehr: <a href="https://www.tradingview.com/symbols/${encodeURIComponent(tv.replace(":", "-"))}/news/" target="_blank" rel="noopener noreferrer">alle Nachrichten bei TradingView ↗</a> · <a href="https://news.google.com/search?q=${encodeURIComponent(`${name || h.sym} Aktie`)}&hl=de&gl=AT&ceid=AT:de" target="_blank" rel="noopener noreferrer">deutsche Nachrichten bei Google News ↗</a></p>` : ""}
      </div>
    </details>`;
  }
  function tradeForm(h, x) {
    const sell = trade.kind === "sell", today = new Date().toISOString().slice(0, 10);
    if (!(h.qty > 0)) return `<p class="small pf-trade-note">Für ${sell ? "einen Verkauf" : "einen Nachkauf"} braucht die Position eine Stückzahl – bitte zuerst über „Bearbeiten“ eintragen.</p>`;
    return `<form class="pf-trade calc" data-id="${esc(h.id)}" data-kind="${trade.kind}" autocomplete="off">
      <label>${sell ? "Verkaufte Stück" : "Gekaufte Stück"}<input name="q" inputmode="decimal" required placeholder="${sell ? `höchstens ${fmt(h.qty, h.qty % 1 ? 2 : 0)}` : "z. B. 5"}"></label>
      <label>${sell ? "Verkaufspreis" : "Kaufpreis"} je Stück<span class="with-cur"><input name="p" inputmode="decimal" required ${preset(h.sym, lastCur(), x ? px(x.last) : (gone(h.sym) || {}).last || null)}>${curSelect('name="c"', h.sym, lastCur())}</span></label>
      <label>Datum<input name="d" type="date" value="${today}" max="${today}"></label>
      ${sell ? `<label>Warum? (freiwillig)<select name="w"><option value="">–</option>${Object.entries(window.DTD.journalList.WHY).map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></label>` : ""}
      <div class="btn-row wide"><button type="submit">${sell ? "Verkauf speichern" : "Nachkauf speichern"}</button><button type="button" class="btn ghost" data-act="tradecancel">Abbrechen</button></div>
      <p class="hint">${sell ? "Der Gewinn oder Verlust zum Durchschnittspreis kommt ins Trade-Journal und damit in den Steuer-Schätzer. Verkaufen Sie alle Stück, verschwindet die Position aus der Liste." : "Der Kaufpreis der Position wird zum gleitenden Durchschnitt – so rechnet auch die österreichische Kapitalertragsteuer."}</p>
    </form>`;
  }
  function tradeLog(h) {
    const ev = [...h.lots.map(l => ({ ...l, k: "Kauf" })), ...(h.sells || []).map(s => ({ ...s, k: "Verkauf" }))].sort((a, b) => ((a.d || "") < (b.d || "") ? -1 : (a.d || "") > (b.d || "") ? 1 : (a.t || 0) - (b.t || 0)));
    return `<details class="more pf-log" data-keep="log-${esc(h.id)}"><summary>Käufe und Verkäufe (${ev.length})</summary><ul class="checklist small">${ev.map(e => `<li>${e.d ? dDate(e.d) : "ohne Datum"}: <b>${e.k}</b> ${fmt(e.q, e.q % 1 ? 2 : 0)} Stück zu ${price(e.p)}${cs(h.sym)}${e.e ? ` <span class="muted">(${price(e.e)}\u00a0€)</span>` : ""}${DEPOT[e.s] ? ` <span class="muted">· ${DEPOT[e.s]}</span>` : ""}</li>`).join("")}</ul></details>`;
  }
  // Preise von Hand: Trade Republic und Scalable rechnen in Euro ab, die Kurse hier laufen in der Währung der Börse. Die Wahl
  // € oder $ steht am Preisfeld und gilt auch für den Stop. Umgerechnet wird zum EZB-Kurs am Kauftag; der Euro-Preis bleibt gemerkt.
  const CUR_KEY = "dtd-pf-cur";
  const lastCur = () => { const c = store.get(CUR_KEY, null); return c === "EUR" || c === "own" ? c : list.some(h => (h.lots || []).some(l => l.s === "tr" || l.s === "sc")) ? "EUR" : "own"; };
  const ownSign = sym => { const c = currency(sym); return SIGN[c] || c || "Kurs"; };
  function curSelect(attr, sym, cur) {
    const same = sym && currency(sym) === "EUR", sel = same || cur === "EUR";
    return `<select ${attr} class="cur-pick" data-want="${cur}" aria-label="Währung der Preise"${same ? " disabled" : ""}><option value="EUR"${sel ? " selected" : ""}>€</option><option value="own"${sel ? "" : " selected"}>${esc(sym && !same ? ownSign(sym) : "$")}</option></select>`;
  }
  // Vorausgefüllter Preis in beiden Währungen: Beim Umschalten wechselt nur, was noch niemand geändert hat
  const de = v => (Number.isFinite(v) && v > 0 ? String(px(v)).replace(".", ",") : "");
  function preset(sym, cur, own, known = null, day = "") {
    const e = currency(sym) === "EUR" ? null : known || inE(own, sym);
    return `value="${de(cur === "EUR" && e ? e : own)}" data-sym="${esc(sym)}" data-own="${de(own)}" data-own-n="${Number.isFinite(own) ? own : ""}" data-eur="${de(e)}" data-eur-n="${known || ""}" data-day="${esc(day)}"`;
  }
  // Eingabe → { p: Preis in Kurswährung, e: Euro-Preis }; unveränderte Vorgaben behalten ihren genauen Wert
  function readPrice(el, sym, cur, day) {
    const v = num(el.value), own = currency(sym), d = el.dataset, asE = cur === "EUR" && own !== "EUR";
    if (!(v > 0)) return null;
    if (d.sym === sym && Number(d.ownN) > 0 && el.value === (asE ? d.eur : d.own) && (d.day || "") === (day || "")) return { p: Number(d.ownN), e: asE && Number(d.eurN) > 0 ? Number(d.eurN) : null };
    if (!asE) return { p: v, e: null };
    const r = own ? rateOn(own, day) || rateOn(own, null) : null;
    return r ? { p: Math.round(v * r * 1e4) / 1e4, e: v } : { err: own ? "Der Wechselkurs ist noch nicht geladen – bitte gleich noch einmal speichern oder den Preis in der Kurswährung eintragen." : "Für diese Börse ist die Währung nicht eindeutig – bitte den Preis in der Kurswährung eintragen." };
  }
  const needFx = (sym, cur) => cur === "EUR" && currency(sym) !== "EUR" && !fxData() && window.DTD.shared;
  document.addEventListener("change", e => {
    const c = e.target.closest && e.target.closest(".cur-pick");
    if (!c) return;
    c.dataset.want = c.value;
    c.closest("form").querySelectorAll("input[data-own]").forEach(i => { const d = i.dataset; if (i.value === (c.value === "EUR" ? d.own : d.eur) && d.own && d.eur) i.value = c.value === "EUR" ? d.eur : d.own; });
  });
  // Kürzel geändert: Aktien in Euro brauchen keine Wahl, sonst steht die Währung der Börse zur Auswahl
  function syncCur(from = "pfSym", to = "pfCur") {
    const s = $(from), c = $(to);
    if (!s || !c) return;
    const sym = s.value.trim().toUpperCase(), same = SYM.test(sym) && currency(sym) === "EUR";
    c.disabled = same; c.value = same ? "EUR" : c.dataset.want === "EUR" ? "EUR" : "own";
    c.options[1].textContent = SYM.test(sym) && !same ? ownSign(sym) : "$";
  }
  document.addEventListener("input", e => { if (e.target.id === "pfSym") syncCur(); else if (e.target.id === "alSym") syncCur("alSym", "alCur"); });
  // auch für das Feld der Kursalarme (tools.js) und Mia (assistant.js)
  window.DTD.pfCur = { last: lastCur, select: curSelect, sync: syncCur, wish: c => wishCur(c), read: readPrice, needFx, save: c => store.set(CUR_KEY, c) };
  function formCard() {
    const h = editId ? list.find(x => x.id === editId) : null;
    const eb = h ? (h.lots && h.lots.length === 1 ? h.lots[0].e : h.eb) || null : null, fc = h ? (eb ? "EUR" : "own") : lastCur();
    const v = (k, d = "") => (h && h[k] !== null && h[k] !== undefined ? esc(String(h[k]).replace(".", ",")) : d);
    return `<article class="card" data-section="Eintragen"${list.length && !h ? ' data-fold="pfForm"' : ""}>
      <div class="card-head"><h2 class="card-title">${h ? `${esc(h.sym)} bearbeiten` : "Aktie eintragen"}</h2>${h ? "" : `<span class="muted small">von Hand</span>`}</div>
      <form id="pfForm" class="calc" autocomplete="off" data-key="${h ? esc(h.id) : "neu"}">
        <label>Name oder Kürzel<input id="pfSym" required placeholder="z. B. Nvidia" value="${h ? esc(h.sym) : ""}" style="text-transform:uppercase"></label>
        <label>Kaufpreis je Stück<span class="with-cur"><input id="pfBuy" inputmode="decimal" required placeholder="wie beim Broker" ${h ? preset(h.sym, fc, h.buy, eb, h.date || "") : ""}${h && h.lots && h.lots.length > 1 ? " readonly" : ""}>${curSelect('id="pfCur"', h ? h.sym : "", fc)}</span></label>
        <label>Stück (freiwillig)<input id="pfQty" inputmode="decimal" placeholder="für Gewinn in Geld" value="${v("qty")}"${h && h.lots && h.lots.length > 1 ? " readonly" : ""}></label>
        ${h && h.lots && h.lots.length > 1 ? `<p class="small muted wide">Kaufpreis und Stück ergeben sich aus ${h.lots.length} Käufen – ändern über „Nachkauf eintragen“ und „Verkauf eintragen“.</p>` : ""}
        <label>Kaufdatum (freiwillig)<input id="pfDate" type="date" value="${h && h.date ? h.date : ""}"></label>
        <label>Stop beim Broker (freiwillig)<input id="pfStop" inputmode="decimal" placeholder="dann warnt die App" ${h && h.stop ? preset(h.sym, fc, h.stop) : ""}></label>
        <label>Notiz (freiwillig)<input id="pfNote" maxlength="200" placeholder="z. B. warum gekauft" value="${h ? esc(h.note) : ""}"></label>
        <div class="btn-row wide"><button type="submit">${h ? "Speichern" : "Hinzufügen"}</button>${h ? `<button type="button" class="btn ghost" data-act="cancel">Abbrechen</button>` : ""}</div>
      </form>
      <p class="hint">€ oder $ gilt für Kaufpreis und Stop. Mit Kaufdatum rechnet die App zum EZB-Kurs dieses Tages um. Ihre Liste bleibt nur in diesem Browser; für ein zweites Gerät gibt es die <a href="#pfBackup">Sicherung</a>.</p>
    </article>`;
  }
  function summaryCard(rows) {
    const withData = rows.filter(r => r.x);
    const pls = withData.map(r => (r.x.last / r.h.buy - 1) * 100);
    const avg = pls.length ? pls.reduce((s, v) => s + v, 0) / pls.length : null;
    const count = cls => withData.filter(r => risk(r.x, profile(r.h.sym)).label === cls).length;
    const sells = withData.filter(r => (verdict(r.h, r.x) || {}).key === "sell").length;
    const hints = rows.flatMap(r => alerts(r.h, r.x)).filter(a => a.level !== "info").length;   // gleiche Zahl wie im Menü
    const kpi = (lbl, val) => `<div class="kpi"><div class="lbl">${lbl}</div><div class="val">${val}</div></div>`;
    const t = stocks ? new Date(stocks.updated).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" }) : null;
    const E = withData.map(r => euro(r.h, r.x)).filter(Boolean);   // in Euro: nur Positionen mit Stückzahl und bekannter Währung
    const needFx = withData.some(r => currency(r.h.sym) && currency(r.h.sym) !== "EUR");
    const sum = k => E.reduce((a, e) => a + e[k], 0);
    const missing = withData.length - E.length;
    const fxLine = E.length ? `<p class="small">Ergebnis ${eur(sum("gain"), true)} = Kurs ${eur(sum("stock"), true)} + Währung ${eur(sum("fx"), true)}${missing ? ` · ${missing} ${missing === 1 ? "Position" : "Positionen"} ohne Stückzahl oder Währung nicht enthalten` : ""}${E.some(e => !e.dated) ? " · ohne Kaufdatum kein Währungseffekt" : ""}. <span class="muted">EZB-Referenzkurse${fxData() ? ` vom ${dDate(fxData().last)}` : ""}.</span></p>` : needFx && !fxData() ? `<p class="muted small">Euro-Werte erscheinen, sobald die EZB-Kurse geladen sind.</p>` : "";
    return `<article class="card brief" data-section="Überblick">
      <div class="card-head"><h2 class="card-title">Überblick</h2><span class="muted small">${t ? `Kurse vom ${t} Uhr` : "Kurse werden geladen …"}</span></div>
      ${totalHead(withData)}
      <div class="stats">${kpi("Aktien", rows.length)}${kpi("Verkauf prüfen", `<span class="${sells ? "down" : ""}">${sells}</span>`)}${kpi("Hinweise", hints)}</div>
      <details class="more" data-keep="pf-sum"><summary>Kurs, Währung und Risiko-Mischung</summary>
        ${fxLine}
        <p class="small">Risiko-Mischung: <b>${count("Solide")}</b> solide, <b>${count("Mittel")}</b> mittel, <b>${count("Riskant")}</b> riskant${withData.length < rows.length ? ` · ${rows.length - withData.length} ohne Kennzahlen` : ""}.${E.length ? ` Ø Ergebnis je Aktie ${pc(avg)}.` : ""} ${count("Riskant") > withData.length / 2 && withData.length >= 2 ? "Mehr als die Hälfte ist riskant – ein Rückschlag trifft dann das ganze Depot." : ""}</p>
      </details>
    </article>`;
  }
  // Kopf der Depot-Karte (Seite „Depot“ und Startseite): Depotwert groß, darunter Ergebnis seit Kauf und die letzte Tagesbewegung;
  // ohne Stückzahlen das mittlere Ergebnis
  const dayCap = w => (w === "heute" ? "Heute" : w === "gestern" ? "Gestern" : w && w !== "zuletzt" ? `Am ${w}` : "Letzter Handelstag");
  function totalHead(withData) {
    const E = withData.map(r => euro(r.h, r.x)).filter(Boolean), sum = k => E.reduce((a, e) => a + e[k], 0), tone = v => (v < 0 ? "down" : "up");
    if (!E.length) return `<div class="pf-total"><span>Ø Ergebnis je Aktie</span> <b class="num">${withData.length ? pc(withData.reduce((a, r) => a + (r.x.last / r.h.buy - 1) * 100, 0) / withData.length) : "–"}</b></div>`;
    const D = dayMove(withData), day = D && dayCap(D.word);
    return `<div class="pf-total"><span>Depotwert in Euro</span> <b class="num">${eur(sum("value"))}</b>
        <p>Ergebnis in Euro <b class="num ${tone(sum("gain"))}">${eur(sum("gain"), true)}</b> (${pc(sum("gain") / sum("cost") * 100)})${D ? `<br>${day} <b class="num ${tone(D.eur)}">${eur(D.eur, true)}</b> (${pc(D.pct)})` : ""}</p></div>`;
  }
  // Bewegung des letzten Handelstags in Euro (Kurs, ohne Wechselkurs des Tages); word: „heute“, „gestern“, Wochentag oder null bei gemischten Tagen
  function dayMove(rows) {
    const l = rows.map(r => ({ e: euro(r.h, r.x), d: r.x.chg1d, w: dayWord(r.x.asOf, true) })).filter(o => o.e && Number.isFinite(o.d) && o.d > -100);
    if (!l.length) return null;
    const now = l.reduce((a, o) => a + o.e.value, 0), before = l.reduce((a, o) => a + o.e.value * 100 / (100 + o.d), 0);
    return { eur: now - before, pct: (now / before - 1) * 100, word: l.every(o => o.w === l[0].w) ? l[0].w : null };
  }
  // Aufteilung nach Branche, Region, Währung und Risiko, Klumpen und Depot-Note – gewichtet mit dem Wert in Euro
  // Bei Fonds sagt die Börse nichts darüber, wo das Geld steckt: dort entscheidet der Name
  const FUND_REGION = [[/commodit|carbon/i, "Rohstoffe und Gold"], [/bitcoin|ether|crypto|krypto/i, "Krypto"], [/ex[- ]?u\.?s|international|developed market|eafe/i, "Welt ohne USA"], [/emerging/i, "Schwellenländer"], [/ftse 100\b/i, "Großbritannien"],
    [/s&p ?\d|nasdaq|\busa?\b|u\.s\.|russell|dow jones|treasury|\$/i, "USA"], [/europ|stoxx|german|\bdax\b|eurozone|\beur\b|austria/i, "Europa"], [/china|japan|korea|india|asia|taiwan|hong kong/i, "Asien-Pazifik"],
    [/brazil|argentin|latin|mexico/i, "Lateinamerika"], [/world|acwi|global|all[- ]country|\baoa\b/i, "Welt"]];
  const fundRegion = x => {
    if (window.DTD.shared.kind(x) === "gold" || (window.DTD.shared.kind(x) === "roll" && !/VIX/.test(x.name || ""))) return "Rohstoffe und Gold";
    const m = FUND_REGION.find(([re]) => re.test(`${x.name || ""} ${x.sym}`));
    return m ? m[1] : window.DTD.shared.usFund(x) ? "USA" : "Welt";
  };
  const REGION = (sym, x) => { if (x && x.type === "ETF") return fundRegion(x); const m = /\.([A-Z]+)$/.exec(sym); if (!m || m[1] === "US") return "USA"; return ["HK", "T", "KS", "KQ", "SS", "SZ", "TW", "SI", "AX"].includes(m[1]) ? "Asien-Pazifik" : m[1] === "L" ? "Großbritannien" : "Europa"; };
  /** Anteile der Positionen: nach Wert in Euro, sonst nach Wert in einer gemeinsamen Währung, sonst zählt jede Aktie gleich. */
  function weigh(rows) {
    const R = rows.filter(r => r.x), E = R.map(r => euro(r.h, r.x)), cur = new Set(R.map(r => currency(r.h.sym) || "?"));
    const how = E.every(e => e && e.value > 0) ? "eur" : cur.size === 1 && R.every(r => r.h.qty > 0) ? "own" : "count";
    const w = new Map(R.map((r, i) => [r.h, how === "eur" ? E[i].value : how === "own" ? r.h.qty * r.x.last : 1])), tot = [...w.values()].reduce((a, v) => a + v, 0);
    return { R, how, tot, share: r => w.get(r.h) / tot * 100, avg(get) { let s = 0, n = 0; for (const r of R) { const v = get(r); if (Number.isFinite(v)) { s += v * w.get(r.h); n += w.get(r.h); } } return n ? s / n : null; } };
  }
  function mixCard(rows) {
    const { R, how, share, avg } = weigh(rows);
    if (R.length < 2) return "";
    const S = window.DTD.shared, F = sym => S.fund(sym) || {};
    // Fonds sind keine Branche: eigene Gruppen. Für Aktien außerhalb der USA fehlen Branchendaten – beides zählt nicht als Klumpen.
    const FUND_GROUP = { broad: "Breiter ETF", bond: "Anleihen und Geldmarkt", cash: "Anleihen und Geldmarkt", gold: "Edelmetalle", theme: "Themen-Fonds", geared: "Hebel und Terminkontrakte", roll: "Hebel und Terminkontrakte" };
    const NOIND = "außerhalb USA (keine Branchendaten)", NEUTRAL = new Set([NOIND, "unbekannt", ...Object.values(FUND_GROUP)]);
    const groupBy = key => { const m = new Map(); for (const r of R) { const k = key(r); m.set(k, (m.get(k) || 0) + share(r)); } return [...m.entries()].sort((a, b) => b[1] - a[1]); };
    const dims = [
      ["Branche", groupBy(r => FUND_GROUP[S.kind(r.x)] || (F(r.h.sym).ind && indName(F(r.h.sym).ind)) || (r.h.sym.includes(".") ? NOIND : "unbekannt"))],
      ["Region", groupBy(r => REGION(r.h.sym, r.x))],
      ["Handelswährung", groupBy(r => currency(r.h.sym) || "Pence/Dollar (London)")],
      ["Risiko", groupBy(r => risk(r.x, profile(r.h.sym)).label)],
    ];
    const sorted = [...R].sort((a, b) => share(b) - share(a)), big = sorted[0], lump = sorted.find(r => !S.isLong(r.x));   // ein breiter ETF ist kein Klumpen
    const ind = dims[0][1].filter(([k]) => !NEUTRAL.has(k)), blind = (dims[0][1].find(([k]) => k === NOIND) || [0, 0])[1];
    const warn = [];
    if (lump && share(lump) > 25) warn.push(`Größte Position: <b>${esc(nameOf(lump.h.sym, lump.x.name))}</b> mit ${fmt(share(lump), 0)} % – über 25 % in einer ${lump.x.type === "ETF" ? "Position" : "Aktie"} ist ein Klumpenrisiko.`);
    if (ind[0] && ind[0][1] > 40 && R.length >= 3) warn.push(`${fmt(ind[0][1], 0)} % in einer Branche (${esc(ind[0][0])}) – ein Rückschlag dort trifft das ganze Depot.`);
    const risky = (dims[3][1].find(([k]) => k === "Riskant") || [0, 0])[1];
    if (risky > 50) warn.push(`${fmt(risky, 0)} % riskante Aktien – mehr als die Hälfte schwankt stark.`);
    const weak = R.filter(r => { const fsd = window.DTD.finStrength && window.DTD.finStrength(r.h.sym); return fsd && fsd.light === "red"; }).map(r => nameOf(r.h.sym, r.x.name));
    if (weak.length) warn.push(`Schwache Finanzkraft (rote Ampel): <b>${weak.map(esc).join(", ")}</b> – Bilanz auf der Seite der Aktie prüfen.`);
    if ((dims[1][1][0] || [])[1] > 99.9 && dims[1][1][0][0] === "USA") warn.push("Alles in US-Aktien: Fällt der Dollar gegen den Euro, sinkt der Wert in Euro – auch wenn die Kurse gleich bleiben.");
    const note = avg(r => { const sc = window.DTD.score && window.DTD.score(r.h.sym); return sc ? sc.note : null; });
    const row = ([k, v]) => `<div class="mix-row"><span class="mix-k">${esc(k)}</span><span class="mix-bar"><i style="width:${Math.max(2, v).toFixed(1)}%"></i></span><b class="num">${fmt(v, 0)} %</b></div>`;
    return `<article class="card" id="pfMix" data-section="Aufteilung" data-fold="pfMix">
      <div class="card-head"><h2 class="card-title">Aufteilung</h2><span class="muted small">${[Number.isFinite(note) ? `Note ${fmt(note, 0)}` : "", warn.length ? `<span class="warn-t">${warn.length} ${warn.length === 1 ? "Hinweis" : "Hinweise"}</span>` : ""].filter(Boolean).join(", ") || `größte Position ${fmt(share(big), 0)}\u00a0%`}</span></div>
      <div class="stats">${kpi("Depot-Note", Number.isFinite(note) ? `<span class="${window.DTD.scoreTone(note)}">${fmt(note, 0)}</span>` : "–")}${kpi("Branchen", ind.length || "–")}${kpi("Größte Position", `${fmt(share(big), 0)} %`)}</div>
      ${warn.length ? `<ul class="checklist mix-warn">${warn.map(t => `<li>${t}</li>`).join("")}</ul>` : `<p class="small up" style="margin-top:10px">${blind > 20 ? "Keine Aktie über 25 %." : "Gut gestreut: keine Aktie über 25 %, keine Branche über 40 %."}</p>`}
      <div class="mix-grid">${dims.map(([t, l]) => `<div><h3 class="swing-h3">${t}</h3>${l.slice(0, 6).map(row).join("")}${l.length > 6 ? `<p class="muted small">+ ${l.length - 6} weitere</p>` : ""}</div>`).join("")}</div>
      <p class="hint">${blind > 20 ? `Für Aktien außerhalb der USA fehlen Branchendaten, ${fmt(blind, 0)}${"\u00a0"}% bleiben deshalb ohne Branche. ` : ""}Anteile ${how === "eur" ? "nach aktuellem Wert in Euro" : how === "own" ? "nach aktuellem Wert" : "nach Anzahl der Positionen (irgendwo fehlt Stückzahl oder Währung)"}. Depot-Note = Gesamtnote der Aktien, gewichtet. Faustregeln für Privatanleger: keine Einzelaktie über 20–25 %, mindestens 5 Branchen.</p>
    </article>`;
  }
  // Depot-Risiko mit dem Rechenmodell (modell.js). Fehlt es, bleibt die grobe Schätzung aus dem Beta der letzten 12 Monate:
  // ohne Beta zählt 1, begrenzt auf 0 bis 3.
  function volCard(rows) {
    const M = window.DTD.model, card = M ? M.depotCard() : "";
    if (card) return card;
    const { R, how, tot, share } = weigh(rows);
    if (!R.length) return "";
    const betaOf = r => (Number.isFinite(r.x.beta) ? Math.max(0, Math.min(3, r.x.beta)) : 1), b = R.reduce((s, r) => s + share(r) / 100 * betaOf(r), 0);
    const hit = R.map(r => ({ r, c: share(r) / 100 * betaOf(r) * 20 })).sort((x, y) => y.c - x.c)[0];
    return `<article class="card" id="pfVol" data-section="Depot-Risiko" data-fold="pfVol">
      <div class="card-head"><h2 class="card-title">Depot-Risiko</h2><span class="muted small">Beta ${fmt(b, 1)}</span></div>
      <div class="pf-total"><span>Wenn der Markt um 20\u00a0% fällt</span><b class="num down">${fmt(b * -20, 0)}\u00a0%</b>
        <p>${how === "eur" ? `Das wären etwa ${eur(tot * b * -0.2, true)}. ` : ""}Am stärksten trifft es ${esc(nameOf(hit.r.h.sym, hit.r.x.name))} mit ${fmt(hit.c, 1)} Punkten.</p></div>
      <p class="hint">Grobe Schätzung aus dem Beta der letzten 12 Monate zum S&amp;P 500. In echten Krisen laufen Aktien stärker im Gleichschritt – rechnen Sie mit mehr. Die genaue Rechnung mit allen Zusammenhängen kommt, sobald ihre Daten geladen sind.</p>
    </article>`;
  }
  // ---------- Meldungen aufs Handy über ntfy ----------
  // Kanalname (wirkt wie ein Passwort) und Push-Liste entstehen hier im Browser; der Besitzer trägt beides als GitHub-Secret ein
  // (NTFY_TOPIC, PUSH_WATCH). Die Seite schickt selbst nichts – die Meldungen kommen aus den GitHub-Abläufen (scripts/notify.mjs).
  let pushText = "";   // ohne Zwischenablage: Liste im Feld zum Markieren, bleibt auch beim Neuzeichnen stehen
  const PUSH_SYM = /^[A-Z0-9][A-Z0-9.\-_]{0,19}$/, NTFY_KEY = "dtd-ntfy-topic", PUSH_COPIED = "dtd-push-copied";
  const REPO_URL = "https://github.com/shg9d54y9j-langw/Anna-test";
  function pushList() {
    const uniq = l => [...new Set((Array.isArray(l) ? l : []).filter(v => typeof v === "string" && PUSH_SYM.test(v)))];
    const d = uniq(list.map(h => h.sym)), w = uniq(store.get("dtd-watch", [])).filter(v => !d.includes(v));
    const al = store.get("dtd-alarms", []);
    const a = (Array.isArray(al) ? al : []).filter(x => x && PUSH_SYM.test(x.sym) && Number.isFinite(x.price) && x.price > 0 && (x.dir === "up" || x.dir === "down")).map(x => [x.sym, x.dir === "up" ? ">" : "<", x.price]);
    const st = {};
    for (const h of list) if (PUSH_SYM.test(h.sym) && Number.isFinite(h.stop) && h.stop > 0) st[h.sym] = h.stop;
    return JSON.stringify({ v: 1, d, w, a, s: st, ...(store.get("dtd-push-brief", false) === true ? { b: 1 } : {}) });
  }
  // 22 Zeichen aus 64 möglichen (gleich verteilt) – rund 132 Bit Zufall, nicht zu erraten
  const newTopic = () => { const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"; return `rojko-${[...crypto.getRandomValues(new Uint8Array(22))].map(b => abc[b % 64]).join("")}`; };
  let pushOpen = false;
  document.addEventListener("toggle", e => { if (e.target && e.target.id === "pfPushSetup") pushOpen = e.target.open; }, true);
  // ---------- Verlust bis zum Ausstieg: was passiert, wenn alle Marken greifen? ----------
  // Je Position zählt der eigene Stop, sonst die Marke der Regeln (Verkaufslinie oder Stop vom Kauf, siehe verdict). Verlust = Stück ×
  // Abstand, in Euro zum aktuellen EZB-Kurs, Summe in % des Depotwerts. Je Aktie ein Vorschlag nach dem Risikobudget: höchstens so
  // viele Stück, dass die Marke nicht mehr als das Budget kostet – oder wo der Stop dafür liegen müsste.
  const BUDGETS = [0.5, 1, 2, 3];
  const budget = () => { const b = store.get("dtd-risk-budget", 1); return BUDGETS.includes(b) ? b : 1; };
  function toExit(rows) {
    const R = rows.filter(r => r.x && Number.isFinite(r.x.last)).map(r => {
      const e = euro(r.h, r.x), cur = currency(r.h.sym), now = cur ? rateOn(cur, null) : null, v = verdict(r.h, r.x), own = r.h.stop || null;
      const out = own || (v && v.via !== "late" ? v.stop : null);   // schon unter der Verkaufslinie: dort ist jetzt der Ausstieg
      const loss = e && out && now && out < r.x.last ? r.h.qty * (out - r.x.last) / now : null;   // negativ = Verlust in Euro
      return { ...r, e, now, v, own, out, via: own ? "own" : v && v.via, dist: out ? (out / r.x.last - 1) * 100 : null, loss };
    });
    const total = R.reduce((a, r) => a + (r.e ? r.e.value : 0), 0), hit = R.filter(r => Number.isFinite(r.loss)).sort((a, c) => a.loss - c.loss);
    const sum = hit.length ? hit.reduce((a, r) => a + r.loss, 0) : null;
    return { R, total, sum, pct: total > 0 && sum !== null ? -sum / total * 100 : null, n: hit.length, worst: hit[0] || null };
  }
  function riskCard(rows) {
    const { R, total, sum, pct, worst } = toExit(rows);
    if (!R.length) return "";
    const b = budget(), limit = total * b / 100;
    const share = v => (total > 0 && Number.isFinite(v) ? -v / total * 100 : null);
    const tooBig = r => Number.isFinite(r.loss) && total > 0 && -r.loss > limit * 1.0001, big = R.filter(tooBig).length;
    const advice = r => {
      if (r.own && r.own >= r.x.last) return `<span class="warn-t">Stop über dem Kurs</span> – beim Broker prüfen, ob die Position noch offen ist`;
      if (!r.own && r.v && r.v.via === "late") return `<span class="warn-t">${r.v.key === "sell" ? "Unter" : "An"} der Verkaufslinie</span>${r.v.key === "sell" ? " – Verkauf prüfen" : ""}`;
      if (!r.out) return `<span class="muted">${r.v && r.v.why ? `<span class="warn-t">Nichts zum Halten</span>` : window.DTD.shared.holds(r.x) ? "Zum Halten – kein Ausstieg nötig" : "Zu wenig Kursdaten"}</span>`;
      if (!Number.isFinite(r.loss) || !(total > 0)) return `<span class="muted">Stück und Euro-Kurs nötig</span>`;
      if (!tooBig(r)) return `<span class="up">passt</span> zum Budget`;
      const perShare = (r.x.last - r.out) / r.now, maxQty = Math.floor(limit / perShare * 100) / 100;
      const fitStop = r.x.last - limit * r.now / r.h.qty;
      return `<span class="warn-t">zu groß</span> – höchstens <b class="num">${fmt(maxQty, maxQty % 1 ? 2 : 0)}</b> Stück${fitStop > 0 ? ` oder Stop bei ${both(fitStop, r.h.sym)}` : ""}`;
    };
    const nil = '<td class="num nil">–</td>', known = r => Number.isFinite(r.loss);
    const rowsHtml = R.map(r => `<tr><td>${whoBtn(r.h.sym)}</td>
      ${r.out ? `<td class="num">${price(r.out)}${cs(r.h.sym)} <span class="muted">(${pc(r.dist)})</span><div class="muted small">${MARK[r.via]}</div></td>` : nil}
      ${known(r) ? `<td class="num"><span class="down">${eur(r.loss, true)}</span>${share(r.loss) !== null ? `<div class="muted small">${fmt(share(r.loss), 1)} % vom Depot</div>` : ""}</td>` : nil}
      <td class="wrap">${advice(r)}</td></tr>`).join("");
    return `<article class="card" id="pfRisk" data-section="Risiko" data-fold="pfRisk">
      <div class="card-head"><h2 class="card-title">Verlust bis zum Ausstieg</h2><span class="muted small">${pct !== null ? `−${fmt(pct, pct < 10 ? 1 : 0)} %` : ""}</span></div>
      <div class="stats">
        ${kpi("Verlust, wenn alle greifen", sum !== null ? `<span class="down">${eur(sum, true)}</span>` : "–")}
        ${kpi("Anteil am Depot", pct !== null ? `${fmt(pct, 1)} %` : "–")}
        ${kpi("Zu groß fürs Budget", `<span class="${big ? "warn-t" : "up"}">${big}</span>`)}
        ${kpi(worst ? `Am meisten: ${esc(nameOf(worst.h.sym))}` : "Am meisten", worst ? `${fmt(share(worst.loss) || 0, 1)} %` : "–")}
      </div>
      <div class="risk-b"><span>Höchstens je Aktie verlieren${total > 0 ? `: <b class="num">${eur(limit)}</b>` : ""}</span>
        <div class="seg" role="group" aria-label="Risikobudget je Aktie">${BUDGETS.map(x => `<button type="button" data-risk-budget="${x}" aria-pressed="${x === b}">${fmt(x, x % 1 ? 1 : 0)} %</button>`).join("")}</div></div>
      <div class="table-wrap"><table class="scr risk-t"><thead><tr><th>Aktie</th><th class="num">Ausstieg</th><th class="num">Verlust bis dahin</th><th>Vorschlag</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>
      <p class="hint">Ihr eigener Stop zählt, wenn er eingetragen ist. Sonst gilt die Verkaufslinie (200-Tage-Schnitt) oder bei jungen Käufen der Stop vom Kauf. Üblich sind höchstens 0,5–2 % des Depots je Aktie. Springt der Kurs über Nacht, etwa nach Quartalszahlen, kann der Verlust größer werden.</p>
    </article>`;
  }
  document.addEventListener("click", e => {
    const t = e.target.closest("[data-risk-budget]");
    if (!t) return;
    store.set("dtd-risk-budget", Number(t.dataset.riskBudget));
    const el = $("pfRisk"); if (el) el.outerHTML = riskCard(list.map(h => ({ h, x: item(h.sym) })));
  });
  function notifyCard() {
    const can = "Notification" in window, perm = can ? Notification.permission : "unsupported", now = $("pfPushSetup");
    if (now) pushOpen = now.open;   // das Ereignis „toggle“ kommt erst nach dem Aufklappen – neu gezeichnet wird vielleicht schon vorher
    const topic = String(store.get(NTFY_KEY, "") || ""), cur = pushList(), copied = String(store.get(PUSH_COPIED, "") || "");
    const changed = Boolean(copied) && copied !== cur, c = JSON.parse(cur);
    const counts = `${c.d.length} im Depot, ${c.w.length} auf der Watchlist, ${c.a.length} ${c.a.length === 1 ? "Kursalarm" : "Kursalarme"}, ${Object.keys(c.s).length} ${Object.keys(c.s).length === 1 ? "Stop" : "Stops"}`;
    const ext = (url, text) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${text}</a>`;
    return `<article class="card" id="pfPush" data-section="Benachrichtigungen" data-fold="pfPush">
      <div class="card-head"><h2 class="card-title">Benachrichtigungen</h2>${changed ? `<span class="pill-due">Liste geändert</span>` : `<span class="muted small">aufs Handy</span>`}</div>
      <ul class="checklist">
        <li><b>Hier auf der Seite:</b> Jede Aktie zeigt Hinweise – Kurssturz, Trendbruch, Ihr Stop, Quartalszahlen, Abstufungen. Die Zahl der wichtigen Hinweise steht im Menü an „Depot“.</li>
        <li><b>Im Browser:</b> ${perm === "granted" ? "eingeschaltet – neue Hinweise kommen als Meldung, solange die Seite offen ist." : perm === "denied" ? "im Browser blockiert – in den Website-Einstellungen erlauben." : can ? `<button type="button" class="btn ghost" data-act="notify">Hinweise als Meldung erlauben</button> – kommt, solange die Seite offen ist.` : "von diesem Browser nicht unterstützt (auf dem iPhone nur, wenn die Seite zum Home-Bildschirm hinzugefügt ist)."}</li>
        <li><b>Aufs Handy mit der App ntfy – auch wenn die Seite zu ist:</b> Stop oder Kursalarm erreicht (an Börsentagen mehrmals geprüft, ohne feste Uhrzeit; auch ein kurzes Unterschreiten zählt), Trendbruch am 200-Tage-Schnitt, Kurssprung ab 5 %, Analysten-Umschwung, Zahlen am nächsten Börsentag, Gesamtnote unter 40 oder über 80, wichtige Nachrichten zu Ihren US-Aktien – und freitags ein Wochenbericht.${changed ? ` <span class="pill-due">Liste geändert – neu kopieren und PUSH_WATCH ersetzen</span>` : ""}</li>
      </ul>
      <details class="more push-setup" id="pfPushSetup"${pushOpen || changed ? " open" : ""}>
        <summary>${copied ? "Einrichtung und Push-Liste" : "So richten Sie es ein – einmalig, etwa 5 Minuten"}</summary>
        <ol class="steps">
          <li>App <b>ntfy</b> installieren – kostenlos für ${ext("https://apps.apple.com/app/ntfy/id1625396347", "iPhone")} und ${ext("https://play.google.com/store/apps/details?id=io.heckel.ntfy", "Android")}.</li>
          <li><button type="button" class="btn ghost" data-act="ntfy-topic">${topic ? "Neuen Kanalnamen erzeugen" : "Kanalnamen erzeugen"}</button>
            ${topic ? `<span class="push-row"><input id="pfTopic" class="push-val" readonly value="${esc(topic)}" aria-label="Ihr Kanalname"><button type="button" class="btn ghost" data-act="ntfy-copy">Kopieren</button></span>` : ""}
            In der App auf „+“ tippen, den Namen eintragen (Server ntfy.sh) und abonnieren. Der Name wirkt wie ein Passwort – nicht weitergeben.</li>
          <li><label class="push-brief"><input type="checkbox" data-push-brief${store.get("dtd-push-brief", false) === true ? " checked" : ""}> Das Tagesbriefing schicken (Mo–Fr; für den Morgen geplant, kommt zurzeit oft erst am Nachmittag)</label>
            <button type="button" class="btn ghost" data-act="ntfy-list">Push-Liste kopieren</button> <span class="muted small">${counts}</span>
            <textarea id="pfPushText" class="push-val" rows="3" readonly${pushText ? "" : " hidden"} aria-label="Ihre Push-Liste">${esc(pushText)}</textarea></li>
          <li>Auf GitHub zwei Secrets anlegen (im Browser, angemeldet): ${ext(`${REPO_URL}/settings/secrets/actions/new`, "Neues Secret")} → Name <code>NTFY_TOPIC</code>, Wert: der Kanalname. Noch einmal → Name <code>PUSH_WATCH</code>, Wert: die Push-Liste.</li>
          <li>Probe: ${ext(`${REPO_URL}/actions/workflows/weekly-push.yml`, "Ablauf „Wochenbericht aufs Handy“")} → „Run workflow“ (Probe-Meldung). Nach etwa einer Minute meldet sich das Handy.</li>
        </ol>
        <p class="hint">Wann: nach jedem neuen Kursstand, nach den Nachrichten und freitags mit dem Wochenbericht, nur wenn es etwas zu melden gibt. Eine feste Uhrzeit gibt es nicht, denn GitHub startet die Läufe oft Stunden später als geplant. Ein Stop gehört deshalb immer zum Broker. Ändern Sie Depot, Watchlist, Stops oder Kursalarme, kopieren Sie die Push-Liste neu und ersetzen Sie das Secret <code>PUSH_WATCH</code> („Update secret“). Die Meldungen nennen Kürzel und Kurse, nie Beträge oder Stückzahlen; die Liste liegt nur als geheimes Secret auf GitHub, nicht im öffentlichen Repository. Der kostenlose Dienst ntfy.sh leitet die Meldungen weiter.</p>
      </details>
      <p class="small" style="margin-top:10px">Lieber mit Einschätzung durch Claude? <button type="button" class="btn ghost" data-act="claude">Liste für Claude kopieren</button> und im Claude-Chat senden.</p>
    </article>`;
  }
  document.addEventListener("change", e => {
    const cb = e.target.closest && e.target.closest("[data-push-brief]");
    if (!cb) return;
    store.set("dtd-push-brief", cb.checked);
    const el = $("pfPush"); if (el) el.outerHTML = notifyCard();   // Hinweis „Liste geändert“ sofort zeigen
  });
  // in die Zwischenablage; ohne Zugriff das Feld zum Markieren zeigen
  function copyOut(text, done, field) {
    const manual = () => { if (field) { field.hidden = false; field.value = text; field.focus(); field.select(); } note("Bitte den markierten Text kopieren."); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, manual);
    else manual();
  }
  // ---------- Komplette Sicherung als Datei ----------
  // Alles, was die Seite in diesem Browser speichert (Schlüssel dtd-… und daytrade-…): Depot, Watchlist, Journal, Kursalarme,
  // smarte Alarme, Vergleich, Trader, Einstellungen. Die Datei bleibt beim Nutzer – nichts wird hochgeladen. Beim Laden wird der
  // bisherige Stand 7 Tage aufgehoben und lässt sich zurückholen.
  const BK = /^(dtd|daytrade)-[a-z0-9-]{1,40}$/, BK_AT = "dtd-backup-at", BK_UNDO = "dtd-restore-undo", BK_SKIP = new Set([BK_AT, BK_UNDO, "dtd-auth", "dtd-auth-pending", "dtd-auth-req", "dtd-sync", "dtd-login", "dtd-ai-key"]);   // Anmeldung und KI-Schlüssel nie in die Datei
  const BK_APP = "RojkoMoney", WEEK = 7 * 864e5;
  let persisted = null;
  if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then(v => { persisted = v; }).catch(() => {});
  function localKeys() {
    const out = [];
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && BK.test(k) && !BK_SKIP.has(k)) out.push(k); } } catch { /* Speicher gesperrt */ }
    return out.sort();
  }
  function snapshot() {
    const data = {};
    for (const k of localKeys()) { try { data[k] = JSON.parse(localStorage.getItem(k)); } catch { /* kein JSON: auslassen */ } }
    return data;
  }
  // „3 Aktien im Depot, 12 auf der Watchlist …“ – was in einer Sicherung (oder im Browser) steckt
  function contents(data) {
    const n = k => (Array.isArray(data[k]) ? data[k].length : data[k] && Array.isArray(data[k].items) ? data[k].items.length : 0);   // die Beispiel-Trader des Copy-Vergleichs zählen nicht mit
    return [
      [n("dtd-portfolio"), "Aktie im Depot", "Aktien im Depot"],
      [n("dtd-watch"), "Aktie auf der Watchlist", "Aktien auf der Watchlist"],
      [n("daytrade-journal-v1"), "Trade im Journal", "Trades im Journal"],
      [n("dtd-alarms"), "Kursalarm", "Kursalarme"],
      [n("dtd-cmp"), "Aktie im Vergleich", "Aktien im Vergleich"],
      [n("dtd-budget"), "Buchung im Haushaltsbuch", "Buchungen im Haushaltsbuch"],
      [n("dtd-reminders"), "Erinnerung", "Erinnerungen"],
      [n("dtd-net"), "Posten im Nettovermögen", "Posten im Nettovermögen"],
    ].filter(([c]) => c > 0).map(([c, one, many]) => `${fmt(c, 0)} ${c === 1 ? one : many}`);
  }
  const backupAge = () => { const at = store.get(BK_AT, null), t = at ? new Date(at).getTime() : NaN; return Number.isFinite(t) ? Math.max(0, Math.floor((Date.now() - t) / 864e5)) : null; };
  // Sicherung empfohlen: Depot, Journal oder Haushaltsbuch vorhanden und noch nie bzw. vor über 30 Tagen gesichert
  function backupDue() {
    const j = store.get("daytrade-journal-v1", []), b = store.get("dtd-budget", null), age = backupAge();
    return (list.length > 0 || (Array.isArray(j) && j.length > 0) || Boolean(b && Array.isArray(b.items) && b.items.length > 9)) && (age === null || age > 30);
  }
  function undoInfo() {
    const u = store.get(BK_UNDO, null), t = u && u.at ? new Date(u.at).getTime() : NaN;
    if (!u || !u.data || !Number.isFinite(t)) return null;
    if (Date.now() - t > WEEK) { try { localStorage.removeItem(BK_UNDO); } catch { /* egal */ } return null; }
    return { ...u, t };
  }
  // nur das Depot wurde ersetzt: Es kam aus einer Broker-Datei oder einem Depot-Link, nicht aus einer Sicherung
  const importUndo = () => { const u = undoInfo(); return u && Object.keys(u.data).join() === KEY ? u : null; };
  function downloadBackup() {
    const data = snapshot(), now = new Date(), what = contents(data);
    const file = { app: BK_APP, kind: "Sicherung", version: 1, created: now.toISOString(), contents: what, data };
    const name = `rojkomoney-sicherung-${now.toISOString().slice(0, 10)}.json`;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(file, null, 1)], { type: "application/json" }));
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    store.set(BK_AT, now.toISOString());
    // Browser bitten, die Daten nicht von selbst zu löschen (Chrome entscheidet still, Safari bei Home-Bildschirm-Apps)
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().then(v => { persisted = v; paint(); }).catch(() => {});
    note(`Sicherung „${name}“ gespeichert${what.length ? ` – ${what.join(", ")}` : ""}. Am Handy liegt sie unter Dateien → Downloads.`);
    paint();
    window.dispatchEvent(new Event("dtd:backup"));
  }
  let picker = null;
  function pickBackup() {
    // eigenes Feld außerhalb des Bereichs, der neu gezeichnet wird – sonst ginge die Auswahl beim Neuzeichnen verloren
    if (!picker) {
      picker = document.createElement("input");
      picker.type = "file";
      picker.id = "pfRestoreFile";
      picker.accept = "application/json,.json,text/plain";
      picker.hidden = true;
      picker.addEventListener("change", () => { const f = picker.files && picker.files[0]; if (f) restoreBackup(f).finally(() => { picker.value = ""; }); });
      document.body.append(picker);
    }
    picker.click();
  }
  async function restoreBackup(f) {
    if (f.size > 5e6) return note("Die Datei ist zu groß für eine Sicherung dieser Seite.");
    let file = null;
    try { file = JSON.parse(await f.text()); } catch { /* unten gemeldet */ }
    const data = file && file.app === BK_APP && file.data && typeof file.data === "object" && !Array.isArray(file.data) ? file.data : null;
    if (!data) return note("Das ist keine Sicherung dieser Seite – bitte die Datei „rojkomoney-sicherung-….json“ wählen.");
    const keys = Object.keys(data).filter(k => BK.test(k) && !BK_SKIP.has(k) && data[k] !== undefined);
    if (!keys.length) return note("In dieser Sicherung stehen keine Daten.");
    const t = new Date(file.created), when = Number.isFinite(t.getTime()) ? t.toLocaleString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "unbekanntem Datum";
    const what = contents(data), now = contents(snapshot());
    const msg = `Sicherung vom ${when} laden?\n\nIn der Datei: ${what.length ? what.join(", ") : "nur Einstellungen"}.\nJetzt in diesem Browser: ${now.length ? now.join(", ") : "nichts Gespeichertes"}.\n\nDie Daten aus der Datei ersetzen die gleichen Daten in diesem Browser. Der jetzige Stand wird 7 Tage aufgehoben und lässt sich unter Einstellungen → „Alles sichern“ zurückholen.`;
    if (!confirm(msg)) return;
    const before = {};
    for (const k of keys) { try { before[k] = localStorage.getItem(k); } catch { before[k] = null; } }
    try { localStorage.setItem(BK_UNDO, JSON.stringify({ at: new Date().toISOString(), from: when, data: before })); } catch { /* zu wenig Platz: ohne Rückweg */ }
    let ok = 0;
    for (const k of keys) { try { localStorage.setItem(k, JSON.stringify(data[k])); ok++; } catch { /* Speicher voll */ } }
    try { sessionStorage.setItem("dtd-restored", JSON.stringify({ ok, of: keys.length, what })); } catch { /* ohne Meldung nach dem Neuladen */ }
    location.reload();
  }
  function undoRestore() {
    const u = undoInfo();
    const at = u && new Date(u.t).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
    if (!u || !confirm(importUndo() ? `Ihr Depot von vor dem Import (${at}) zurückholen?` : `Den Stand von vor dem Laden der Sicherung (geladen am ${at}) zurückholen?`)) return;
    for (const [k, v] of Object.entries(u.data)) {
      if (!BK.test(k) || BK_SKIP.has(k)) continue;
      try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, String(v)); } catch { /* Speicher voll */ }
    }
    try { localStorage.removeItem(BK_UNDO); sessionStorage.setItem("dtd-restored", JSON.stringify({ undo: true })); } catch { /* egal */ }
    location.reload();
  }
  // nach dem Neuladen melden, was geladen wurde
  try {
    const r = JSON.parse(sessionStorage.getItem("dtd-restored") || "null");
    if (r) {
      sessionStorage.removeItem("dtd-restored");
      setTimeout(() => toast("Sicherung", r.undo ? "Der Stand von vor dem Laden ist zurück." : `Sicherung geladen${r.what && r.what.length ? `: ${r.what.join(", ")}` : ""}.${r.ok < r.of ? ` ${r.of - r.ok} Teil(e) passten nicht in den Speicher.` : ""}`, 7000), 300);
    }
  } catch { /* egal */ }

  function backupCard() {
    const age = backupAge(), due = backupDue(), u = undoInfo(), mine = contents(snapshot());
    const last = age === null ? "Noch keine Sicherung gemacht." : `Letzte Sicherung: ${age === 0 ? "heute" : age === 1 ? "gestern" : `vor ${fmt(age, 0)} Tagen`}.`;
    const keep = persisted === true ? "Dieser Browser hält die Daten dauerhaft." : persisted === false ? "Der Browser darf die Daten von selbst löschen – Safari z. B. nach 7 Tagen ohne Besuch der Seite, außer sie ist zum Home-Bildschirm hinzugefügt. Eine Sicherung schützt davor." : "";
    return `<article class="card" id="pfBackup" data-section="Sichern" data-fold="pfBackup">
      <div class="card-head"><h2 class="card-title">Alles sichern</h2>${due ? `<span class="pill-due">fällig</span>` : `<span class="muted small">${age === null ? "als Datei" : age === 0 ? "heute" : age === 1 ? "gestern" : `vor ${fmt(age, 0)} Tagen`}</span>`}</div>
      <p class="small">Depot, Watchlist, Journal, Haushalt, Alarme, Erinnerungen und Einstellungen in einer Datei – für ein neues Handy, einen anderen Browser oder falls der Browser-Speicher gelöscht wird. Die Datei bleibt bei Ihnen; nichts wird hochgeladen.</p>
      <p class="small"><b>${last}</b> ${mine.length ? `Gespeichert sind ${mine.join(", ")}.` : "In diesem Browser ist noch nichts gespeichert."} ${keep}</p>
      <div class="btn-row"><button type="button" class="btn" data-act="backup">Sicherung herunterladen</button><button type="button" class="btn ghost" data-act="restore">Sicherung laden</button>${u ? `<button type="button" class="btn ghost" data-act="undo-restore">Stand vor dem Laden zurückholen</button>` : ""}</div>
    </article>`;
  }
  // Aktien aus dem Broker oder von einem anderen Gerät übernehmen (Seite „Depot“)
  function importCard() {
    const u = importUndo();
    return `<article class="card" id="pfImport" data-section="Übernehmen" data-fold="pfImport">
      <div class="card-head"><h2 class="card-title">Vom Broker übernehmen</h2><span class="muted small">CSV, Link</span></div>
      ${u ? `<p class="bd-undo">Zuletzt übernommen: ${esc(String(u.from || "Import").replace(/^dem (Import aus )?/, ""))}, ${new Date(u.t).toLocaleDateString("de-AT", { day: "numeric", month: "long" })} <button type="button" class="link-btn" data-act="undo-restore">Rückgängig</button></p>` : ""}
      <h3 class="swing-h3">Trade Republic und Scalable</h3>
      <p class="small"><b>Trade Republic:</b> in der App unter Profil → Kontoauszüge → Transaktionsexport die CSV-Datei sichern. <b>Scalable Capital:</b> im Web-Broker am Computer unter Transaktionen als CSV exportieren (laut Scalable für PRIME und PRIME+). Dann hier wählen – je Depot eine Datei; Werte in beiden Depots werden zusammengeführt.</p>
      <p class="small muted">Die Seite liest die Datei nur in diesem Browser, zeigt Stück und Ø Kaufkurs je Wert und übernimmt erst nach Ihrer Bestätigung.</p>
      <div class="btn-row"><button type="button" class="btn" data-act="tr-import">Umsatzliste (CSV) wählen</button></div>
      <h3 class="swing-h3" style="margin-top:18px">Depot-Link</h3>
      <p class="small">Ein Depot-Link (Adresse mit <code>#depot=</code>) trägt Stück und Einstandskurs je Wert. Ging er in einem anderen Browser auf – etwa in Safari statt in der App vom Home-Bildschirm –, hier einfügen; übernommen wird erst nach Ihrer Bestätigung.</p>
      <div class="btn-row"><button type="button" class="btn ghost" data-act="depot-link">Depot-Link einfügen</button></div>
      <h3 class="swing-h3" style="margin-top:18px">Als Text</h3>
      <p class="small">Eine Zeile je Aktie: <code>Kürzel; Kaufpreis; Stück; Kaufdatum; Stop; Notiz</code>. „Kopieren“ legt Ihre Liste in die Zwischenablage, „Hinzufügen“ übernimmt Zeilen aus dem Feld (gleiche Aktie mit gleichem Kaufpreis wird nicht doppelt angelegt).</p>
      <textarea id="pfText" rows="5" placeholder="NVDA; 120,50; 10; 2026-03-02; 105; KI-Chips"></textarea>
      <div class="btn-row" style="margin-top:8px"><button type="button" class="btn ghost" data-act="export">Liste kopieren</button><button type="button" class="btn ghost" data-act="import">Zeilen hinzufügen</button></div>
    </article>`;
  }
  window.DTD.backupDue = backupDue;
  window.DTD.backupAge = backupAge;
  // Steuer-Schätzer (Österreich): abgeschlossene Trades aus dem Journal je Kalenderjahr, Verluste im Depot vor dem 31.12.
  // Gewinne und Verluste der abgeschlossenen Trades je Kalenderjahr
  function taxYears() {
    const j = store.get("daytrade-journal-v1", []);
    const trades = (Array.isArray(j) ? j : []).filter(t => t && Number.isFinite(t.in) && Number.isFinite(t.out) && Number.isFinite(t.qty));
    // in Euro, wenn für alle Trades Währung und Kurs bekannt sind – sonst wie bisher in Kontowährung
    const inEur = trades.length > 0 && trades.every(t => tradeEur(t) !== null);
    const years = new Map();
    for (const t of trades) {
      const raw = (t.out - t.in) * t.qty * (t.dir === "Short" ? -1 : 1);
      const y = String(t.ts || "").slice(0, 4) || "unbekannt", pl = inEur ? tradeEur(t) : raw;
      if (!years.has(y)) years.set(y, { gain: 0, loss: 0, n: 0 });
      const Y = years.get(y); Y.n++; if (pl >= 0) Y.gain += pl; else Y.loss += pl;
    }
    return { years, inEur };
  }
  // Saldo des laufenden Jahres in Euro (null, wenn nichts abgeschlossen wurde oder die Währung unklar ist) – für den Verkaufs-Rechner
  window.DTD.pfYear = () => { const { years, inEur } = taxYears(), Y = inEur ? years.get(String(new Date().getFullYear())) : null; return Y ? { ...Y, net: Y.gain + Y.loss } : null; };
  function taxCard() {
    const { years, inEur } = taxYears(), cur = inEur ? "€" : window.DTD.journalCur ? window.DTD.journalCur() : "$";
    const amount = v => `${v < 0 ? "−" : ""}${fmt(Math.abs(v), 2)} ${cur}`;
    const thisYear = String(new Date().getFullYear());
    const rows = [...years.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 4).map(([y, Y]) => {
      const net = Y.gain + Y.loss, tax = Math.max(0, net) * 0.275;
      return `<tr><td>${esc(y)}${y === thisYear ? " (laufend)" : ""}<div class="muted small">${Y.n} Trades<span class="mob"> · +${fmt(Y.gain, 0)} / −${fmt(-Y.loss, 0)}</span></div></td><td class="num up opt">${amount(Y.gain)}</td><td class="num down opt">${amount(Y.loss)}</td><td class="num"><b>${amount(net)}</b></td><td class="num">${amount(tax)}</td></tr>`;
    }).join("");
    const Y = years.get(thisYear), netNow = Y ? Y.gain + Y.loss : 0;
    const losers = stocks ? list.map(h => { const x = item(h.sym), e = x ? euro(h, x) : null; return { name: nameOf(h.sym, x && x.name), loss: e ? e.gain : null }; }).filter(r => r.loss < 0).sort((a, b) => a.loss - b.loss) : [];
    return `<article class="card" id="pfTax" data-section="Steuer" data-fold="pfTax">
      <div class="card-head"><h2 class="card-title">Steuer-Schätzer</h2><span class="muted small">27,5\u00a0% KESt</span></div>
      ${inEur ? `<p class="small" style="margin:-6px 0 10px"><span class="light green">in Euro</span> umgerechnet zum EZB-Referenzkurs, bei Verkäufen aus dem Depot mit dem Wechselkurs von Kauf und Verkauf.</p>` : ""}
      <p class="muted small" style="margin:-6px 0 12px">Aus den abgeschlossenen Trades im Journal oben: Gewinne und Verluste je Kalenderjahr und die geschätzte Kapitalertragsteuer. ${KEST}</p>
      ${rows ? `<div class="table-wrap"><table class="scr"><thead><tr><th>Jahr</th><th class="num opt">Gewinne</th><th class="num opt">Verluste</th><th class="num">Saldo</th><th class="num">KESt ca.</th></tr></thead><tbody>${rows}</tbody></table></div>` : `<p class="muted">Noch keine abgeschlossenen Trades im <a href="#journal">Journal</a>.</p>`}
      ${netNow > 0 && losers.length ? `<p class="small" style="margin-top:12px"><b>Vor dem 31.12. prüfen:</b> Ihr Depot hat Positionen im Minus (${losers.map(l => `${esc(l.name)} ${eur(l.loss)}`).join(", ")}). Ein Verkauf noch in diesem Jahr würde den Gewinn des Jahres mindern – Verluste lassen sich nur im selben Kalenderjahr verrechnen. Nur verkaufen, wenn die Aktie ohnehin nicht mehr überzeugt.</p>` : ""}
      <p class="hint">Grobe Schätzung: Dividenden, ausländische Quellensteuer, Währungsgewinne bei von Hand eingetragenen Trades, Ausschüttungen von ETFs (auch ausschüttungsgleiche Erträge) und Nicht-Meldefonds sind nicht enthalten. Bankzinsen werden mit 25 % besteuert. Für eToro gibt es einen <a href="https://etoro.com/about/tax-report-faq-for-austrian-residents" target="_blank" rel="noopener noreferrer">Jahres-Steuerbericht für Österreich</a>. Keine Steuerberatung.</p>
    </article>`;
  }
  function methodCard() {
    return `<article class="card" data-section="Regeln" data-fold="pfRules">
      <div class="card-head"><h2 class="card-title">Wie die Einschätzung entsteht</h2></div>
      <ul class="checklist">
        <li><b>Halten oder raus</b> nach denselben Regeln wie die Kaufideen: Aufwärtstrend heißt Kurs über dem 200-Tage-Schnitt, 50er darüber, Momentum (12 bis 1 Monat) positiv – dann halten. Schließt der Kurs unter dem 200-Tage-Schnitt, der Verkaufslinie: Verkauf prüfen. Sie steigt mit dem Kurs von selbst mit. Davor schützt bei jungen Käufen der Stop: 3 Tagesspannen (ATR) unter dem Kaufpreis, und dort bleibt er.</li>
        <li><b>Fonds</b>: Breite ETFs, Anleihen, Geldmarkt und Gold sind zum Halten da, der Trend ist dort kein Verkaufsgrund. Themen-Fonds (eine Branche, ein Land, eine Strategie) folgen denselben Regeln wie eine Aktie. Gehebelte Fonds und Terminkontrakte sind nichts zum Halten.</li>
        <li><b>Warum kein enger Stop, der mitwandert?</b> Er warf im Test an über 1.000 Aktien die großen Gewinner zu früh hinaus. Wie es bei Ihrer Aktie war, steht auf ihrer Seite unter „Hat die Regel bisher funktioniert?“.</li>
        <li><b>Riskant oder solide</b> aus drei Messungen: wie stark die Aktie im Jahr schwankt, wie tief sie in 12 Monaten gefallen ist und wie stark sie mit dem Gesamtmarkt mitgeht (Beta); spekulative Zukunftsfirmen zählen riskanter.</li>
        <li><b>Hinweise</b> entstehen mit jedem neuen Kursstand, an Börsentagen meist zweimal (eToro, Finnhub für Analysten und Quartalszahlen). Die Nachrichten je Aktie kommen live von TradingView – dafür lädt die Seite TradingView mit dem jeweiligen Kürzel.</li>
      </ul>
      <p class="hint">Keine Anlageberatung – mechanische Regeln, die auch danebenliegen. Die Entscheidung bleibt bei Ihnen.</p>
    </article>`;
  }

  // Eingaben überstehen ein Neuzeichnen (neue Kurse im Hintergrund), außer nach dem Speichern oder beim Wechsel zum Bearbeiten
  const FIELDS = ["pfSym", "pfBuy", "pfCur", "pfQty", "pfDate", "pfStop", "pfNote", "pfText"];
  let clearForm = false;
  // Bei einer Euro-Aktie steht „€“ fest im Feld; gemerkt wird dann die eigene Wahl, nicht dieser Zwang
  const wishCur = c => (c.disabled ? c.dataset.want : c.value);
  const keepForm = () => ($("pfForm") ? { key: $("pfForm").dataset.key, vals: Object.fromEntries(FIELDS.map(i => [i, !$(i) ? "" : i === "pfCur" ? wishCur($(i)) : $(i).value])), focus: document.activeElement && document.activeElement.id, pos: caretOf(document.activeElement) } : null);
  function restoreForm(st) {
    if (!st) { clearForm = false; return; }
    const same = !clearForm && st.key === (editId || "neu");
    clearForm = false;
    for (const [i, v] of Object.entries(st.vals)) if ($(i) && (i === "pfText" || same)) $(i).value = v;
    if (same && $("pfCur")) { $("pfCur").dataset.want = st.vals.pfCur; syncCur(); }
    if (st.focus && FIELDS.includes(st.focus)) caretBack($(st.focus), st.pos);
  }
  // Steuer-Schätzer unter dem Journal, Sicherung und Meldungen in den Einstellungen (einstellungen.js zeichnet sie mit pfCards)
  function drawTax() { const host = $("journalExtra"); if (host && !$("journal").hidden) redraw(host, taxCard()); }
  const paint = () => { render(); window.dispatchEvent(new Event("dtd:settings")); };
  window.DTD.pfCards = { backup: backupCard, push: notifyCard };
  function emptyCard() {
    return `<article class="card pf-empty"><h2 class="card-title">Noch keine Aktien eingetragen</h2>
      <p class="small">Danach steht hier bei jeder Aktie: Gewinn, Risiko und ob Halten oder Verkaufen. Ihre Liste bleibt in diesem Browser.</p>
      <div class="btn-row"><button type="button" class="btn" data-act="tr-import">Umsatzliste wählen</button><button type="button" class="btn ghost" data-act="add">Von Hand eintragen</button></div>
      <p class="hint">Umsatzliste: die CSV-Datei aus Trade Republic oder Scalable. Woher Sie sie bekommen, steht unten bei „Vom Broker übernehmen“.</p></article>`;
  }
  function render() {
    drawTax();
    const host = $("portfolioBody");
    if (!host || $("portfolio").hidden) { badge(); return; }
    const kept = keepForm();
    const tf = document.querySelector("form.pf-trade");
    const tKeep = tf ? { id: tf.dataset.id, kind: tf.dataset.kind, v: ["q", "p", "d", "c"].map(n => tf.elements[n].value), focus: tf.contains(document.activeElement) ? document.activeElement.name : null, pos: caretOf(document.activeElement) } : null;
    const rows = list.map(h => ({ h, x: item(h.sym) }));
    const keepOpen = new Set([...host.querySelectorAll("details[open][data-keep]")].map(d => d.dataset.keep));   // aufgeklappte „Warum?“ bleiben offen
    const order = r => (!r.x ? (gone(r.h.sym) ? 0.5 : 4) : { sell: 0, edge: 1, holdstop: 2, etf: 3, run: 3, hold: 3 }[(verdict(r.h, r.x) || {}).key] ?? 4);
    rows.sort((a, b) => order(a) - order(b) || alerts(b.h, b.x).length - alerts(a.h, a.x).length || a.h.sym.localeCompare(b.h.sym));
    // Reihenfolge: zuerst Überblick und „halten oder raus?“ je Aktie, danach Verlauf und die tieferen Auswertungen
    const V = window.DTD.depotTiles, T = V.on() && rows.length > 1 ? rows.map(({ h, x }) => { const e = euro(h, x); return e && { id: h.id, sym: h.sym, n: nameOf(h.sym, x.name), v: e.value, pct: e.pct, day: x.chg1d }; }).filter(Boolean) : null;   // Ansicht als Kacheln (depot-tiles.js)
    host.innerHTML = (list.length ? summaryCard(rows)
        + `<article class="card" data-section="Aktien"><div class="card-head"><h2 class="card-title">Ihre Aktien</h2>${loading && !stocks ? `<span class="muted small">Lade Kennzahlen …</span>` : `<button type="button" class="link-btn" data-act="add">Eintragen</button>`}</div>${V.seg(rows.length)}${T ? V.view(T, rows.length - T.length) : ""}<div class="pf-list">${rows.map(r => card(r.h)).join("")}</div></article>`
        + (window.DTD.depotHistoryCard ? window.DTD.depotHistoryCard() : "") + volCard(rows) + riskCard(rows) + mixCard(rows)
      : emptyCard())
      + formCard() + importCard() + methodCard();
    host.querySelectorAll("details[data-keep]").forEach(d => { if (keepOpen.has(d.dataset.keep)) d.open = true; });
    if (T) V.paint();
    if (window.DTD.drawDepotHistory) window.DTD.drawDepotHistory();
    for (const id of open.chart) {
      const el = document.getElementById(`pfChart-${id}`);
      if (el && window.DTD.bigChart) window.DTD.bigChart(el.id, el.dataset.tv);
    }
    for (const id of open.news) {
      const el = document.getElementById(`pfNews-${id}`);
      if (el && typeof tvWidget === "function") tvWidget(el.id, "timeline", { ...COMMON, feedMode: "symbol", symbol: el.dataset.tv, displayMode: "regular", width: "100%", height: 420 });
    }
    document.querySelectorAll("#portfolioBody [data-news-fill]").forEach(el => { if (window.DTD.fillNews) window.DTD.fillNews(el, el.dataset.newsFill); });
    restoreForm(kept); syncCur();
    if (tKeep) {
      const nf = [...document.querySelectorAll("form.pf-trade")].find(f => f.dataset.id === tKeep.id && f.dataset.kind === tKeep.kind);
      if (nf) { ["q", "p", "d", "c"].forEach((n, i) => { nf.elements[n].value = tKeep.v[i]; }); if (tKeep.focus && nf.elements[tKeep.focus]) caretBack(nf.elements[tKeep.focus], tKeep.pos); }
    }
    // Vorschläge beim Tippen: Name oder Kürzel → Kürzel eintragen, weiter zum Kaufpreis
    if ($("pfSym") && window.DTD.attachSuggest) window.DTD.attachSuggest($("pfSym"), { source: text => (stocks && text ? window.DTD.matchStocks(stocks.items, text, 8) : []), onPick: () => { syncCur(); if ($("pfBuy")) $("pfBuy").focus(); } });
    badge();
    window.dispatchEvent(new Event("dtd:sections"));
  }
  // Zahl der wichtigen Hinweise am Reiter; neue Hinweise als Browser-Meldung (wenn erlaubt)
  function badge() {
    const A = stocks ? list.flatMap(h => alerts(h, item(h.sym))) : [];
    window.DTD.badge("portfolio", "depot", A.filter(a => a.level !== "info").length);
    if (!stocks) return;
    const seen = new Set(store.get(SEEN, []));
    const fresh = A.filter(a => a.level !== "info" && !seen.has(a.key));
    if (fresh.length && "Notification" in window && Notification.permission === "granted") {
      for (const a of fresh.slice(0, 5)) { try { new Notification(`RojkoMoney: ${a.key.split(":")[0]}`, { body: a.text.replace(/<[^>]+>/g, ""), icon: "icons/icon-192.png", tag: a.key }); } catch { /* Handy-Browser ohne Meldungen */ } }
    }
    store.set(SEEN, A.map(a => a.key));
  }

  document.addEventListener("submit", async e => {
    if (e.target.id !== "pfForm") return;
    e.preventDefault();
    const sym = window.DTD.symFrom($("pfSym").value), cur = $("pfCur").value, date = $("pfDate").value || null;
    if (SYM.test(sym) && needFx(sym, cur)) await window.DTD.shared.load("fx").catch(() => null);
    const B = SYM.test(sym) ? readPrice($("pfBuy"), sym, cur, date) : null, buy = B && B.p;
    if (!SYM.test(sym)) { $("pfSym").focus(); return note("Diese Aktie finde ich nicht. Bitte einen Vorschlag antippen oder das Kürzel eintragen, z. B. NVDA oder SIE.DE."); }
    if (!(buy > 0)) { $("pfBuy").focus(); return note(B && B.err ? B.err : "Bitte den Kaufpreis je Stück eintragen."); }
    const stop = readPrice($("pfStop"), sym, cur, null), eb = B.e;
    const rec = { sym, buy, qty: num($("pfQty").value), date, stop: stop && stop.p > 0 ? stop.p : null, note: $("pfNote").value.trim().slice(0, 200) };
    if (!(rec.qty > 0)) rec.qty = null;
    if (currency(sym) !== "EUR") store.set(CUR_KEY, cur);
    const lotOf = t => ({ q: rec.qty, p: rec.buy, d: rec.date, t, ...(eb ? { e: eb } : {}) });
    const same = !editId ? list.find(h => h.sym === sym) : null;
    if (editId) {
      list = list.map(h => {
        if (h.id !== editId) return h;
        if (h.lots && h.lots.length > 1) return derive({ ...h, sym, stop: rec.stop, note: rec.note });   // Kaufpreis und Stück aus den Käufen
        if (h.lots && h.lots.length === 1) return rec.qty ? derive({ ...h, ...rec, lots: [{ ...lotOf(h.lots[0].t || 0), ...(h.lots[0].s ? { s: h.lots[0].s } : {}) }] }) : (({ lots, sells, ...rest }) => ({ ...rest, ...rec, ...(eb ? { eb } : {}) }))(h);
        return (({ eb: _old, ...rest }) => ({ ...rest, ...rec, ...(eb ? { eb } : {}) }))(h);
      });
    } else if (same && rec.qty > 0 && same.qty > 0 && confirm(`${sym} ist schon im Depot. Als Nachkauf zur bestehenden Position zählen (Durchschnittspreis)?\n\nAbbrechen = als eigene Zeile anlegen.`)) {
      const m = withLots(same);
      const merged = derive({ ...m, lots: [...m.lots, lotOf(Date.now())] });
      list = list.map(h => (h.id === same.id ? merged : h));
    } else list.push({ id: `p${Date.now().toString(36)}`, ...rec, ...(eb ? { eb } : {}) });
    editId = null;
    clearForm = true;
    if (!editId && window.DTD.folds) window.DTD.folds.remember("pfForm", true);   // gleich die nächste Aktie eintragen
    save();
    render();
    note(`${nameOf(sym)} gespeichert.`);
  });
  // Nachkauf oder Verkauf zu einer Position buchen (Formular und eingelesene Orders). t: { side, q, p, e?, d } → { h, gain, j } oder { err }
  function book(h0, t) {
    const lot = { q: t.q, p: t.p, d: t.d, t: Date.now(), ...(t.e ? { e: t.e } : {}) }, pcs = q => fmt(q, q % 1 ? 2 : 0);
    let h = withLots(h0);
    if (t.side === "buy") { h = derive({ ...h, lots: [...h.lots, lot] }); list = list.map(x => (x.id === h.id ? h : x)); return { h }; }
    const at = avgAt(h, t.d);
    if (t.q > at.held + 1e-9) return { err: `am ${dDate(t.d)} waren es nur ${pcs(at.held)} Stück` };
    const avg = px(at.avg), gain = (t.p - at.avg) * t.q;
    const own = currency(h.sym), r = own ? rateOn(own, t.d) : null, outE = own !== "EUR" && t.e > 0 ? t.e : r ? t.p / r : null, inE0 = outE ? avgEurAt(h, t.d) : null;
    const ge = inE0 ? Math.round((outE - inE0) * t.q * 100) / 100 : null;
    h = derive({ ...h, sells: [...(h.sells || []), { q: t.q, p: t.p, d: t.d, t: lot.t }] });
    const since = h0.lots && h0.lots.length ? h0.lots.map(l => l.d || "").sort()[0] : h0.date || "";   // erster Kauf: wie lange gehalten
    const j = window.DTD.addJournal && window.DTD.addJournal({ ...(DAY_RE.test(since) && since <= t.d ? { from: since } : {}), ts: `${t.d}T12:00:00.000Z`, date: new Date(`${t.d}T12:00:00Z`).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" }), sym: h.sym, dir: "Long", in: avg, out: t.p, qty: t.q, note: `${h.qty > 0 ? "Teilverkauf" : "Verkauf"} aus dem Depot (Durchschnittspreis ${price(avg)})${t.why ? ` #${t.why}` : ""}`, ...(ge === null ? {} : { ge }) });
    if (!(h.qty > 0)) { list = list.filter(x => x.id !== h.id); open.exit.delete(h.id); open.news.delete(h.id); open.chart.delete(h.id); }
    else list = list.map(x => (x.id === h.id ? h : x));
    return { h, gain, ge, j };
  }
  document.addEventListener("submit", async e => {
    const f = e.target.closest && e.target.closest("form.pf-trade");
    if (!f) return;
    e.preventDefault();
    const h0 = list.find(x => x.id === f.dataset.id);
    if (!h0) return;
    const q = num(f.elements.q.value), cur = f.elements.c.value, today = new Date().toISOString().slice(0, 10);
    const d = DAY_RE.test(f.elements.d.value) && f.elements.d.value <= today ? f.elements.d.value : today;
    if (needFx(h0.sym, cur)) await window.DTD.shared.load("fx").catch(() => null);
    else if (currency(h0.sym) !== "EUR") await Promise.race([window.DTD.shared.load("fx"), new Promise(ok => setTimeout(ok, 3000))]).catch(() => null);   // für den Gewinn in Euro
    const P = readPrice(f.elements.p, h0.sym, cur, d), p = P && P.p;
    if (!(q > 0) || !(p > 0)) return note(P && P.err ? P.err : "Bitte Stück und Preis eintragen.");
    if (currency(h0.sym) !== "EUR") store.set(CUR_KEY, cur);
    const w = f.elements.w ? f.elements.w.value : "", r = book(h0, { side: f.dataset.kind, q, p, d, e: P.e, why: Object.keys(window.DTD.journalList.WHY).includes(w) ? w : "" });
    if (r.err) return note(`${h0.sym}: ${r.err}.`);
    const { h, gain, ge } = r, res = Number.isFinite(ge) ? ge : gain;
    trade = null; save(); render();
    if (f.dataset.kind === "buy") return note(`${h.sym}: Nachkauf von ${fmt(q, q % 1 ? 2 : 0)} Stück gespeichert – Durchschnittspreis jetzt ${price(h.buy)}${cs(h.sym)}.`);
    note(`${h.sym}: ${fmt(q, q % 1 ? 2 : 0)} Stück verkauft – ${res >= 0 ? "Gewinn" : "Verlust"} ${Number.isFinite(ge) ? eur(ge, true) : money(gain, h.sym)} zum Durchschnittspreis, im Trade-Journal eingetragen${h.qty > 0 ? "" : "; die Position ist damit geschlossen"}.`);
  });
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-act]");
    if (!b || !b.closest("#portfolio, #einstellungen")) return;
    const id = (b.closest("[data-id]") || {}).dataset?.id, h = list.find(x => x.id === id);
    const act = b.dataset.act;
    if (act === "open" && h) return window.DTD.openStock && window.DTD.openStock(h.sym);
    if (act === "exit" && h) { open.exit.has(id) ? open.exit.delete(id) : open.exit.add(id); return render(); }
    if (act === "news" && h) { open.news.has(id) ? open.news.delete(id) : open.news.add(id); return render(); }
    if (act === "chart" && h) { open.chart.has(id) ? open.chart.delete(id) : open.chart.add(id); return render(); }
    if (act === "more" && h) { if (open.more.has(id) || (trade && trade.id === id)) { open.more.delete(id); if (trade && trade.id === id) trade = null; } else open.more.add(id); return render(); }
    if (act === "edit" && h) { editId = id; render(); const f = $("pfForm"); if (f) f.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
    if (act === "add") { const f = $("pfForm"); if (!f) return; if (window.DTD.folds) window.DTD.folds.open(f); f.scrollIntoView({ behavior: "smooth", block: "center" }); $("pfSym").focus({ preventScroll: true }); return; }
    if (act === "cancel") { editId = null; return render(); }
    if ((act === "lotbuy" || act === "lotsell") && h) { const kind = act === "lotbuy" ? "buy" : "sell"; trade = trade && trade.id === id && trade.kind === kind ? null : { id, kind }; render(); const f = document.querySelector("form.pf-trade input[name=q]"); if (f) f.focus(); return; }
    if (act === "tradecancel") { trade = null; return render(); }
    if (act === "del" && h) { if (confirm(`${nameOf(h.sym)} aus dem Depot entfernen?`)) { list = list.filter(x => x.id !== id); open.exit.delete(id); open.news.delete(id); open.chart.delete(id); save(); render(); } return; }
    if (act === "notify") { Notification.requestPermission().then(paint); return; }
    if (act === "ntfy-topic") {
      if (store.get(NTFY_KEY, "") && !confirm("Neuen Kanalnamen erzeugen? Dann müssen Sie ihn in der App neu abonnieren und das Secret NTFY_TOPIC ersetzen.")) return;
      store.set(NTFY_KEY, newTopic()); pushOpen = true; paint();
      const f = $("pfTopic"); if (f) { f.focus(); f.select(); }
      return;
    }
    if (act === "ntfy-copy") { const t = String(store.get(NTFY_KEY, "") || ""); if (t) copyOut(t, () => note("Kanalname kopiert – in der App ntfy abonnieren und auf GitHub als Secret NTFY_TOPIC eintragen."), $("pfTopic")); return; }
    if (act === "ntfy-list") {
      const text = pushList();
      store.set(PUSH_COPIED, text); pushOpen = true; pushText = text;
      copyOut(text, () => { pushText = ""; paint(); note("Push-Liste kopiert – auf GitHub als Secret PUSH_WATCH eintragen (oder ersetzen)."); }, $("pfPushText"));
      return;
    }
    if (act === "tr-import") { const f = $("trFile"); if (f) f.click(); return; }
    if (act === "depot-link") { if (window.DTD.openDepotLink) window.DTD.openDepotLink(); return; }
    if (act === "backup") return downloadBackup();
    if (act === "restore") return pickBackup();
    if (act === "undo-restore") return undoRestore();
    if (act === "export" || act === "claude") {
      const lines = list.map(x => [x.sym, String(x.buy).replace(".", ","), x.qty ? String(x.qty).replace(".", ",") : "", x.date || "", x.stop ? String(x.stop).replace(".", ",") : "", x.note.replace(/;/g, ",")].join("; ").replace(/(; )+$/, ""));
      const text = act === "claude"
        ? `Depot für die Benachrichtigungen:\n${list.map(x => `- ${x.sym}: Kauf ${price(x.buy)}${currency(x.sym) ? ` ${currency(x.sym)}` : ""}${x.qty ? `, ${fmt(x.qty, x.qty % 1 ? 2 : 0)} Stück` : ""}${x.date ? `, gekauft am ${dDate(x.date)}` : ""}${x.stop ? `, Stop ${price(x.stop)}` : ""}`).join("\n")}`
        : lines.join("\n");
      const ta = $("pfText");
      if (ta) ta.value = text;
      const done = () => note(act === "claude" ? "Kopiert – jetzt im Claude-Chat einfügen und senden." : "Liste kopiert.");
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => { if (ta) { ta.select(); note("Bitte den Text im Feld markieren und kopieren."); } });
      else if (ta) { ta.select(); note("Bitte den Text im Feld markieren und kopieren."); }
      if (act === "claude" && ta) ta.closest("details").open = true;
      return;
    }
    if (act === "import") {
      const ta = $("pfText"), added = [];
      for (const line of String(ta ? ta.value : "").split(/\r?\n/)) {
        const [s, b2, q, d, st, ...note] = line.replace(/^[-•]\s*/, "").split(";").map(v => v.trim());
        const sym = (s || "").toUpperCase(), buy = num(b2);
        if (!SYM.test(sym) || !(buy > 0) || list.some(x => x.sym === sym && x.buy === buy)) continue;
        const rec = { id: `p${Date.now().toString(36)}${added.length}`, sym, buy, qty: num(q) > 0 ? num(q) : null, date: /^\d{4}-\d{2}-\d{2}$/.test(d || "") ? d : null, stop: num(st) > 0 ? num(st) : null, note: note.join(", ").slice(0, 200) };
        list.push(rec); added.push(sym);
      }
      if (added.length && ta) ta.value = "";
      save(); render();
      note(added.length ? `${added.length} Aktie(n) hinzugefügt: ${added.join(", ")}` : "Keine neuen gültigen Zeilen gefunden.");
    }
  });
  const note = msg => toast("Depot", msg, 5000);

  async function load(force = false) {
    if (loading || (stocks && !force)) { if (stocks) render(); return; }
    loading = true;
    if (!stocks) render();
    // gemeinsamer Lader (data.js): Aktien, Regeln der Kaufideen (swing) und Firmen nur einmal übers Netz für alle Bereiche
    const S = window.DTD.shared;
    const [next, , f] = await Promise.all([S.load("stocks", force), S.load("swing", force), firms ? Promise.resolve(firms) : S.load("firms")]);
    if (next && Array.isArray(next.items)) stocks = next;
    if (list.some(h => currency(h.sym) && currency(h.sym) !== "EUR") && !S.get("fx")) S.load("fx").then(d => { if (d) render(); });
    if (f && f.firms) firms = f;
    loading = false;
    render();
    // Rechenmodell für das Depot-Risiko: nur diese Karte neu zeichnen
    if (list.length && !S.get("model")) S.load("model").then(d => { const el = $("pfVol"); if (d && el) el.outerHTML = volCard(list.map(h => ({ h, x: item(h.sym) }))); });
    // Branchen und Gesamtnote für die Aufteilung
    if (window.DTD.scoreReady && !(window.DTD.scoreAll && window.DTD.scoreAll() && window.DTD.shared.get("fund"))) window.DTD.scoreReady().then(() => render());
  }
  // Für den Trade-Republic-Import (trimport.js): Währung der Kursdaten, EZB-Kurs am Tag und das Übernehmen fertiger Positionen.
  // Gleiche Kürzel werden ersetzt; der bisherige Stand bleibt 7 Tage erhalten („Rückgängig“ in importCard).
  window.DTD.pfCurrency = currency;
  window.DTD.pfRateOn = rateOn;
  // Mehrere Depots: Käufe und Verkäufe tragen ihr Depot (s). Ein Import aus Depot X ersetzt nur die X-Einträge der Werte in der
  // Datei – Einträge aus anderen Depots bleiben, so ergibt sich je Wert eine gemeinsame Position. Von Hand eingetragene Käufe
  // desselben Werts werden ersetzt (trimport.js fragt vorher). drop: in der Datei ganz verkaufte Werte – ihre X-Einträge fallen weg.
  window.DTD.pfImport = (recs, from, src = "", drop = []) => {
    let before = null;
    try { before = localStorage.getItem(KEY); } catch { /* egal */ }
    try { localStorage.setItem(BK_UNDO, JSON.stringify({ at: new Date().toISOString(), from, data: { [KEY]: before } })); } catch { /* ohne Rückweg */ }
    const tag = /^[a-z]{2}$/.test(src) ? src : "", stamp = Date.now().toString(36);
    const otherDepot = l => !!l.s && l.s !== tag, fromHere = l => !!tag && l.s === tag;
    const AUTO = /^(Trade Republic|Scalable Capital|anderes Depot)( \+ (Trade Republic|Scalable Capital|anderes Depot))* · [A-Z]{2}[A-Z0-9]{10}$/;
    const out = list.slice();
    let added = 0, merged = 0, replaced = 0;
    const place = (k, pos) => { if (pos.qty > 0) { if (k >= 0) out[k] = pos; else out.push(pos); } else if (k >= 0) out.splice(k, 1); };
    (Array.isArray(recs) ? recs : []).forEach((r, i) => {
      const sym = String(r && r.sym || "").toUpperCase();
      const mark = l => (tag ? { ...l, s: tag } : l), lots = cleanTrades(r && r.lots).map(mark), sells = cleanTrades(r && r.sells).map(mark);
      if (!SYM.test(sym) || !lots.length) return;
      const k = out.findIndex(h => h.sym === sym), h = k >= 0 ? out[k] : null;
      const keepL = h && h.lots ? h.lots.filter(otherDepot) : [], keepS = h && h.sells ? h.sells.filter(otherDepot) : [];
      if (h) { if (keepL.length) merged++; else replaced++; }
      const all = [...keepL, ...lots], depots = [...new Set(all.map(l => DEPOT[l.s]).filter(Boolean))];
      const isin = /[A-Z]{2}[A-Z0-9]{10}$/.exec(String(r.note || "")), auto = depots.length && isin ? `${depots.join(" + ")} · ${isin[0]}` : String(r.note || "");
      const note = h && h.note && !AUTO.test(h.note) ? h.note : auto.slice(0, 200);
      const sl = [...keepS, ...sells];
      place(k, derive({ id: h ? h.id : `p${stamp}t${i}`, sym, buy: all[0].p, qty: null, date: null, stop: h ? h.stop : null, note, lots: all, ...(sl.length ? { sells: sl } : {}) }));
      added++;
    });
    for (const sym of Array.isArray(drop) ? drop : []) {
      const k = out.findIndex(h => h.sym === sym && h.lots && h.lots.some(fromHere));
      if (k < 0) continue;
      const h = out[k], lots = h.lots.filter(l => !fromHere(l)), sells = (h.sells || []).filter(l => !fromHere(l));
      if (!lots.length) { out.splice(k, 1); continue; }
      const { sells: _old, ...rest } = h, isin = /[A-Z]{2}[A-Z0-9]{10}$/.exec(h.note || ""), depots = [...new Set(lots.map(l => DEPOT[l.s]).filter(Boolean))];
      const note = AUTO.test(h.note || "") && isin && depots.length ? `${depots.join(" + ")} · ${isin[0]}` : h.note;
      place(k, derive({ ...rest, note, lots, ...(sells.length ? { sells } : {}) }));
    }
    list = out;
    save(); render();
    return { added, merged, replaced };
  };
  // Orders aus Mitteilungen des Brokers (budget-import.js): { sym, side, q, p, cur, d }. Der Preis wird zum EZB-Kurs des Tages in die
  // Währung der Börse umgerechnet, Euro-Preise bleiben als Kaufpreis erhalten. undo() stellt das Depot wieder her wie davor.
  function orderPrice(o) {
    const own = currency(o.sym), r = c => rateOn(c, o.d) || rateOn(c, null);
    if (!own) return { err: "Währung der Börse unklar" };
    if (o.cur === own) return { p: o.p };
    return r(o.cur) && r(own) ? { p: Math.round(o.p / r(o.cur) * r(own) * 1e4) / 1e4, ...(o.cur === "EUR" ? { e: o.p } : {}) } : { err: "Wechselkurs fehlt" };
  }
  window.DTD.pfHasTrade = o => list.some(h => h.sym === o.sym && (o.side === "sell" ? h.sells || [] : withLots(h).lots).some(l => Math.abs((l.q || 0) - o.q) < 1e-6 && l.d && Math.abs(Date.parse(l.d) - Date.parse(o.d)) <= 864e5));
  window.DTD.pfTrades = orders => {
    const done = [], bad = [], notes = [], before = list.slice();
    for (const o of orders.slice().sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0))) {
      const P = orderPrice(o), h = list.find(x => x.sym === o.sym), t = { q: o.q, p: P.p, d: o.d, t: Date.now(), ...(P.e ? { e: P.e } : {}) };
      const err = P.err || (h && !(h.qty > 0) ? "Stückzahl fehlt im Depot" : !h && o.side === "sell" ? "nicht im Depot" : "");
      const r = err ? { err } : h ? book(h, { ...t, side: o.side }) : (list.push(derive({ id: `p${Date.now().toString(36)}n${done.length}`, sym: o.sym, buy: P.p, qty: o.q, date: o.d, stop: null, note: "", lots: [t] })), {});
      if (r.j) notes.push(r.j);
      if (r.err) bad.push({ ...o, err: r.err }); else done.push(o);
    }
    save(); render();
    return { done, bad, undo: () => { list = before; save(); render(); if (notes.length) window.DTD.dropJournal(notes); } };
  };
  // Für die Assistentin (assistant.js): Stand jeder Position nach denselben Regeln wie auf dieser Seite – Euro-Werte, Anteil am
  // Depot, Signal (halten, Stop, Verkauf prüfen), Risiko und Hinweise. Bleibt im Browser; was davon an die KI geht, regelt Mia.
  window.DTD.pfSnapshot = () => {
    const S = window.DTD.shared;
    const rows = list.map(h => {
      const x = S ? S.item(h.sym) : null, e = x ? euro(h, x) : null, v = x ? verdict(h, x) : null, r = x ? risk(x, profile(h.sym)) : null;
      return { sym: h.sym, name: (x && x.name) || h.sym, cur: currency(h.sym), qty: h.qty, buy: h.buy, stop: h.stop, x, eur: e,
        pl: e ? e.pct : x && Number.isFinite(x.last) ? (x.last / h.buy - 1) * 100 : null,   // in Euro, wenn bekannt
        verdict: v ? { key: v.key, label: v.label, cls: v.cls, text: v.text, stop: v.stop, via: v.via, line: v.line, why: v.why || null, short: v.short || null } : null, gone: x ? null : gone(h.sym), risk: r ? { label: r.label, plain: r.plain } : null,
        alerts: alerts(h, x).map(a => ({ level: a.level, text: a.text })), depots: [...new Set((h.lots || []).map(l => DEPOT[l.s]).filter(Boolean))] };
    });
    const E = rows.filter(r => r.eur), value = E.reduce((a, r) => a + r.eur.value, 0), cost = E.reduce((a, r) => a + r.eur.cost, 0);
    const out = S ? toExit(list.map(h => ({ h, x: S.item(h.sym) }))) : null;
    for (const r of rows) r.weight = r.eur && value > 0 ? r.eur.value / value * 100 : null;
    return { rows, value: E.length ? value : null, cost: E.length ? cost : null, gain: E.length ? value - cost : null, pct: E.length && cost > 0 ? (value / cost - 1) * 100 : null,
      exit: out && out.pct !== null ? { loss: out.sum, pct: out.pct, n: out.n } : null, missing: rows.length - E.length, fx: fxData() ? fxData().last : null };
  };
  window.DTD.pfTotal = () => { const S = window.DTD.shared, rows = list.map(h => ({ h, x: S.item(h.sym) })).filter(r => r.x); return rows.length ? totalHead(rows) : ""; };
  window.DTD.startPortfolio = () => load(false);
  window.DTD.reloadPortfolio = () => load(true);
  window.DTD.portfolioCount = () => list.length;
  // neuer oder gelöschter Trade im Journal: nur den Steuer-Schätzer neu rechnen
  window.addEventListener("dtd:journal", drawTax);
  window.addEventListener("dtd:pf-view", render);   // Liste oder Kacheln
  window.addEventListener("dtd:view", e => {
    if (e.detail === "journal") { drawTax(); if (list.length && !stocks) load(false); }
    if (e.detail === "portfolio" && stocks) render();   // Haushalt, Watchlist oder Risiko können sich inzwischen geändert haben
  });
  // Mit Bestand gleich beim Öffnen der Seite die Hinweise rechnen (Zahl am Reiter, Browser-Meldungen)
  if (list.length) setTimeout(() => { if (!stocks) load(false); }, 1500);   // ist das Depot offen, hat es selbst schon geladen
})();
