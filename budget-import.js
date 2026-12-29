// ---------- Haushaltsbuch: Kontoauszug als CSV einlesen ----------
// Die Datei wird nur in diesem Browser gelesen – nichts wird hochgeladen. Banken beschreiben ihr Format nicht öffentlich und nicht
// einheitlich; darum erkennt der Import Zeichensatz, Trennzeichen, Kopfzeile (auch weiter unten oder gar keine) und die Spalten
// selbst, und jede Zuordnung lässt sich im Fenster ändern. Buchungen werden nach Händler zusammengefasst; Kategorien kommen aus den
// Stichwörtern und den eigenen Zuordnungen (budget.js). Schon Eingetragenes (Prüfwert der Buchung oder gleicher Betrag an ähnlichem
// Tag), Umbuchungen zwischen eigenen Konten, stornierte Zeilen und fremde Währungen werden ausgelassen. Übernommen wird erst nach
// einem Klick; der letzte Import lässt sich zurücknehmen.
(() => {
  const B = window.DTD.budget, T = window.DTD.trImport;
  const MAX_BYTES = 5e6, MAX_ROWS = 10000;
  const FIELDS = ["date", "amount", "minus", "plus", "who", "from", "text", "cur", "sign", "state"];
  const LABEL = { date: "Datum", amount: "Betrag", minus: "Ausgang (Soll)", plus: "Eingang (Haben)", who: "Empfänger", from: "Auftraggeber", text: "Buchungstext", cur: "Währung", sign: "Soll/Haben-Zeichen", state: "Status" };
  // Spaltennamen nach Vorrang, normalisiert (klein, ohne Umlautpunkte und Sonderzeichen)
  const SYN = {
    date: ["buchungsdatum", "buchungstag", "datum", "bookingdate", "date", "completeddate", "starteddate", "valutadatum", "valuta", "valuedate", "wertstellung", "datetime", "zeitpunkt"],
    amount: ["betrag", "betrageur", "betragineur", "betragineuro", "amount", "amounteur", "umsatz", "umsatzeur", "umsatzineur", "netto", "brutto"],
    minus: ["soll", "solleur", "belastung", "lastschrift", "debit", "ausgang", "ausgaben", "paidout", "moneyout"],
    plus: ["haben", "habeneur", "gutschrift", "credit", "eingang", "einnahmen", "paidin", "moneyin"],
    who: ["partnername", "zahlungsempfangerin", "zahlungsempfanger", "empfangername", "empfanger", "beguenstigterzahlungspflichtiger", "begunstigterzahlungspflichtiger", "auftraggeberempfanger", "auftraggeberbegunstigter", "payee", "partner", "merchant", "handler", "counterparty", "name", "description", "beschreibung"],
    from: ["auftraggebername", "zahlungspflichtiger", "auftraggeber", "payer"],
    text: ["buchungstext", "verwendungszweck", "buchungsinfo", "zahlungsgrund", "zahlungsreferenz", "paymentreference", "umsatztext", "bookingtext", "text", "details", "reference", "notiz", "vorgang", "umsatztyp"],
    cur: ["wahrung", "waehrung", "currency", "ccy"],
    sign: ["sollhaben", "sollhabenkennzeichen", "sh", "debitcredit", "creditdebit", "kennzeichen"],
    state: ["status", "state", "zustand"],
  };
  const normH = s => String(s || "").replace(/ß/g, "ss").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const VOID = /cancel|storn|reject|abgelehnt|fail|expired|pending|declined|revert|vorgemerkt|offen/i;
  // Umbuchungen zwischen eigenen Konten sind keine Ausgabe
  const OWN = /\b(umbuchung|eigenubertrag|ubertrag|kontoubertrag|eigenes konto|eigene konten|top-?up|aufladung|exchanged to|to pocket|from pocket|kreditkartenabrechnung|kreditkarten-?abrechnung|abrechnung kreditkarte)\b/;
  const eur = (v, d = 0) => `${fmt(v, d)}\u00a0€`;
  const words = (n, one, many) => `${fmt(n, 0)} ${n === 1 ? one : many}`;
  const day = iso => new Date(`${iso}T12:00:00`).toLocaleDateString("de-AT", { day: "numeric", month: "short", year: "numeric" });

  // ---------- Lesen ----------
  function decode(buf) {
    const b = new Uint8Array(buf), zero = (() => { let odd = 0, even = 0; const n = Math.min(b.length, 400); for (let i = 0; i < n; i++) if (!b[i]) { if (i % 2) odd++; else even++; } return n > 20 && odd > n / 5 ? "utf-16le" : n > 20 && even > n / 5 ? "utf-16be" : ""; })();
    if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(buf);
    if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder("utf-16be").decode(buf);
    if (zero) return new TextDecoder(zero).decode(buf);
    try { return new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch { return new TextDecoder("windows-1252").decode(buf); }
  }
  // Trennzeichen: das, was in den ersten Zeilen am häufigsten und gleichmäßigsten vorkommt
  function delimiter(text) {
    const L = text.split(/\r?\n/).filter(l => l.trim()).slice(0, 25).map(l => l.replace(/"[^"]*"/g, '""'));
    let best = ";", score = -1;
    for (const d of [";", ",", "\t", "|"]) {
      const n = L.map(l => l.split(d).length - 1), top = n.slice().sort((a, b) => a - b)[Math.floor(n.length / 2)] || 0, same = n.filter(x => x === top).length;
      const s = top ? same * 10 + Math.min(top, 12) - (d === "," && n.some((x, i) => /;/.test(L[i])) ? 40 : 0) : -1;
      if (s > score) { best = d; score = s; }
    }
    return best;
  }
  // Datum: wie im Depot-Import, dazu Uhrzeit dahinter und „31/12/2026“
  const toDay = s => { const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/.exec(String(s || "").trim()); return T.toDay(m ? `${m[1]}.${m[2]}.${m[3]}` : s); };
  const toNum = s => T.toNum(String(s ?? "").replace(/−/g, "-").replace(/^\+/, "").replace(/\s*(SOLL|HABEN)$/i, ""));
  const isMoney = s => /\d/.test(s) && /^[+\-−(]?[\d.,\s'’]+[)\-]?\s*(€|eur)?$/i.test(String(s).trim()) && toNum(s) !== null;
  function guess(header) {
    const h = header.map(normH), used = new Set(), map = {};
    for (const f of FIELDS) { map[f] = -1; for (const s of SYN[f]) { const i = h.findIndex((x, k) => x === s && !used.has(k)); if (i >= 0) { map[f] = i; used.add(i); break; } } }
    if (map.minus >= 0 && map.plus >= 0) map.amount = -1; else if (map.amount >= 0) { map.minus = -1; map.plus = -1; }
    return map;
  }
  const enough = m => m.date >= 0 && (m.amount >= 0 || m.minus >= 0 || m.plus >= 0);
  // Ohne Kopfzeile: Spalten am Inhalt erkennen (z. B. Datum;Text;Datum;Betrag;Währung)
  function byContent(rows) {
    const S = rows.slice(0, 60), n = Math.max(...S.map(r => r.length)), col = i => S.map(r => r[i] || ""), share = (i, f) => { const c = col(i).filter(Boolean); return c.length ? c.filter(f).length / S.length : 0; };
    const map = Object.fromEntries(FIELDS.map(f => [f, -1])), idx = Array.from({ length: n }, (_, i) => i);
    const dates = idx.filter(i => share(i, v => !!toDay(v)) > .8), money = idx.filter(i => !dates.includes(i) && share(i, v => isMoney(v) && /[.,]\d{1,2}\D*$/.test(v)) > .8);
    map.date = dates.length ? dates[0] : -1;
    const signed = money.filter(i => col(i).some(v => (toNum(v) || 0) < 0));
    map.amount = signed.length ? signed[0] : money.length ? money[0] : -1;
    const cur = idx.find(i => share(i, v => /^[A-Z]{3}$/.test(v)) > .8);
    map.cur = cur === undefined ? -1 : cur;
    const rest = idx.filter(i => !dates.includes(i) && !money.includes(i) && i !== map.cur && share(i, v => /^[A-Z]{2}\d{2}[\dA-Z ]{10,}$/.test(v)) < .8), len = i => col(i).reduce((a, v) => a + v.length, 0);
    const text = rest.sort((a, b) => len(b) - len(a))[0];
    map.text = text === undefined || !len(text) ? -1 : text;
    return map;
  }
  function read(text) {
    const delim = delimiter(text), rows = T.parseCsv(text, delim).slice(0, MAX_ROWS + 20);
    for (let i = 0; i < Math.min(rows.length, 15); i++) { const map = guess(rows[i]); if (enough(map)) return { delim, header: rows[i], rows: rows.slice(i + 1), map }; }
    const body = rows.filter(r => r.some(v => toDay(v)) && r.length > 1), map = body.length ? byContent(body) : guess([]);
    return { delim, header: null, rows: body, map };
  }

  // ---------- Händler aus dem Buchungstext ----------
  const NOISE = /\b(bezahlung|kartenzahlung|zahlung|karte|debit|mastercard|visa|maestro|bankomat|pos|atm|e-?comm|ecomm|online|sepa|lastschrift|gutschrift|uberweisung|überweisung|dauerauftrag|onlinebanking|online-banking|einzug|einzugsermachtigung|abbuchung|buchung|vom|dankt|sagt|danke|kd-?nr|kundennummer|rechnung|re-?nr|rnr|mandat|mandatsreferenz|mandatsnummer|zahlungsreferenz|verwendungszweck|auftraggeber|empfanger|empfänger|creditor|iban|bic|filiale|fil|um|uhr|am|kartennr|k\d+|p\d+|nr|ref|aut|at|de|gmbh|gesmbh|ges\.?m\.?b\.?h|ag|kg|og|co|eu|sarl|s\.a\.r\.l|b\.v|inc|ltd|llc|international)\b\.?/gi;
  const PLACE = /(\S\s+)(?:wien|graz|linz|salzburg|innsbruck|klagenfurt|austria|osterreich|österreich)$/i;
  const cap = s => s.split(" ").map((w, i) => (w !== w.toUpperCase() ? w : i && /^(zur|zum|der|die|das|und|am|im|bei)$/i.test(w) ? w.toLowerCase() : w.length > 3 ? w.charAt(0) + w.slice(1).toLowerCase() : w)).join(" ");
  function merchant(who, text) {
    let s = String(who || "").trim();
    const t = String(text || "");
    if (!s) { const m = /(?:Empfänger|Zahlungsempfänger|Auftraggeber|Begünstigter|Creditor)\s*:\s*([^:;|]{3,60}?)(?=\s+[A-ZÄÖÜ][\wäöüß-]*\s*:|[;|]|$)/.exec(t); s = m ? m[1] : t; }
    s = s.replace(/\b[A-Z]{2}\d{2}(?:\s?[\dA-Z]{4}){3,}\b/g, " ").replace(/\b\d{1,2}[.:]\d{2}(?:[.:]\d{2,4})?\b\.?/g, " ").replace(/\b[A-Z]{1,3}\/\d+/g, " ").replace(/\S*\d{3,}\S*/g, " ").replace(/[*\\|/_"]+/g, " ").replace(NOISE, " ").replace(/[^\p{L}\p{N}&'.+ -]/gu, " ").replace(/\s+/g, " ").replace(/^[\s.&+-]+|[\s.&+-]+$/g, "").trim();
    for (let i = 0; i < 2 && PLACE.test(s); i++) s = s.replace(PLACE, "$1").trim();
    const w = s.split(" ").filter(x => x.length > 1 || /[a-z]/i.test(x));
    return cap(w.slice(0, 3).join(" ")).slice(0, 40);
  }
  const hash = s => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36).padStart(8, "0"); };

  // Zeilen → Buchungen; ausgelassen wird gezählt und im Fenster gezeigt
  function entries(f, have = B.list()) {
    const M = f.map, cell = (r, k) => (M[k] >= 0 ? r[M[k]] || "" : ""), out = [], skip = { bad: 0, cur: 0, state: 0, own: 0, known: 0 }, seen = new Map(), hashes = new Set(have.map(e => e.h).filter(Boolean)), today = B.today();
    const manual = have.filter(e => !e.h).map(e => ({ e, used: false }));
    for (const r of f.rows.slice(0, MAX_ROWS)) {
      const d = toDay(cell(r, "date"));
      let v = null;
      if (M.minus >= 0 || M.plus >= 0) { const a = toNum(cell(r, "minus")), b = toNum(cell(r, "plus")); v = b ? Math.abs(b) : a ? -Math.abs(a) : null; }
      else { v = toNum(cell(r, "amount")); if (v && /^(s|soll|d|debit|lastschrift|belastung)$/i.test(cell(r, "sign"))) v = -Math.abs(v); }
      if (!d || !v || d > today) { skip.bad++; continue; }
      if (M.cur >= 0 && cell(r, "cur") && !/^(eur|€)$/i.test(cell(r, "cur"))) { skip.cur++; continue; }
      if (M.state >= 0 && VOID.test(cell(r, "state"))) { skip.state++; continue; }
      const t = v < 0 ? "out" : "in", who = (t === "in" ? cell(r, "from") : cell(r, "who")) || cell(r, "who") || cell(r, "from"), full = `${who} ${cell(r, "text")}`.trim(), a = Math.abs(v);
      const base = `${d}|${t}|${Math.round(a * 100)}|${B.fold(full).replace(/\s+/g, " ")}`, k = (seen.get(base) || 0) + 1;
      seen.set(base, k);
      const h = hash(`${base}|${k}`), n = merchant(who, cell(r, "text")) || B.label(t, t === "in" ? "sonst" : "other");
      if (hashes.has(h)) { skip.known++; continue; }
      // schon von Hand (±3 Tage) oder als Fixkosten (±5 Tage, ±2 %) eingetragen
      const near = manual.find(m => !m.used && m.e.t === t && (m.e.f ? Math.abs(m.e.a - a) <= Math.max(a * .02, .01) : Math.abs(m.e.a - a) < .005) && Math.abs((new Date(m.e.d) - new Date(d)) / 864e5) <= (m.e.f ? 5 : 3));
      if (near) { near.used = true; skip.known++; continue; }
      const own = OWN.test(B.fold(full));
      out.push({ t, a, d, n, h, own, c: B.catOf(n, t) || B.catOf(full, t) });
    }
    return { list: out, skip };
  }
  // Nach Händler gebündelt; zuerst, was noch keine Kategorie hat
  function groups(list) {
    const G = new Map();
    for (const e of list) { const k = `${e.t}|${B.ruleKey(e.n) || e.n}`; let g = G.get(k); if (!g) G.set(k, g = { k, t: e.t, n: e.n, sum: 0, l: [], c: null, own: true }); g.l.push(e); g.sum += e.a; g.c = g.c || e.c; g.own = g.own && e.own; }
    return [...G.values()].sort((a, b) => b.sum - a.sum);
  }

  // ---------- Fenster ----------
  let st = null, last = null;   // st: offene Datei; last: { ids, n } des letzten Imports (bis zum Neuladen zurücknehmbar)
  const catSel = g => `<select data-bi-cat="${esc(g.k)}" aria-label="Kategorie für ${esc(g.n)}">${g.c ? "" : '<option value="" selected>Kategorie?</option>'}${Object.entries(g.t === "in" ? B.INC : B.CATS).map(([id, c]) => `<option value="${id}"${g.c === id ? " selected" : ""}>${esc(c.n)}</option>`).join("")}</select>`;
  const row = g => `<li><label><input type="checkbox" data-bi-on="${esc(g.k)}"${st.off.has(g.k) ? "" : " checked"}><span><b>${esc(g.n)}</b><small class="muted">${g.l.length > 1 ? `${words(g.l.length, "Buchung", "Buchungen")}, ` : `${esc(day(g.l[0].d))}, `}<span class="num ${g.t === "in" ? "up" : ""}">${g.t === "in" ? "+" : "−"}${eur(g.sum, 2)}</span></small></span></label>${catSel(g)}</li>`;
  function body() {
    const G = st.groups, open = G.filter(g => !g.own && !g.asked && !g.c), known = G.filter(g => !g.own && !open.includes(g)), own = G.filter(g => g.own), on = G.filter(g => !st.off.has(g.k)), n = on.reduce((a, g) => a + g.l.length, 0);
    const sum = t => on.filter(g => g.t === t).reduce((a, g) => a + g.sum, 0), ds = st.res.list.map(e => e.d).sort(), s = st.res.skip;
    const left = [s.known && `${words(s.known, "Buchung steht", "Buchungen stehen")} schon im Haushaltsbuch`, s.cur && `${s.cur} in fremder Währung`, s.state && `${s.state} storniert oder offen`, s.bad && `${words(s.bad, "Zeile", "Zeilen")} ohne Datum oder Betrag`].filter(Boolean);
    const cols = st.f.header || (st.f.rows[0] || []).map((v, i) => `Spalte ${i + 1}: ${v}`);
    const map = `<details class="scr-more" data-keep="biMap"${enough(st.f.map) ? "" : " open"}><summary>Spalten zuordnen</summary><div class="tr-map">${FIELDS.map(f => `<label>${LABEL[f]}<select data-bi-map="${f}"><option value="-1">–</option>${cols.map((h, i) => `<option value="${i}"${st.f.map[f] === i ? " selected" : ""}>${esc(String(h).slice(0, 40)) || `Spalte ${i + 1}`}</option>`).join("")}</select></label>`).join("")}</div></details>`;
    if (!G.length) return `<p role="alert">${s.known ? "Alle Buchungen aus dieser Datei stehen schon im Haushaltsbuch." : "Keine Buchungen gefunden. Bitte unten mindestens Datum und Betrag zuordnen."}</p>${map}<div class="btn-row"><button type="button" class="btn ghost" data-bi="close">Schließen</button></div>`;
    return `<div class="pf-total"><span>${esc(day(ds[0]))} bis ${esc(day(ds[ds.length - 1]))}</span><b class="num">${n ? words(n, "Buchung", "Buchungen") : "Nichts Neues"}</b><p>${n ? `${eur(sum("out"))} Ausgaben, ${eur(sum("in"))} Einnahmen.` : open.length || known.length ? "Nichts ausgewählt." : "Übrig sind nur Umbuchungen zwischen eigenen Konten – sie zählen nicht als Ausgabe."}${left.length ? ` Ausgelassen: ${left.join(", ")}.` : ""}</p></div>
      ${open.length ? `<h3>Bitte zuordnen</h3><ul class="bi-list">${open.map(row).join("")}</ul>` : ""}
      ${known.length ? `<details class="scr-more" data-keep="biKnown"${open.length ? "" : " open"}><summary>Erkannt: ${words(known.length, "Händler", "Händler")}</summary><ul class="bi-list">${known.map(row).join("")}</ul></details>` : ""}
      ${own.length ? `<details class="scr-more" data-keep="biOwn"><summary>Umbuchungen: ${own.length}, nicht mitgezählt</summary><ul class="bi-list">${own.map(row).join("")}</ul></details>` : ""}
      ${map}<p class="hint">Gelesen wird nur auf diesem Gerät, die Datei wird nirgends hochgeladen. Zuordnungen merkt sich die App für das nächste Mal.</p>
      <div class="btn-row bi-go"><button type="button" class="btn" data-bi="apply"${n ? "" : " disabled"}>${n ? `${words(n, "Buchung", "Buchungen")} übernehmen` : "Übernehmen"}</button><button type="button" class="btn ghost" data-bi="close">Abbrechen</button></div>`;
  }
  function recompute() { st.res = entries(st.f); st.groups = groups(st.res.list); st.off = new Set(st.groups.filter(g => g.own).map(g => g.k)); }
  const paint = () => { const host = $("drawerBody"), y = host.scrollTop; redraw(host, body()); host.scrollTop = y; };
  async function start(file) {
    if (!file) return;
    if (file.size > MAX_BYTES) return toast("Kontoauszug", "Die Datei ist zu groß (höchstens 5 MB). Bitte einen kürzeren Zeitraum wählen.", 6000);
    const f = read(decode(await file.arrayBuffer()));
    if (!f.rows.length) return toast("Kontoauszug", "In der Datei stehen keine Buchungen – bitte die Umsätze als CSV exportieren.", 7000);
    st = { f, res: null, groups: [], off: new Set(), learn: new Map() };
    recompute();
    openDrawer("Kontoauszug prüfen", body());
  }
  function apply() {
    const pick = st.groups.filter(g => !st.off.has(g.k)), before = new Set(B.list().map(e => e.id));
    const list = pick.flatMap(g => g.l.map(e => ({ t: e.t, a: e.a, d: e.d, c: g.c || (e.t === "in" ? "sonst" : "other"), n: e.n, h: e.h })));
    if (!list.length) return;
    if (st.learn.size) B.learn([...st.learn.values()]);
    const n = B.addMany(list);
    last = { ids: B.list().filter(e => !before.has(e.id)).map(e => e.id), n };
    st = null;
    closeDrawer();
    window.dispatchEvent(new CustomEvent("dtd:budget", { detail: { imported: n } }));
    if (n < list.length) toast("Kontoauszug", `Nur ${words(n, "Buchung", "Buchungen")} von ${list.length} gespeichert – der Speicher dieses Browsers ist voll.`, 9000);
    else toast("Kontoauszug", `${words(n, "Buchung", "Buchungen")} übernommen.`, 4000);
  }
  function card() {
    return `<article class="card" id="bdImport" data-fold="bdImport"><div class="card-head"><h2 class="card-title">Kontoauszug einlesen</h2><span class="muted small">CSV der Bank</span></div>
      <p>Im Onlinebanking die Umsätze als CSV-Datei exportieren, hier auswählen, kurz prüfen, übernehmen. Die App ordnet die Buchungen den Kategorien zu.</p>
      <div class="btn-row"><button type="button" class="btn" data-bi="file">Datei wählen</button>${last && last.ids.length ? `<button type="button" class="btn ghost" data-bi="undo">Letzten Import zurücknehmen (${last.n})</button>` : ""}</div>
      <p class="hint">Die Datei wird nur auf diesem Gerät gelesen und nirgends hochgeladen. Jede Bank baut ihre Datei anders auf: Passt eine Spalte nicht, lässt sie sich im nächsten Schritt ändern.</p></article>`;
  }

  document.addEventListener("change", e => {
    const t = e.target, d = t.dataset || {};
    if (t.id === "bdFile") { const f = t.files && t.files[0]; t.value = ""; start(f).catch(err => toast("Kontoauszug", `Die Datei ließ sich nicht lesen (${err.message || err}).`, 7000)); return; }
    if (!st) return;
    if (d.biMap) { st.f.map[d.biMap] = +t.value; if (d.biMap === "amount" && +t.value >= 0) { st.f.map.minus = -1; st.f.map.plus = -1; } recompute(); paint(); return; }
    if (d.biOn) { if (t.checked) st.off.delete(d.biOn); else st.off.add(d.biOn); paint(); return; }
    if (d.biCat) { const g = st.groups.find(x => x.k === d.biCat); if (g && t.value) { if (!g.c) g.asked = false; g.c = t.value; st.learn.set(g.k, { t: g.t, c: g.c, n: g.n }); } }
  });
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-bi]");
    if (!b) return;
    const a = b.dataset.bi;
    if (a === "file") { const f = $("bdFile"); if (f) f.click(); return; }
    if (a === "undo" && last) { const n = B.removeMany(last.ids); last = null; window.dispatchEvent(new CustomEvent("dtd:budget", { detail: null })); toast("Kontoauszug", `${words(n, "Buchung", "Buchungen")} wieder entfernt.`, 4000); return; }
    if (a === "close") { st = null; closeDrawer(); return; }
    if (a === "apply" && st) apply();
  });
  window.DTD.budgetImport = { card, start, decode, delimiter, read, entries, groups, merchant };
})();
