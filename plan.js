// ---------- Einstiegsplan: wann und mit wie viel einsteigen (Watchlist, Mia) ----------
// Regeln wie bei den Kaufideen (scripts/swing-planner.mjs, Werte aus data/swing.json): Kauf nur im Aufwärtstrend, Einstieg nahe
// dem 50-Tage-Schnitt, Stop 3 Schwankungsbreiten (ATR) unter dem Kauf, Verkauf unter der Verkaufslinie (200-Tage-Schnitt). Betrag:
// Greift der Stop, verlieren Sie höchstens 1 % des Depots (einstellbar 0,5 / 1 / 2 %), und höchstens 10 % des Depots stecken in einer
// Aktie – spekulative Zukunftsfirmen mit halb so viel. Grundlage ist der Depotwert in Euro oder ein selbst eingetragenes Kapital.
// Alles wird nur in diesem Browser gerechnet; Einstellungen liegen unter dtd-plan (ohne Beträge des Depots).
(() => {
  const S = window.DTD.shared;
  const KEY = "dtd-plan";
  const R0 = { zoneLow: -0.5, zoneHigh: 2, extended: 3, atHigh: -0.5, nearHigh: -3, stopAtr: 3, maxStopPct: 20, reclaimMax: -3, earnDays: 10 };
  const RISKS = [0.5, 1, 2], MAXES = [5, 10, 15, 20];

  function cfg() {
    const c = store.get(KEY, {}) || {};
    return {
      risk: RISKS.includes(c.risk) ? c.risk : 1,
      max: MAXES.includes(c.max) ? c.max : 10,
      capital: Number.isFinite(c.capital) && c.capital >= 100 && c.capital <= 1e8 ? Math.round(c.capital) : null,
    };
  }
  function setCfg(p) {
    const next = { ...cfg(), ...p };
    if (next.capital !== null && !(Number.isFinite(next.capital) && next.capital >= 100 && next.capital <= 1e8)) next.capital = null;
    store.set(KEY, next);
    window.dispatchEvent(new CustomEvent("dtd:plan"));
    return cfg();
  }
  // Regeln aus swing.json, wenn geladen (nur bekannte Zahlen), sonst die Werte des Planers
  function rules() {
    const sw = S.get("swing"), r = { ...R0 };
    if (sw && sw.rules) for (const k of Object.keys(R0)) if (Number.isFinite(sw.rules[k])) r[k] = sw.rules[k];
    return r;
  }

  const px = x => (!Number.isFinite(x) ? null : x >= 1 ? Math.round(x * 100) / 100 : Math.round(x * 10000) / 10000);
  const r2 = x => (Number.isFinite(x) ? Math.round(x * 100) / 100 : null);
  const avgFrom = (last, d) => (Number.isFinite(last) && Number.isFinite(d) ? last / (1 + d / 100) : null);
  const todayIso = () => new Date().toISOString().slice(0, 10);
  const days = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);

  function trend(x) {
    const s50 = avgFrom(x.last, x.d50), s200 = avgFrom(x.last, x.d200);
    if (![x.last, x.atr, s50, s200].every(Number.isFinite) || !(x.atr > 0) || !(x.last > 0)) return { kind: "nodata", s50, s200 };
    const momUp = Number.isFinite(x.mom) && x.mom > 0, momDown = Number.isFinite(x.mom) && x.mom < 0;
    if (x.d200 > 0 && s50 > s200 && momUp) return { kind: "up", s50, s200 };
    if (x.d200 < 0 && (s50 < s200 || momDown)) return { kind: "down", s50, s200 };
    return { kind: "flat", s50, s200 };
  }
  // Zustand und Marken für eine Aktie – gleiche Rechnung wie setupFor im Planer
  function setupFor(x, R, today = todayIso()) {
    const t = trend(x);
    const out = { state: { nodata: "nodata", down: "avoid", flat: "watch", up: null }[t.kind], s50: px(t.s50), s200: px(t.s200), why: t.kind === "flat" ? "flat" : null };
    if (t.kind === "up") {
      const ext = (x.last - t.s50) / x.atr;
      let E;
      out.ext = r2(ext);
      if (ext >= R.zoneLow && (ext <= R.zoneHigh || (ext <= R.extended && x.dHi52 >= R.atHigh))) { out.state = "buy"; out.entryType = "market"; E = x.last; }
      else if (ext < R.reclaimMax) { out.state = "watch"; out.why = "correction"; }
      else if (ext < R.zoneLow) { out.state = "alert"; out.why = "reclaim"; out.entryType = "alert"; E = t.s50; }
      else if (ext <= R.extended && x.dHi52 >= R.nearHigh && Number.isFinite(x.hi52)) { out.state = "alert"; out.why = "high"; out.entryType = "alert"; E = Math.max(x.hi52, x.last); }
      else { out.state = "wait"; out.entryType = "limit"; E = t.s50 + R.zoneHigh * x.atr; }
      const risk = R.stopAtr * x.atr;
      if (E !== undefined && !(risk / E * 100 <= R.maxStopPct)) { out.state = "watch"; out.why = "volatile"; delete out.entryType; }
      else if (E !== undefined) Object.assign(out, { entry: px(E), stop: px(E - risk), stopPct: r2(-risk / E * 100) });
    }
    const d = x.earn && x.earn.date ? days(today, x.earn.date) : null;
    out.earnSoon = d !== null && d >= 0 && d <= R.earnDays ? x.earn.date : null;
    // Hauchdünn am 200-Tage-Schnitt kippt das Signal von Tag zu Tag (SPY „Finger weg“, VOO „Kaufzone“) – das sagen wir dazu
    out.edge = Number.isFinite(x.d200) && Math.abs(x.d200) < 1 && (out.state === "buy" || out.state === "avoid");
    return out;
  }

  // Grundlage für den Betrag: eigenes Kapital (Einstellung) oder der Depotwert in Euro
  function base() {
    const c = cfg();
    if (c.capital) return { value: c.capital, src: "manual" };
    const snap = depot();
    return snap && snap.value > 0 ? { value: snap.value, src: "depot" } : { value: null, src: "none" };
  }
  // Depot-Stand kurz merken: Listen fragen ihn für jede Aktie ab
  let seen = null;
  function depot() {
    if (!seen || Date.now() - seen.t > 300) seen = { t: Date.now(), v: window.DTD.pfSnapshot ? window.DTD.pfSnapshot() : null };
    return seen.v;
  }
  // Was von dieser Aktie schon im Depot liegt (in Euro) – die Obergrenze gilt für alles zusammen
  const held = sym => { const s = depot(), r = s && s.rows ? s.rows.find(y => y.sym === sym) : null; return r && r.eur && r.eur.value > 0 ? r.eur.value : 0; };
  const role = sym => { const s = S.setup(sym); if (s && s.role) return s.role; const f = S.get("firms"); return f && f.firms && f.firms[sym] ? f.firms[sym].role || null : null; };
  const currency = sym => (window.DTD.pfCurrency ? window.DTD.pfCurrency(sym) : /\./.test(sym) ? "" : "USD");
  function size(p, sym) {
    if (!(p.entry > 0) || !(p.stopPct < 0)) return null;
    const b = base();
    if (!b.value) return { need: true };
    const c = cfg(), spec = role(sym) === "spec";
    const want = b.value * c.risk / 100 * (spec ? 0.5 : 1), cap = b.value * c.max / 100 * (spec ? 0.5 : 1);
    const have = held(sym), room = Math.max(0, cap - have);
    if (have > 0 && room < cap / 10) return { full: true, held: have, part: have / b.value * 100, spec, risk: c.risk, max: c.max, src: b.src };
    const eur = Math.min(want / (-p.stopPct / 100), room);
    const cur = currency(sym), rate = cur === "EUR" ? 1 : cur && window.DTD.pfRateOn ? window.DTD.pfRateOn(cur, null) : null;
    const priceEur = rate > 0 ? p.entry / rate : null;
    return { eur: Math.round(eur), loss: Math.round(eur * -p.stopPct / 100), capped: eur >= room - 0.5, held: have, spec, qty: priceEur ? eur / priceEur : null, priceEur, cur, risk: c.risk, max: c.max, src: b.src };
  }

  // Plan für eine Aktie: Zustand, Marken, Betrag, Text und vorgeschlagener Kursalarm
  function get(sym) {
    const x = S.item(sym);
    if (!x) return { sym, state: "nodata", x: null };
    const p = setupFor(x, rules()), kind = S.kind(x);
    const out = { sym, name: x.name || sym, x, kind, ...p }, bare = { sym, name: out.name, x, kind, why: kind, s50: p.s50, s200: p.s200, size: null, alarm: null };
    if (S.noHold(x)) return { ...bare, state: "avoid" };   // gehebelt oder Terminkontrakte: weder Einstieg noch Marken
    out.size = size(out, sym);
    out.alarm = alarmFor(out);
    // Breite Fonds, Anleihen, Geldmarkt: langfristig jederzeit. Der kurzfristige Plan bleibt als „trade“ zum Nachsehen
    return S.isLong(x) ? { ...bare, state: "long", trade: out } : out;
  }
  function alarmFor(p) {
    if (!(p.entry > 0)) return null;
    if (p.state === "wait") return { dir: "down", price: p.entry, note: "Einstieg: Limit erreicht" };
    if (p.state === "alert" && p.why === "reclaim") return { dir: "up", price: p.entry, note: "Einstieg: zurück über dem 50-Tage-Schnitt" };
    if (p.state === "alert" && p.why === "high") return { dir: "up", price: p.entry, note: "Einstieg: Ausbruch über das Jahreshoch" };
    if (p.state === "buy") return { dir: "down", price: p.stop, note: "Stop nach dem Kauf" };
    return null;
  }

  const price = x => (!Number.isFinite(x) ? "–" : x >= 1000 ? fmt(x, 0) : x >= 1 ? fmt(x, 2) : fmt(x, 4));
  // Kurs in Euro, wie ihn Trade Republic und Scalable anzeigen (EZB-Kurs); null, wenn der Wechselkurs fehlt
  const inEur = (sym, v) => { const c = currency(sym), r = c === "EUR" ? 1 : c && window.DTD.pfRateOn ? window.DTD.pfRateOn(c, null) : null; return r > 0 && Number.isFinite(v) ? v / r : null; };
  // „187,22 $ ≈ 159,30 €“ – ohne Umrechnung nur der Kurs der Börse
  const dual = (sym, v) => { const c = currency(sym) || "", e = c === "EUR" ? null : inEur(sym, v); return `<b class="num">${price(v)}${c ? `\u00a0${SIGN[c] || c}` : ""}</b>${e !== null ? ` <span class="muted num">≈\u00a0${price(e)}\u00a0€</span>` : ""}`; };
  const sign = sym => { const c = currency(sym) || ""; return c ? `\u00a0${SIGN[c] || c}` : ""; };
  const eur = v => `${fmt(v, 0)}\u00a0€`;
  const dDate = iso => new Date(`${String(iso).slice(0, 10)}T12:00:00Z`).toLocaleDateString("de-AT", { day: "numeric", month: "long" });
  const SIGN = { USD: "$", EUR: "€", GBP: "£", GBX: "Pence" };
  // Kurze Angabe für Listen: „ca. 968 €“ oder „genug davon“
  const amount = p => { const z = p && p.size; return !z || z.need || !/^(buy|wait|alert)$/.test(p.state) ? "" : z.full ? "genug davon" : `ca.\u00a0${eur(z.eur)}`; };
  const LABEL = { buy: ["Jetzt in der Kaufzone", "green"], wait: ["Limit-Order", "yellow"], alert: ["Alarm setzen", "yellow"], watch: ["Beobachten", ""], avoid: ["Finger weg", "red"], nodata: ["Zu wenig Daten", ""] };
  const LONG = { broad: ["Langfristig jederzeit", "green"], bond: ["Für den ruhigen Teil", ""], cash: ["Zum Parken", ""] };
  const etf = p => !!p.x && p.x.type === "ETF", never = p => p.state === "avoid" && (p.why === "geared" || p.why === "roll");
  const label = p => (p.state === "long" ? LONG[p.kind] : never(p) ? ["Nichts zum Halten", "red"] : p.state === "avoid" && p.edge ? ["Abwarten", "yellow"] : p.state === "avoid" && etf(p) ? ["Abwärtstrend", "red"] : LABEL[p.state] || LABEL.nodata);
  // Kurzer Satz: wann einsteigen
  function when(p) {
    const code = currency(p.sym) || "", cur = p.x && code ? `\u00a0${SIGN[code] || code}` : "";
    if (never(p)) return p.why === "geared" ? "Gehebelt oder umgekehrt, und zwar nur für jeweils einen Tag. Über Wochen frisst das Auf und Ab den Wert auf, auch wenn der Markt am Ende gleich steht." : "Der Fonds hält Terminkontrakte und muss sie laufend gegen neue tauschen. Das kann über Monate viel kosten, auch wenn der Preis gleich bleibt.";
    switch (p.state) {
      case "long": return p.kind === "broad" ? "Bei einem breiten ETF müssen Sie nicht auf den besten Moment warten: Sofort anlegen brachte in rund zwei von drei Fällen mehr als aufteilen."
        : `${p.kind === "cash" ? "Ein Parkplatz für Geld, verzinst nahe am Leitzins. Der Zeitpunkt spielt keine Rolle." : "Anleihen sind der ruhige Teil des Vermögens. Wie viel davon passt, sagt Ihre Aufteilung, nicht der Kurs von heute."}${code === "USD" ? " Achtung, in Dollar: Der Wechselkurs kann mehr ausmachen als die Zinsen." : ""}`;
      case "buy": return p.earnSoon ? `In der Kaufzone – aber am ${dDate(p.earnSoon)} kommen Zahlen. Besser danach einsteigen.` : p.edge ? `In der Kaufzone, aber nur hauchdünn über dem 200-Tage-Schnitt. Ein paar Tage abwarten oder klein anfangen.` : `Jetzt einsteigen möglich: Kurs ${price(p.x.last)}${cur} liegt in der Kaufzone.`;
      case "wait": return `Schon weit gelaufen – Limit-Kauf bei ${price(p.entry)}${cur} (heute ${price(p.x.last)}).`;
      case "alert": return p.why === "high" ? `Kurz vor dem Jahreshoch – Einstieg, wenn der Kurs über ${price(p.entry)}${cur} steigt.` : `Unter den 50-Tage-Schnitt gerutscht – Einstieg, wenn der Kurs wieder über ${price(p.entry)}${cur} steigt.`;
      case "watch": return p.why === "correction" ? "Starke Korrektur im Aufwärtstrend – noch nicht kaufen, abwarten." : p.why === "volatile" ? "Schwankt gerade zu stark (der Stop läge über 20 % entfernt) – lieber abwarten." : "Trend noch nicht bestätigt – beobachten.";
      case "avoid": return p.edge ? "Der Kurs liegt genau am 200-Tage-Schnitt. Abwarten, in welche Richtung er sich löst." : etf(p) ? "Für einen kurzfristigen Kauf ungeeignet, solange der Trend nach unten zeigt." : "Der Kurs ist im Abwärtstrend. Abwarten, bis er dreht.";
      default: return "Zu wenig Kursdaten für einen Plan.";
    }
  }
  // Satz: mit wie viel
  function howMuch(p) {
    const z = p.size;
    if (p.state === "long" && p.kind === "broad") return `Mit wie viel, bestimmt Ihre Aufteilung zwischen Aktien und Reserve. Die Grenze von ${fmt(cfg().max, 0)} % je Aktie gilt hier nicht, denn ein breiter ETF streut selbst.`;
    if (!z) return "";
    if (z.need) return "Für den Betrag fehlt der Depotwert – tragen Sie Ihr Depot ein oder geben Sie bei Mia unter Einstellungen Ihr Kapital an.";
    if (z.full) return `Davon haben Sie genug: ${fmt(z.part, 0)} % des ${z.src === "manual" ? "Kapitals" : "Depots"}. Mehr als ${z.spec ? fmt(z.max / 2, 1) : z.max} % sollen nicht in einer Aktie stecken.`;
    const qty = Number.isFinite(z.qty) ? ` (≈ ${fmt(z.qty, z.qty >= 10 ? 0 : z.qty >= 1 ? 1 : 2)} Stück)` : "";
    return `Betrag: ca. ${eur(z.eur)}${qty}. Stop bei ${price(p.stop)} (${fmt(p.stopPct, 1)} %) – greift er, verlieren Sie rund ${eur(z.loss)}${z.capped ? `, gedeckelt auf ${z.spec ? fmt(z.max / 2, 1) : z.max} % des ${z.src === "manual" ? "Kapitals" : "Depots"}` : ` = ${fmt(z.spec ? z.risk / 2 : z.risk, 1)} % des ${z.src === "manual" ? "Kapitals" : "Depots"}`}${z.spec ? " (spekulativ: halbes Risiko)" : ""}. Verkaufen, wenn der Kurs unter der Verkaufslinie schließt (heute ${price(p.s200)}).`;
  }
  // Kursalarm aus dem Plan anlegen (Watchlist → Kursalarme)
  function setAlarm(sym) {
    const p = get(sym);
    if (!p.alarm || !window.DTD.addAlarm) return null;
    const ok = window.DTD.addAlarm(sym, p.alarm.dir, p.alarm.price, p.alarm.note);
    return ok ? p.alarm : null;
  }
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-plan-alarm]");
    if (!b) return;
    e.preventDefault();
    const a = setAlarm(b.dataset.planAlarm);
    if (a) { toast("Kursalarm gesetzt", `${b.dataset.planAlarm}: ${a.dir === "up" ? "über" : "unter"} ${price(a.price)} – ${a.note}.`, 4000); b.disabled = true; b.textContent = "Alarm gesetzt ✓"; }
    else toast("Kursalarm", "Für diese Aktie gibt es gerade keinen sinnvollen Alarm.", 3500);
  });

  for (const ev of ["dtd:portfolio", "dtd:shared"]) window.addEventListener(ev, () => { seen = null; });   // neue Kurse oder Wechselkurse
  window.DTD.plan = { get, cfg, setCfg, base, when, howMuch, amount, label, setAlarm, setupFor, rules, inEur, dual, sign, RISKS, MAXES };
})();
