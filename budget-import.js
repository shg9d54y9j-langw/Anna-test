// ---------- Haushaltsbuch: Kontoauszug (CSV) und Mitteilungen einlesen ----------
// Die Datei wird nur in diesem Browser gelesen – nichts wird hochgeladen. Banken beschreiben ihr Format nicht öffentlich und nicht
// einheitlich; darum erkennt der Import Zeichensatz, Trennzeichen, Kopfzeile (auch weiter unten oder gar keine) und die Spalten
// selbst, und jede Zuordnung lässt sich im Fenster ändern. Buchungen werden nach Händler zusammengefasst; Kategorien kommen aus den
// Stichwörtern und den eigenen Zuordnungen (budget.js). Schon Eingetragenes (Prüfwert der Buchung oder gleicher Betrag an ähnlichem
// Tag), Umbuchungen zwischen eigenen Konten, stornierte Zeilen und fremde Währungen werden ausgelassen. Übernommen wird erst nach
// einem Klick; der letzte Import lässt sich zurücknehmen. Gesammelte oder eingefügte Mitteilungen der Bank (mitteilungen.js) laufen durch
// dasselbe Fenster; ausgeführte Orders darin lassen sich gleich ins Depot übernehmen (portfolio.js). Geld zurück von einem Geschäft wird
// eine Erstattung, eine laufende Zahlung mit neuem Preis ändert die Fixkosten statt doppelt zu zählen. Mitteilungen von Trade Republic
// gehen ohne dieses Fenster ins Haushaltsbuch (budget-auto.js).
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
  const day = iso => new Date(`${iso}T12:00:00`).toLocaleDateString("de-AT", { day: "numeric", month: "short", ...(iso.slice(0, 4) === B.today().slice(0, 4) ? {} : { year: "numeric" }) });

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
    s = s.replace(/\s+(?:SE|AB|SA|NV|Plc|PLC|SpA|Oy)$/, "");
    const w = s.split(" ").filter(x => x.length > 1 || /[a-z]/i.test(x));
    return cap(w.slice(0, 3).join(" ")).slice(0, 40);
  }
  // Transaktionsexport von Trade Republic: Art der Bewegung und Branchencode der Kartenzahlung (MCC) je Zeile. Die Spaltennamen sind
  // nicht öffentlich beschrieben, darum nach Mustern
  const MCC = [["food", "5411 5422 5441 5451 5462 5499 5912 5921 5977 5993"], ["out", "5811-5814"], ["mobil", "3351-3441 4011 4111 4112 4121 4131 4784 4789 5511-5599 7511-7549"], ["abo", "4812-4816 4899 5815-5818 5968"],
    ["fun", "3000-3350 3501-3999 4411 4511 4722 5940-5942 5945 7011-7033 7800-7999"], ["health", "5960 5975 5976 6300 7297 8011-8099"], ["wohnen", "4900 6513"], ["shop", "5200-5399 5611-5735 5931-5974 5992 5999"], ["other", "0700-0799 4829 5994 5995 6010-6012 7210-7299 8111-8999 9200-9499"]]
    .map(([c, l]) => [c, l.split(" ").map(x => x.split("-").map(Number))]);
  const mccCat = code => { const n = Number(code), hit = /^\d{3,4}$/.test(code || "") && MCC.find(([, l]) => l.some(([a, b = a]) => n >= a && n <= b)); return hit ? hit[0] : null; };
  function trCols(f) {
    const h = (f.header || []).map(normH), at = n => h.indexOf(n);
    if (at("mcccode") < 0 && !(at("assetclass") >= 0 && at("transactionid") >= 0)) return null;
    return { mcc: at("mcccode"), kind: ["category", "type", "description"].map(at), who: ["counterpartyname", "name", "description"].map(at), signed: f.map.amount >= 0 && f.rows.some(r => (toNum(r[f.map.amount]) || 0) < 0) };
  }
  function trRow(r, X) {
    const get = l => l.map(i => (i >= 0 ? r[i] || "" : "")), kind = B.fold(get(X.kind).join(" ")).replace(/_/g, " "), who = get(X.who).find(Boolean) || "";
    return { who, mcc: X.mcc >= 0 ? r[X.mcc] : "", gift: /\b(saveback|bonus|kickback|gift|reward|referral)\b/.test(kind), plan: /\b(savings? ?plan|sparplan|round ?up|spare ?change)\b/.test(kind), card: /\bcard\b/.test(kind), yield: /\b(interest|dividend\w*|distribution\w*|coupon)\b/.test(kind), own: /\b(deposit|inpayment|top ?up|einzahlung)\b/.test(kind),
      minus: /\b(card|purchase|outbound|outgoing|withdraw\w*|fee|tax|buy|debit)\b|savings? ?plan|spare ?change|round ?up/.test(kind) && !/refund|revers|inbound|incoming/.test(kind) };
  }
  const hash = s => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36).padStart(8, "0"); };

  // Steht die Zahlung schon im Haushaltsbuch? Jeder Eintrag zählt nur einmal. Eine Mitteilung kommt beim Bezahlen, die Buchung am Konto
  // oft Tage später; umgerechnete Fremdwährung weicht etwas ab, Fixkosten verschieben sich um ein paar Tage.
  function matcher(have, src) {
    const N = window.DTD.notices, L = have.filter(e => !e.s).map(e => ({ e, used: false })), days = (a, b) => Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 864e5);
    return x => {
      const hit = L.find(({ e, used }) => {
        if (used || B.plus(e) !== B.plus(x)) return false;
        const g = days(x.d, e.d), off = Math.abs((e.o || e.a) - x.a), note = !!N && N.isMark(e.h);   // o: Betrag vor dem Aufteilen oder Ändern
        if (src === "csv" && e.h && !note) return false;   // aus einem Auszug: das prüft schon der Prüfwert
        // Fixkosten heißen im Haushaltsbuch oft anders („Handy“ statt „A1“): dann muss die Kategorie passen, ohne Kategorie der Betrag genau
        if (e.f) { const same = x.c === e.c || (!!N && !!e.n && N.kin(e.n, x.n)); return off <= (same ? Math.max(x.a * .02, .01) : .004) && Math.abs(g) <= 5 && (same || !x.c); }
        if (off > (x.fx || (note && N.isFx(e.h)) ? x.a * .04 : .004)) return false;
        if (src === "csv") return note ? g >= -1 && g <= 5 : Math.abs(g) <= 3;
        return note ? !!x.loose && (g === 0 || g === 1) && N.kin(e.n, x.n) : e.h ? g <= 1 && g >= -5 : Math.abs(g) <= 1;
      });
      if (hit) hit.used = true;
      return !!hit;
    };
  }
  // Zeilen → Buchungen; ausgelassen wird gezählt und im Fenster gezeigt
  function entries(f, have = B.list()) {
    const M = f.map, X = trCols(f), cell = (r, k) => (M[k] >= 0 ? r[M[k]] || "" : ""), out = [], skip = { bad: 0, cur: 0, state: 0, own: 0, known: 0, gift: 0 }, seen = new Map(), hashes = new Set(have.map(e => e.h).filter(Boolean)), today = B.today();
    const known = matcher(have, "csv");
    for (const r of f.rows.slice(0, MAX_ROWS)) {
      const d = toDay(cell(r, "date")), tr = X && trRow(r, X);
      let v = null;
      if (tr && tr.gift) { skip.gift++; continue; }
      if (M.minus >= 0 || M.plus >= 0) { const a = toNum(cell(r, "minus")), b = toNum(cell(r, "plus")); v = b ? Math.abs(b) : a ? -Math.abs(a) : null; }
      else { v = toNum(cell(r, "amount")); if (v && (/^(s|soll|d|debit|lastschrift|belastung)$/i.test(cell(r, "sign")) || (tr && !X.signed && tr.minus))) v = -Math.abs(v); }
      if (!d || !v || d > today) { skip.bad++; continue; }
      if (M.cur >= 0 && cell(r, "cur") && !/^(eur|€)$/i.test(cell(r, "cur"))) { skip.cur++; continue; }
      if (M.state >= 0 && VOID.test(cell(r, "state"))) { skip.state++; continue; }
      const t = v < 0 ? "out" : "in", who = tr ? tr.who : (t === "in" ? cell(r, "from") : cell(r, "who")) || cell(r, "who") || cell(r, "from"), full = `${who} ${cell(r, "text")}`.trim(), a = Math.abs(v);
      const base = `${d}|${t}|${Math.round(a * 100)}|${B.fold(full).replace(/\s+/g, " ")}`, k = (seen.get(base) || 0) + 1;
      seen.set(base, k);
      const h = hash(`${base}|${k}`), n = B.nameFor(merchant(who, cell(r, "text")) || B.NONAME);   // eigene Namen gelten auch hier
      const plan = !!tr && tr.plan && t === "out", paper = !plan && r.some(c => T.isinOk(c)) && !/dividend|distribution|aussch|zins|interest/i.test(r.join(" "));   // Wertpapierkauf im Auszug eines Brokers: Umbuchung ins Depot
      const code = tr ? mccCat(tr.mcc) : null, rc = t === "in" && !paper ? backCat(n, full, a) || (tr && tr.card ? code : null) : null;
      const e = { t: rc ? "out" : t, a, d, n, h, own: paper || (!!tr && tr.own && t === "in") || (!plan && OWN.test(B.fold(full))), c: rc || (tr && tr.yield && t === "in" ? "kapital" : null) || (paper ? (t === "in" ? "sonst" : "save") : plan ? "save" : B.catOf(n, t, true) || (t === "out" && code) || B.catOf(n, t) || B.catOf(full, t, true)), ...(rc ? { r: 1 } : {}) };
      if (hashes.has(h) || known(e)) { skip.known++; continue; }   // schon eingelesen, von Hand, als Fixkosten oder aus einer Mitteilung eingetragen
      out.push(hint(e, t));
    }
    return { list: out, skip };
  }
  // Geld zurück von einem Geschäft mindert die Ausgaben dort; alles andere, was hereinkommt, ist eine Einnahme
  const BACK = /\b(ruckerstattung|ruckzahlung|ruckbuchung|\w*erstattet|\w*erstattung|refund\w*|retour\w*|zuruckerhalten|zuruckgezahlt|zuruckgebucht|storn\w*)\b/;
  function backCat(name, full, a) {
    const c = B.ruleOf(name, "in") || B.catOf(full, "in", true) === "gehalt" ? null : B.catOf(name, "out", true);
    return c && c !== "save" && c !== "other" && (BACK.test(B.fold(full)) || (a < 300 && c !== "wohnen" && !B.catOf(name, "in", true))) ? c : null;
  }
  // Dazu: zählt laut eigener Zuordnung nicht mit (mine), laufende Zahlung mit neuem Preis (old = bisher)
  function hint(e, t) {
    const F = e.own ? null : B.fixFor(e);
    return { ...e, ...(B.ruleOf(e.n, t) === "-" ? { mine: true } : {}), ...(F && F.f.a !== e.a ? { old: F.f.a } : {}) };
  }
  // Gesammelte oder eingefügte Mitteilungen (mitteilungen.js) → Buchungen in derselben Form; Orders des Brokers kommen fürs Depot dazu.
  // app: alle stammen von dieser App; from: was davor war, bleibt draußen; hit: Prüfwerte von Zahlungen, die schon von Hand drinstehen
  const OWN_NOTE = /\b(einzahlung|sparkonto|referenzkonto|verrechnungskonto|deposit)\b/;
  const noteName = x => (x.plan ? x.who : B.nameFor(merchant(x.who, "") || x.who || B.NONAME)), noteCat = x => (x.plan ? "save" : B.catOf(x.who, x.t) || B.catOf(x.rest, x.t, true));
  function notes(text, have = B.list(), { app = "", from = "" } = {}) {
    const N = window.DTD.notices, D = N.digest(text, app), known = matcher(have, "note"), seen = new Set([...N.info().seen, ...have.map(e => e.h).filter(Boolean)]), count = new Map(), list = [], orders = [], hit = [], left = D.left.filter(x => !from || x.d >= from || x.loose), skip = { bad: 0, cur: 0, state: 0, own: 0, known: 0 };
    const mark = (x, p, what) => { const b = `${x.d}|${x.hm}|${what}|${B.fold(x.text)}`, k = (count.get(b) || 0) + 1; count.set(b, k); return `${p}${hash(`${b}|${k}`).padStart(12, "0")}`; };
    for (const x of D.pays) {
      const fx = x.cur !== "EUR", h = mark(x, fx ? "mf" : "mt", x.t), on = window.DTD.pfRateOn, r = !fx ? 1 : on ? on(x.cur, x.d) || on(x.cur, null) : null;
      if (from && x.d < from) { left.push({ ...x, skip: "early" }); continue; }
      if (seen.has(h)) { skip.known++; continue; }
      if (!r) { left.push({ ...x, skip: "cur" }); continue; }
      const a = Math.round(x.a / r * 100) / 100, n = noteName(x), low = B.fold(x.text), own = !x.plan && (OWN.test(low) || OWN_NOTE.test(low) || (!!app && x.who !== "Bankomat" && /\b(auszahlung|withdrawal)\b/.test(low))), rc = x.t === "in" && !own ? backCat(n, x.text, a) : null;
      const e = { t: rc ? "out" : x.t, a, d: x.d, n, h, own, c: rc || (own ? (x.t === "in" ? "sonst" : "save") : noteCat(x)), ...(rc ? { r: 1 } : {}) };
      if (known({ ...e, fx, loose: x.loose })) { skip.known++; hit.push(h); continue; }
      list.push({ ...hint(e, x.t), text: x.text, was: fx ? `${fmt(x.a, 2)} ${x.cur}` : "", ...(x.vague ? { vague: true } : {}) });
    }
    for (const x of D.orders) {
      const o = { ...x.order, d: x.d, text: x.text, h: mark(x, "mt", "order"), sym: T.guessName ? T.guessName(x.order.name) : "" };
      if (from && x.d < from) { if (!x.plan) left.push({ ...x, skip: "early" }); continue; }
      if (seen.has(o.h) || (o.sym && window.DTD.pfHasTrade && window.DTD.pfHasTrade(o))) skip.known++; else orders.push(o);
    }
    return { list, skip, left, orders, hit };
  }
  // Eine Mitteilung in der Eingabezeile oder bei Mia: derselbe Leser, sonst zählte ein mitkopierter Kontostand als Ausgabe
  const LIKE = /\b(kartenzahlung|kartenumsatz|kontobewegung|zahlungseingang|geldeingang|gehaltseingang|gutgeschrieben|abgebucht|(mit|auf|von) (ihr|dein)e?[mnr]? (karte|konto)|(ihr|dein)e? (karte|konto)|your (card|account)|hat (ihnen|dir))\b/;
  function single(text) {
    const N = window.DTD.notices, s = String(text || "");
    if (!N || s.length < 20 || !(LIKE.test(B.fold(s)) || N.money(s).some(m => m.bal))) return null;
    const P = N.digest(s).pays;
    return P.length && P.every(x => x.cur === "EUR") ? P.map(x => { const c = noteCat(x); return { t: x.t, a: x.a, d: x.d, n: noteName(x), c: c || (x.t === "in" ? "sonst" : "other"), sure: !!c, dirKnown: true }; }) : null;
  }
  // Steht in der Mitteilung mehr als Betrag und Name? Nur dann hilft der ganze Text beim Zuordnen
  const FILL = /^(karten?(zahlung|umsatz)|zahlung(seingang|sausgang)?|geld(eingang|ausgang)?|gutschrift|lastschrift|abbuchung|uberweisung|buchung|umsatz|betrag|\w*(be|ge)zahlt|abgebucht|belastet|gesendet|erhalten|empfangen|eingegangen|gutgeschrieben|sie|du|haben|hast|hat|ihnen|dir|wurden?|mit|bei|beim|von|vom|fur|auf|der|die|das|dem|(ihr|dein)e?[mnrs]?|karte|konto|verfugbar|payment|paid|sent|received|you|your|from|with|card|eur|usd)$/;
  const tells = e => { const known = new Set(B.fold(e.n).split(/[^a-z0-9]+/)); return B.fold(e.text || "").split(/[^a-z]+/).some(w => w.length > 2 && !known.has(w) && !FILL.test(w)); };
  // Nach Händler gebündelt; zuerst, was noch keine Kategorie hat
  function groups(list) {
    const G = new Map();
    for (const e of list) { const k = `${e.r ? "r" : e.t}|${e.n === B.NONAME ? e.h || e.id : B.ruleKey(e.n) || e.n}`; let g = G.get(k); if (!g) G.set(k, g = { k, t: e.t, plus: B.plus(e), n: e.n, sum: 0, l: [], v: "", own: true }); g.l.push(e); g.sum += e.a; g.v = g.v || B.valOf(e); g.own = g.own && (e.own || e.mine === true); }
    return [...G.values()].sort((a, b) => b.sum - a.sum);
  }

  // ---------- Fenster: prüfen und übernehmen ----------
  // st: offene Datei (f) oder Mitteilungen (text); done: Importe seit dem Öffnen der App, jeder mit undo() (bis zum Neuladen zurücknehmbar)
  let st = null;
  const done = [];
  const PRIVATE = "Gelesen wird nur auf diesem Gerät, nichts wird hochgeladen.";
  const catSel = g => `<select data-bi-cat="${esc(g.k)}" aria-label="Kategorie für ${esc(g.n)}">${B.options(g.plus, g.v)}</select>`;
  const total = g => `<span class="num ${g.plus ? "up" : ""}">${g.plus ? "+" : "−"}${eur(g.sum, 2)}</span>`, price = e => (e.old ? `, bisher ${eur(e.old, 2)}` : "");
  const row = g => {
    const e = g.l[0], src = st.text && (!g.v || g.asked) && tells(e) ? `<small class="muted bi-src">${esc(e.text.slice(0, 110))}</small>` : "";
    return `<li><label><input type="checkbox" data-bi-on="${esc(g.k)}"${st.off.has(g.k) ? "" : " checked"}><span><b>${esc(g.n)}</b><small class="muted">${g.l.length > 1 ? `${words(g.l.length, "Buchung", "Buchungen")}, ` : `${esc(day(e.d))}, `}${total(g)}${g.l.length === 1 && e.was ? ` (${esc(e.was)})` : ""}${price(e)}</small>${src}</span></label>${catSel(g)}</li>`;
  };
  const piece = q => fmt(q, q % 1 ? Math.min(6, (String(q).split(".")[1] || "").length) : 0), money = o => `${fmt(o.p, 2)}\u00a0${o.cur === "EUR" ? "€" : esc(o.cur)}`;
  const orderRow = (o, i) => `<li><label><input type="checkbox" data-bi-ord="${i}"${st.no.has(o.h) ? "" : " checked"}><span><b>${esc(o.name)}</b><small class="muted">${esc(day(o.d))}, ${o.side === "sell" ? "Verkauf" : "Kauf"}: ${piece(o.q)} Stück zu ${money(o)}</small></span></label><input class="tr-sym" data-bi-sym="${i}" value="${esc(o.sym)}" placeholder="Kürzel" aria-label="Kürzel für ${esc(o.name)}" spellcheck="false" autocapitalize="characters"></li>`;
  const takeOrders = () => (st.res.orders || []).filter(o => !st.no.has(o.h) && /^[A-Z0-9][A-Z0-9.\-_]{0,19}$/.test(o.sym));
  const goText = (n, o) => [n && words(n, "Buchung", "Buchungen"), o && words(o, "Order", "Orders")].filter(Boolean).join(" und ");
  // Was keine Zahlung war, mit Grund – damit nichts unbemerkt fehlt
  function leftList() {
    const N = window.DTD.notices, since = N.info().at.slice(0, 10), L = (st.res.left || []).filter(x => !since || x.d >= since || x.loose).slice(-40).reverse();
    return L.length ? `<details class="scr-more" data-keep="biLeft"><summary>Ausgelassen: ${L.length}</summary><ul class="bi-left">${L.map(x => `<li><b>${esc(N.WHY[x.skip])}</b><span class="muted small">${esc(x.text.slice(0, 120)) || "leer"}</span></li>`).join("")}</ul></details>` : "";
  }
  function body() {
    const G = st.groups, open = G.filter(g => !g.own && !g.asked && !g.v), known = G.filter(g => !g.own && !open.includes(g)), own = G.filter(g => g.own), on = G.filter(g => !st.off.has(g.k)), n = on.reduce((a, g) => a + g.l.length, 0), O = st.res.orders || [], no = takeOrders().length;
    const sum = t => on.filter(g => (g.plus ? "in" : "out") === t).reduce((a, g) => a + g.sum, 0), ds = [...st.res.list, ...O].map(e => e.d).sort(), s = st.res.skip, extra = st.text ? leftList() : columns();
    const left = [s.known && (st.text ? `${words(s.known, "Zahlung", "Zahlungen")} schon geprüft` : `${words(s.known, "Buchung steht", "Buchungen stehen")} schon im Haushaltsbuch`), s.cur && `${s.cur} in fremder Währung`, s.state && `${s.state} storniert oder offen`, s.gift && `${s.gift} Bonus vom Broker`, s.bad && `${words(s.bad, "Zeile", "Zeilen")} ohne Datum oder Betrag`].filter(Boolean);
    if (!G.length && !O.length) {
      const none = st.text ? (s.known ? "Nichts Neues. Alle Zahlungen aus diesen Mitteilungen sind schon eingetragen oder geprüft." : "Keine Zahlung gefunden. Ein Betrag mit Währung muss dabeistehen, zum Beispiel „23,40 € bei Billa“.") : s.known ? "Alle Buchungen aus dieser Datei stehen schon im Haushaltsbuch." : "Keine Buchungen gefunden. Bitte unten mindestens Datum und Betrag zuordnen.";
      return `<p role="alert">${none}</p>${extra}<div class="btn-row"><button type="button" class="btn ghost" data-bi="close">Schließen</button></div>`;
    }
    return `<div class="pf-total"><span>${esc(day(ds[0]))}${ds[0] === ds[ds.length - 1] ? "" : ` bis ${esc(day(ds[ds.length - 1]))}`}</span><b class="num">${n ? words(n, "Buchung", "Buchungen") : goText(0, no) || "Nichts Neues"}</b><p>${n ? `${eur(sum("out"))} Ausgaben, ${eur(sum("in"))} Einnahmen${no ? `, dazu ${words(no, "Order", "Orders")} fürs Depot` : ""}.` : no ? "Nur fürs Depot, im Haushalt ändert sich nichts." : open.length || known.length || O.length ? "Keine Buchung ausgewählt." : "Übrig sind nur Umbuchungen zwischen eigenen Konten – sie zählen nicht als Ausgabe."}${left.length ? ` Ausgelassen: ${left.join(", ")}.` : ""}</p></div>
      ${open.length ? `<h3>Bitte zuordnen</h3><ul class="bi-list">${open.map(row).join("")}</ul>` : ""}
      ${known.length ? `<details class="scr-more" data-keep="biKnown"${open.length ? "" : " open"}><summary>Erkannt: ${words(known.length, "Händler", "Händler")}</summary><ul class="bi-list">${known.map(row).join("")}</ul></details>` : ""}
      ${O.length ? `<h3>Für Ihr Depot</h3><ul class="bi-list">${O.map(orderRow).join("")}</ul>` : ""}
      ${own.length ? `<details class="scr-more" data-keep="biOwn"><summary>Umbuchungen: ${own.length}, nicht mitgezählt</summary><ul class="bi-list">${own.map(row).join("")}</ul></details>` : ""}
      ${extra}<p class="hint">${PRIVATE} Zuordnungen merkt sich die App für das nächste Mal.</p>
      <div class="btn-row bi-go"><button type="button" class="btn" data-bi="apply"${n || no ? "" : " disabled"}>${n && no ? `Alle ${n + no} übernehmen` : n || no ? `${goText(n, no)} übernehmen` : "Übernehmen"}</button><button type="button" class="btn ghost" data-bi="close">Abbrechen</button></div>`;
  }
  function columns() {
    const cols = st.f.header || (st.f.rows[0] || []).map((v, i) => `Spalte ${i + 1}: ${v}`);
    return `<details class="scr-more" data-keep="biMap"${enough(st.f.map) ? "" : " open"}><summary>Spalten zuordnen</summary><div class="tr-map">${FIELDS.map(f => `<label>${LABEL[f]}<select data-bi-map="${f}"><option value="-1">–</option>${cols.map((h, i) => `<option value="${i}"${st.f.map[f] === i ? " selected" : ""}>${esc(String(h).slice(0, 40)) || `Spalte ${i + 1}`}</option>`).join("")}</select></label>`).join("")}</div></details>`;
  }
  function recompute() { st.res = st.text ? notes(st.text) : entries(st.f); st.groups = groups(st.res.list); st.off = new Set(st.groups.filter(g => g.own).map(g => g.k)); }
  const paint = () => { const host = $("drawerBody"), y = host.scrollTop; redraw(host, body()); host.scrollTop = y; suggest(); };
  // Kürzel einer Order mit Vorschlägen aus der Aktienliste
  function suggest() {
    if (!st || !(st.res.orders || []).length || !window.DTD.attachSuggest || !T.pool) return;
    $("drawerBody").querySelectorAll("[data-bi-sym]").forEach(i => window.DTD.attachSuggest(i, { source: t => (t ? window.DTD.matchStocks(T.pool(), t, 8) : []), onPick: s => { i.value = T.pfSym(s); st.res.orders[+i.dataset.biSym].sym = i.value; paint(); } }));
  }
  async function start(file) {
    if (!file) return;
    if (file.size > MAX_BYTES) return toast("Einlesen", "Die Datei ist zu groß (höchstens 5 MB). Bitte einen kürzeren Zeitraum wählen.", 6000);
    const text = decode(await file.arrayBuffer()), f = read(text);
    const N = window.DTD.notices, A = window.DTD.budgetAuto;
    if (!f.header && A && A.mine(file.name)) return A.take(text);
    if (!f.header && N && N.looksLike(text)) return startNotes(text);
    if (!f.rows.length) return toast("Einlesen", "In der Datei stehen keine Buchungen. Gelesen werden Umsätze als CSV und gesammelte Mitteilungen.", 7000);
    st = { f, res: null, groups: [], off: new Set(), no: new Set(), learn: new Map() };
    recompute();
    openDrawer("Kontoauszug prüfen", body());
  }
  // Kurse der EZB für fremde Währung, Aktienliste für Orders – nur laden, wenn die Mitteilungen sie brauchen
  async function needs(text, app = "") {
    const S = window.DTD.shared, D = window.DTD.notices.digest(text, app), need = [];
    if (S && D.pays.some(x => x.cur !== "EUR") && !S.get("fx")) need.push(S.load("fx"));
    if (S && D.orders.length) { if (!S.get("stocks")) need.push(S.load("stocks")); if (!S.get("fx")) need.push(S.load("fx")); }
    await Promise.all(need.map(p => Promise.resolve(p).catch(() => null)));
  }
  // Nur ausgeführte Orders prüfen und ins Depot übernehmen (aus budget-auto.js)
  function reviewOrders(orders) {
    st = { text: " ", res: { list: [], left: [], hit: [], skip: {}, orders }, groups: [], off: new Set(), no: new Set(), learn: new Map() };
    openDrawer("Orders prüfen", body(), suggest);
  }
  async function startNotes(text) {
    await needs(text);
    st = { text, res: null, groups: [], off: new Set(), no: new Set(), learn: new Map() };
    recompute();
    if (!st.res.list.length && !st.res.orders.length && st.res.skip.known) window.DTD.notices.remember([]);   // nichts Neues: als eingelesen vermerken
    openDrawer("Mitteilungen prüfen", body(), suggest);
  }
  // Buchungen eintragen, älteste zuerst. Gehört eine zu Fixkosten mit altem Preis, gilt dort ab jetzt der neue – kein zweiter Eintrag
  function enter(list) {
    const plain = [], taken = [], before = new Set(B.list().map(e => e.id));
    for (const e of list.map(x => ({ t: x.t, a: x.a, d: x.d, c: x.c, n: x.n, h: x.h, r: x.r, q: x.q })).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0))) { const F = B.fixFor(e); if (F) taken.push({ ...B.takeFix(F, e), n: F.f.n, a: e.a, was: F.f.a }); else plain.push(e); }
    const n = plain.length ? B.addMany(plain) : 0, T0 = new Set(taken.map(x => x.id)), ids = B.list().filter(e => !before.has(e.id) && !T0.has(e.id)).map(e => e.id);
    return { n: n + taken.length, ids: [...ids, ...T0], taken: taken.filter(x => x.a !== x.was), undo() { B.removeMany(ids); taken.slice().reverse().forEach(B.untakeFix); } };
  }
  function apply() {
    const pick = st.groups.filter(g => !st.off.has(g.k)), orders = takeOrders(), list = pick.flatMap(g => g.l.map(e => B.withCat(e, g.v)));
    if (!list.length && !orders.length) return;
    if (st.learn.size) B.learn([...st.learn.values()]);
    const E = enter(list), n = E.n, hs = st.text ? [...st.res.hit, ...st.res.list.map(e => e.h), ...st.res.orders.filter(o => st.no.has(o.h) || orders.includes(o)).map(o => o.h)] : [];
    const D = orders.length && window.DTD.pfTrades ? window.DTD.pfTrades(orders) : { done: [], bad: [] }, bad = new Set(D.bad.map(b => b.h));
    if (st.text) window.DTD.notices.remember(hs.filter(h => !bad.has(h)));
    done.push({ n, o: D.done.length, undo() { E.undo(); if (hs.length) window.DTD.notices.forget(hs); if (D.done.length) D.undo(); } });
    st = null;
    closeDrawer();
    window.dispatchEvent(new CustomEvent("dtd:budget", { detail: { imported: n } }));
    if (n < list.length) return toast("Einlesen", `Nur ${words(n, "Buchung", "Buchungen")} von ${list.length} gespeichert – der Speicher dieses Browsers ist voll.`, 9000);
    toast("Eingetragen", `${goText(n, D.done.length)}${D.done.length ? `${n ? ", " : " "}im Depot: ${D.done.map(o => o.sym).join(", ")}` : ""}.${D.bad.length ? ` Nicht im Depot: ${D.bad.map(b => `${b.name} (${b.err})`).join("; ")}.` : ""}`, D.bad.length ? 9000 : 4500);
  }
  function undo() {
    const last = done.pop();
    if (!last) return;
    last.undo();
    window.dispatchEvent(new CustomEvent("dtd:budget", { detail: null }));
    toast("Zurückgenommen", `${goText(last.n, last.o)} wieder entfernt.`, 4000);
  }

  // ---------- Fenster „Einlesen statt tippen“: Datei, Text oder Anleitung ----------
  const link = (u, t) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${t}</a>`;
  function open(how = "") {
    const N = window.DTD.notices, d = N.daysSince(), O = k => (how === k ? " open" : "");
    openDrawer("Einlesen statt tippen", `<p>Ein Kontoauszug oder die Mitteilungen Ihrer Bank: Die App erkennt Betrag, Geschäft und Kategorie, Sie bestätigen nur noch.</p>
      <div class="btn-row"><button type="button" class="btn" data-bi="file">Datei wählen</button><button type="button" class="btn ghost" data-bi="paste">Text einfügen</button></div>
      <p class="hint">${d === null ? "" : `Mitteilungen zuletzt ${d === 0 ? "heute" : d === 1 ? "gestern" : `vor ${d} Tagen`} eingelesen. `}${PRIVATE}</p>
      ${window.DTD.budgetAuto.line()}
      <h3>So kommen Sie an die Daten</h3>
      <details class="scr-more" data-keep="biAuto"${O("auto")}><summary>Das iPhone sammelt Mitteilungen anderer Banken</summary><p>Eine Webseite darf fremde Mitteilungen nicht lesen, das sperrt Apple. Ab iOS 27 schreibt aber „Kurzbefehle“ jede Mitteilung in eine Datei. Einmal einrichten:</p>${N.guide()}
        <p class="small muted">Bis iOS 26 geht das nur für Zahlungen mit Apple Pay: Auslöser „Transaktion“, als Text Datum; Händler; Betrag. Kommen zwei Mitteilungen fast gleichzeitig, kann iOS eine auslassen. Solche Lücken schließt der Kontoauszug, doppelt wird dabei nichts. Quelle: ${link("https://support.apple.com/en-ca/guide/shortcuts/apd932ff833f/ios", "Apple, Auslöser")}, ${link("https://support.apple.com/guide/shortcuts/add-automations-apdfbdbd7123/ios", "Automationen")}.</p></details>
      <details class="scr-more" data-keep="biShot"${O("shot")}><summary>Ohne Einrichten: aus einem Bildschirmfoto</summary><p>Ein Bildschirmfoto der Mitteilungen machen und in „Fotos“ öffnen. Lange auf den Text drücken, „Alles auswählen“, „Kopieren“. Dann hier auf „Text einfügen“ tippen.</p></details>
      <details class="scr-more" data-keep="biCsv"${O("csv")}><summary>Kontoauszug der Bank</summary><p>Im Onlinebanking die Umsätze als CSV-Datei exportieren und hier wählen. Jede Bank baut ihre Datei anders auf: Passt eine Spalte nicht, lässt sie sich im nächsten Schritt ändern.</p></details>`);
  }
  // Eine Zeile mit „Rückgängig“ unter der Eingabe, solange der letzte Import zurückgenommen werden kann
  const lastLine = () => { const last = done[done.length - 1]; return last && (last.n || last.o) ? `<p class="bd-undo">${goText(last.n, last.o)} eingelesen <button type="button" class="link-btn" data-bi="undo">Rückgängig</button></p>` : ""; };
  async function paste() {
    let t = "";
    try { t = await navigator.clipboard.readText(); } catch { /* nicht erlaubt oder abgelehnt: Feld zeigen */ }
    if (t.trim() && window.DTD.notices.digest(t).pays.length) return startNotes(t);
    openDrawer("Text einfügen", `<p>Text der Mitteilungen hier einfügen, eine oder mehrere.</p><label class="sr-only" for="biText">Text der Mitteilungen</label><textarea id="biText" rows="6" maxlength="200000" placeholder="Kartenzahlung: 23,40 € bei Billa">${esc(t.slice(0, 5000))}</textarea><div class="btn-row"><button type="button" class="btn" data-bi="text">Lesen</button></div>`, () => { const x = $("biText"); if (x) x.focus(); });
  }

  document.addEventListener("change", e => {
    const t = e.target, d = t.dataset || {};
    if (t.id === "bdFile") { const f = t.files && t.files[0]; t.value = ""; start(f).catch(err => toast("Einlesen", `Die Datei ließ sich nicht lesen (${err.message || err}).`, 7000)); return; }
    if (!st) return;
    if (d.biMap) { st.f.map[d.biMap] = +t.value; if (d.biMap === "amount" && +t.value >= 0) { st.f.map.minus = -1; st.f.map.plus = -1; } recompute(); paint(); return; }
    if (d.biOn) { if (t.checked) st.off.delete(d.biOn); else st.off.add(d.biOn); paint(); return; }
    if (d.biOrd) { const o = st.res.orders[+d.biOrd]; if (t.checked) st.no.delete(o.h); else st.no.add(o.h); paint(); return; }
    if (d.biSym) { st.res.orders[+d.biSym].sym = t.value.trim().toUpperCase(); paint(); return; }
    if (d.biCat) { const g = st.groups.find(x => x.k === d.biCat); if (g && t.value) { if (!g.v) g.asked = true; g.v = t.value; const x = B.withCat(g.l[0], g.v); st.learn.set(g.k, { t: x.t, c: x.c, n: g.n, r: x.r }); } }
  });
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-bi]");
    if (!b) return;
    const a = b.dataset.bi, how = /^open:?/.exec(a);
    if (how) return open(a.slice(5));
    if (a === "file") { const f = $("bdFile"); if (f) f.click(); return; }
    if (a === "paste") return paste();
    if (a === "text") { const t = ($("biText") || {}).value || ""; if (t.trim()) startNotes(t); return; }
    if (a === "undo") return undo();
    if (a === "close") { st = null; closeDrawer(); return; }
    if (a === "apply" && st) apply();
  });
  window.DTD.budgetImport = { open, start, lastLine, decode, delimiter, read, entries, notes, single, groups, merchant, needs, enter, reviewOrders, undo, push: x => done.push(x), eur, words, day, total, price };
})();
