// Rechnungen und Sätze der Seite ohne Browser prüfen: Haushaltsbuch (budget.js), Kontoauszug (budget-import.js), Erinnerungen
// (reminders.js), Einstiegsplan (plan.js – muss Aktie für Aktie dasselbe sagen wie der Swing-Planer im Skript) und Börsen-Feiertage
// (app.js – müssen zu den Listen des Trend-Bots passen). Alle Beträge, Konten und Auszüge sind erfunden. Aufruf: node tests/site-logic.mjs
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import * as planner from "../scripts/swing-planner.mjs";
import * as trendBot from "../scripts/trend-bot.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = f => readFileSync(join(root, f), "utf8");
let n = 0; const bad = [];
const ok = (cond, msg) => { n++; if (!cond) { bad.push(msg); console.log(`✗ ${msg}`); } };
const same = (got, want, msg) => { const a = JSON.stringify(got), b = JSON.stringify(want); ok(a === b, `${msg}\n    erwartet ${b}\n    bekommen ${a}`); };

// Umgebung wie im Browser, mit fester Uhr und eigenem Speicher
function site(files, { now, dtd = {}, extra = {} }) {
  const mem = {}, Real = Date; let t = new Real(now).getTime();
  class Clock extends Real { constructor(...a) { if (a.length) super(...a); else super(t); } static now() { return t; } }
  const listeners = {}, win = { DTD: dtd, addEventListener: (k, f) => { (listeners[k] = listeners[k] || []).push(f); }, dispatchEvent: e => { (listeners[e.type] || []).forEach(f => f(e)); return true; } };
  const fmt = (v, d = 2) => (v < 0 ? "−" : "") + Math.abs(v).toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });
  const store = { get: (k, d) => (k in mem ? JSON.parse(mem[k]) : d), set: (k, v) => { mem[k] = JSON.stringify(v); } };
  const ctx = vm.createContext({ window: win, Date: Clock, console, fmt, store, URL, Blob, TextDecoder, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, toast() {}, esc: s => String(s), redraw() {},
    localStorage: { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } },
    document: { addEventListener() {}, getElementById: () => null, hidden: false }, CustomEvent: class { constructor(type, o) { this.type = type; this.detail = o && o.detail; } }, ...extra });
  for (const f of files) vm.runInContext(read(f), ctx, { filename: f });
  return { D: win.DTD, mem, ctx, at: s => { t = new Real(s).getTime(); } };
}
const plain = x => JSON.parse(JSON.stringify(x));

// ---------- 1. Haushaltsbuch: Sätze verstehen ----------
{
  const { D, mem, at } = site(["budget.js"], { now: "2026-12-14T10:00:00" }), B = D.budget;
  const P = t => plain(B.parse(t)).map(e => [e.t, e.a, e.c, e.d.slice(5), e.n, ...(e.every ? [`${e.every}M/${e.day}`] : [])]);
  for (const [t, want] of [
    ["45 Billa", [["out", 45, "food", "12-14", "Billa"]]],
    ["45,90 Euro bei Billa", [["out", 45.9, "food", "12-14", "Billa"]]],
    ["gestern 60 getankt", [["out", 60, "mobil", "12-13", "Tanken"]]],
    ["Miete 750 jeden Monat am 1.", [["out", 750, "wohnen", "12-01", "Miete", "1M/1"]]],
    ["Netflix 13,99 monatlich", [["out", 13.99, "abo", "12-14", "Netflix", "1M/14"]]],
    ["Gehalt 2.300 bekommen", [["in", 2300, "gehalt", "12-14", "Gehalt"]]],
    ["Billa 45 und Tanken 60", [["out", 45, "food", "12-14", "Billa"], ["out", 60, "mobil", "12-14", "Tanken"]]],
    ["drei Euro für Kaffee", [["out", 3, "out", "12-14", "Kaffee"]]],
    ["3 Euro 20 Kaffee", [["out", 3.2, "out", "12-14", "Kaffee"]]],
    ["am 3.12. 25 Euro Kino", [["out", 25, "fun", "12-03", "Kino"]]],
    ["am 5. 80 Euro Friseur", [["out", 80, "other", "12-05", "Friseur"]]],
    ["200 Euro für den Urlaub zurückgelegt", [["out", 200, "save", "12-14", "Urlaub"]]],
    ["100 € gespart", [["out", 100, "save", "12-14", ""]]],
    ["Autoversicherung 480 jährlich", [["out", 480, "health", "12-14", "Autoversicherung", "12M/14"]]],
    ["Amazon hat 30 Euro zurückgezahlt", [["in", 30, "sonst", "12-14", "Amazon"]]],
    ["Um 18 Uhr 25 Euro beim Heurigen", [["out", 25, "out", "12-14", "Heurigen"]]],
    ["Restaurant 1.250,50 gestern", [["out", 1250.5, "out", "12-13", "Restaurant"]]],
    ["Bipa 12,30, Hofer 33", [["out", 12.3, "food", "12-14", "Bipa"], ["out", 33, "food", "12-14", "Hofer"]]],
    ["Strom 90 alle 3 Monate", [["out", 90, "wohnen", "12-14", "Strom", "3M/14"]]],
    ["15 Euro Döner am Montag", [["out", 15, "out", "12-07", "Döner"]]],
    ["Wie viel gebe ich im Monat aus?", []],
    ["NVIDIA Aktie 120", []],
    ["45", []],
  ]) same(P(t), want, `Satz „${t}“`);
  for (const [t, want] of [
    ["Limit für Essen 300 Euro", { c: "food", v: 300, off: false }], ["Höchstens 100 Euro für Shopping", { c: "shop", v: 100, off: false }],
    ["Setz mein Budget für Lebensmittel auf 400", { c: "food", v: 400, off: false }], ["Lösch das Limit für Restaurant", { c: "out", v: null, off: true }],
  ]) same(plain(B.parseLimit(t)), want, `Limit „${t}“`);
  for (const [t, want] of [
    ["Ich spare auf ein Fahrrad 1.200 Euro bis Juni", { n: "Fahrrad", goal: 1200, by: "2027-06" }], ["Sparziel Urlaub 2000 bis Juli 2027", { n: "Urlaub", goal: 2000, by: "2027-07" }],
    ["Ich spare 10000 Euro für ein Auto in zwei Jahren", { n: "Auto", goal: 10000, by: "2028-12" }], ["Ich möchte 3.000 Euro für den Urlaub sparen", { n: "Urlaub", goal: 3000, by: null }],
  ]) same(plain(B.parseGoal(t)), want, `Sparziel „${t}“`);

  // Monat mit Gehalt am 15., Miete, Abo und Jahresbeitrag: was frei bleibt, was noch kommt, Nachbuchen ohne Doppeltes
  for (const t of ["Gehalt 2300 jeden 15.", "Miete 750 jeden Monat am 1.", "Netflix 13,99 monatlich am 20.", "Autoversicherung 480 jährlich", "45 Billa", "gestern 60 getankt", "80 Restaurant"]) for (const e of B.parse(t)) B.add(e);
  let a = B.analyze();
  ok(a.income === 0 && a.expect === 2300 && Math.abs(a.out - 1415) < 1e-9 && Math.abs(a.free.v - (2300 - 1415 - 13.99)) < 1e-9, `Frei im Dezember: erwartetes Gehalt minus Ausgaben minus offenes Abo (${a.free.v})`);
  same(plain(B.upcoming()).map(f => [f.n, f.d, f.a]), [["Gehalt", "2026-12-15", 2300], ["Netflix", "2026-12-20", 13.99]], "Noch fällig im Dezember");
  same(B.fixed().map(f => Math.round(f.monthly * 100) / 100), [2300, 750, 13.99, 40], "Fixkosten je Monat, Jahresbeitrag auf zwölf Monate verteilt");
  at("2027-01-02T09:00:00");
  same(plain(B.runFixed()).map(e => [e.d, e.n, e.a]).sort(), [["2026-12-15", "Gehalt", 2300], ["2026-12-20", "Netflix", 13.99], ["2027-01-01", "Miete", 750]], "Fixkosten nach dem Jahreswechsel nachgebucht");
  ok(B.runFixed().length === 0, "Fixkosten nicht doppelt gebucht");
  const rent = B.list().find(e => e.n === "Miete" && e.d === "2027-01-01"); B.remove(rent.id);
  ok(B.runFixed().length === 0 && B.list().filter(e => e.n === "Miete").length === 1, "gelöschte Fixkosten-Buchung kommt nicht wieder");
  // Limit: Hinweis kurz davor und darüber
  B.setLimit("food", 100); B.add({ t: "out", a: 85, c: "food", n: "Hofer", d: "2027-01-02" });
  ok(/noch 15 € bis zum Limit/.test(B.analyze().flags.map(f => f.text).join().replace(/\s/g, " ")), "Limit fast erreicht: Hinweis mit Rest");
  B.add({ t: "out", a: 40, c: "food", n: "Spar", d: "2027-01-02" });
  ok(/125 € von 100 € – 25 € über dem Limit/.test(B.analyze().flags.map(f => f.text).join().replace(/\s/g, " ")), "Limit überschritten: Hinweis mit Betrag");
  // Sparziel: nötige Rate, Einzahlung zählt, voraussichtlich fertig
  const g = B.addGoal({ n: "Urlaub", goal: 2000, by: "2027-07", start: 200 });
  ok(g.months === 7 && Math.abs(g.need - 1800 / 7) < 1e-9, `Sparziel: 1.800 € in 7 Monaten (${g.need})`);
  for (const e of B.parse("300 Euro für den Urlaub zurückgelegt")) B.add(e);
  const g1 = B.goals()[0];
  ok(g1.got === 500 && g1.left === 1500 && g1.paid === 300 && g1.eta === "2027-06", `Sparziel nach der Einzahlung (${JSON.stringify([g1.got, g1.left, g1.paid, g1.eta])})`);
  // Zuordnung lernen
  const h = B.add({ t: "out", a: 12, c: "other", n: "Huberbräu", d: "2027-01-02" }); B.update(h.id, { c: "out" }, true);
  same(plain(B.parse("Huberbräu 20")).map(e => e.c), ["out"], "eigene Zuordnung gemerkt");
  // Regelmäßiges erkennen; Zusammenfassung für die KI ohne Beträge
  delete mem["dtd-budget"]; at("2027-04-10T09:00:00");
  for (const m of ["01", "02", "03", "04"]) { B.add({ t: "out", a: 11.99, c: "abo", n: "Spotify", d: `2027-${m}-05` }); B.add({ t: "in", a: 2300, c: "gehalt", n: "Gehalt", d: `2027-${m}-01` }); B.add({ t: "out", a: 40 + 9 * +m, c: "food", n: "Billa", d: `2027-${m}-03` }); }
  same(plain(B.findRecurring()).map(r => [r.n, r.a, r.day, r.every]).sort(), [["Gehalt", 2300, 1, 1], ["Spotify", 11.99, 5, 1]], "regelmäßige Buchungen erkannt, schwankende Einkäufe nicht");
  ok(!/\d\s?€/.test(B.summary(B.analyze())) && /€/.test(B.summary(B.analyze(), true)), "Text für die KI: Beträge nur mit Freigabe");
}

// ---------- 2. Kontoauszug ----------
{
  const { D } = site(["budget.js", "trimport.js", "budget-import.js"], { now: "2026-12-28T10:00:00", extra: { $: () => null, openDrawer() {}, closeDrawer() {} } }), I = D.budgetImport;
  const run = buf => { const r = I.read(I.decode(new Uint8Array(buf).buffer)), e = I.entries(r); return { l: plain(e.list).map(x => [x.d.slice(5), x.t, x.a, x.n, x.c || "", ...(x.own ? ["eigen"] : [])]), skip: plain(e.skip) }; };
  const AT = "AT00 0000 0000 0000 0000";
  // George (Erste Bank/Sparkasse): UTF-16, Komma, alles in Anführungszeichen
  const g = [["Buchungsdatum", "Partnername", "Partner IBAN", "BIC/SWIFT", "Partner Kontonummer", "Bankleitzahl", "Betrag", "Währung", "Buchungs-Info", "Buchungsreferenz", "Notiz"],
    ["26.12.2026", "BILLA DANKT 0001234", AT, "XXXXATWW", "", "", "-23,45", "EUR", "BILLA DANKT 0001234 P K1 26.12.UM 14:03", "REF2", ""],
    ["23.12.2026", "Mag. Muster Hausverwaltung", AT, "XXXXATWW", "", "", "-880,00", "EUR", "Miete Dezember", "REF5", ""],
    ["01.12.2026", "Beispiel GmbH", AT, "XXXXATWW", "", "", "2.400,00", "EUR", "Gehalt 12/2026", "REF27", ""],
    ["14.12.2026", "Umbuchung", AT, "XXXXATWW", "", "", "-500,00", "EUR", "Umbuchung Sparkonto", "REF14", ""]].map(r => r.map(c => `"${c}"`).join(",")).join("\r\n");
  same(run(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(g, "utf16le")])).l,
    [["12-26", "out", 23.45, "Billa", "food"], ["12-23", "out", 880, "Mag. Muster Hausverwaltung", "wohnen"], ["12-01", "in", 2400, "Beispiel", "gehalt"], ["12-14", "out", 500, "Umbuchung", "save", "eigen"]], "Auszug im Aufbau von George");
  // ohne Kopfzeile, Windows-Zeichensatz (Raiffeisen ELBA, BAWAG)
  same(run(Buffer.from(['27.12.2026;"Bezahlung Karte 26.12. 18:22 K002 SPAR DANKT 4711 GRAZ 8010";27.12.2026;-18,90;EUR;27.12.2026 04:11:22:333', '25.12.2026;"Verwendungszweck: Rechnung 998877 Zahlungsreferenz: 0099 Auftraggeber: Netflix International B.V. IBAN: NL00INGB0000000000";25.12.2026;-13,99;EUR;25.12.2026 04:11:22:333',
    '08.12.2026;"Verwendungszweck: Gehalt 12 Auftraggeber: Musterfirma GesmbH IBAN: AT000000000000000000";08.12.2026;2.150,00;EUR;08.12.2026 04:11:22:333', '20.12.2026;"Bezahlung Karte 19.12. 09:15 K002 ÖBB 4455 WIEN 1020";20.12.2026;-29,80;EUR;20.12.2026 04:11:22:333'].join("\r\n"), "latin1")).l,
    [["12-27", "out", 18.9, "Spar", "food"], ["12-25", "out", 13.99, "Netflix", "abo"], ["12-08", "in", 2150, "Musterfirma", "gehalt"], ["12-20", "out", 29.8, "ÖBB", "mobil"]], "Auszug ohne Kopfzeile, alter Zeichensatz");
  // Revolut: andere Währung und Stornos fallen weg, Aufladung ist eine Umbuchung
  const r = run(Buffer.from(["Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance", "CARD_PAYMENT,Current,2026-12-27 10:11:12,2026-12-27 12:00:00,Uber,-12.40,0.00,EUR,COMPLETED,100.00", "CARD_PAYMENT,Current,2026-12-26 10:11:12,2026-12-26 12:00:00,Steam,-19.99,0.00,EUR,REVERTED,100.00",
    "TOPUP,Current,2026-12-25 10:11:12,2026-12-25 12:00:00,Top-Up by *1234,200.00,0.00,EUR,COMPLETED,100.00", "CARD_PAYMENT,Current,2026-12-24 10:11:12,2026-12-24 12:00:00,Tokyo Store,-3200,0.00,JPY,COMPLETED,100.00"].join("\n")));
  ok(r.l.length === 2 && r.l[0][3] === "Uber" && r.l[1][5] === "eigen" && r.skip.cur === 1 && r.skip.state === 1, `Auszug mit Fremdwährung und Storno (${JSON.stringify(r)})`);
  // Vorspann vor der Kopfzeile, getrennte Spalten Soll und Haben
  same(run(Buffer.from('"Girokonto";"DE00"\n"Kontostand vom 28.12.2026:";"1.234,56 €"\n""\n"Buchungsdatum";"Wertstellung";"Status";"Zahlungspflichtige*r";"Zahlungsempfänger*in";"Verwendungszweck";"Umsatztyp";"IBAN";"Betrag (€)";"Gläubiger-ID"\n"27.12.26";"27.12.26";"Gebucht";"ISSUER";"LIDL DIENSTL";"x";"Ausgang";"DE00";"-22,15";""\n"26.12.26";"26.12.26";"Gebucht";"Arbeitgeber AG";"Kunde";"Lohn";"Ausgang";"DE00";"1.900,00";""')).l,
    [["12-27", "out", 22.15, "Lidl Dienstl", "food"], ["12-26", "in", 1900, "Arbeitgeber", "gehalt"]], "Auszug mit Vorspann");
  same(run(Buffer.from("Buchungstag;Buchungstext;Soll;Haben;Saldo\n27.12.2026;PENNY SAGT DANKE 4321;17,80;;1.000,00\n26.12.2026;Einzahlung;;300,00;1.000,00")).l,
    [["12-27", "out", 17.8, "Penny", "food"], ["12-26", "in", 300, "Einzahlung", ""]], "Auszug mit Soll und Haben");
}

// ---------- 3. Erinnerungen ----------
{
  const { D } = site(["reminders.js"], { now: "2026-12-28T10:00:00" }), R = D.reminders;   // ein Montag
  for (const [t, want] of [
    ["Erinnere mich am Freitag an die Steuererklärung", ["2027-01-01", "", "", "Steuererklärung"]], ["Erinner mich morgen, dass ich die Miete zahle", ["2026-12-29", "", "", "Miete zahlen"]],
    ["Erinnere mich in 3 Tagen an den Zahnarzt", ["2026-12-31", "", "", "Zahnarzt"]], ["erinnere mich am 15.1. um 18 Uhr an die Versicherung", ["2027-01-15", "18:00", "", "Versicherung"]],
    ["Erinnere mich jeden Monat am 1. an den Sparplan", ["2027-01-01", "", "m", "Sparplan"]], ["Erinnere mich jeden Freitag um 9 Uhr daran, das Depot anzuschauen", ["2027-01-01", "09:00", "w", "Depot anschauen"]],
    ["Erinnere mich um 8 Uhr an die Tabletten", ["2026-12-29", "08:00", "", "Tabletten"]], ["Neue Erinnerung: Reifen wechseln am 1. April", ["2027-04-01", "", "", "Reifen wechseln"]],
    ["Kannst du mich morgen früh an den Pass erinnern?", ["2026-12-29", "08:00", "", "Pass"]], ["Erinnere mich jedes Jahr am 24. Dezember an Geschenke", ["2027-12-24", "", "y", "Geschenke"]],
    ["Erinnere mich täglich um 20 Uhr an die Ausgaben", ["2026-12-28", "20:00", "d", "Ausgaben"]], ["Erinnere mich in einem Monat an den Vertrag", ["2027-01-28", "", "", "Vertrag"]],
  ]) { const p = R.parse(t); same(p && [p.d || "", p.h || "", p.every || "", p.t], want, `Erinnerung „${t}“`); }
  ok(R.parse("Was kostet Miete?") === null && R.parse("Erinnerungen") === null, "Fragen sind keine Erinnerung");
  const a = R.add({ t: "Miete", d: "2026-12-01", every: "m", day: 31 });
  ok(R.due().length === 1 && R.done(a.id).d === "2027-01-31", "Monatsletzter: nach dem Abhaken am 31. Jänner wieder fällig");
  const b = R.add({ t: "Test; Komma, Zeile", d: "2026-12-31", h: "23:45" }), ics = R.ics(b);
  ok(/SUMMARY:Test\\; Komma\\, Zeile/.test(ics) && /DTSTART:20261231T234500/.test(ics) && /DTEND:20270101T001500/.test(ics) && /BEGIN:VALARM/.test(ics) && ics.split("\r\n").length > 10, "Kalenderdatei: Sonderzeichen geschützt, über Mitternacht, mit Hinweis");
  R.done(b.id); ok(R.list().length === 1, "einmalige Erinnerung nach dem Abhaken weg");
}

// ---------- 4. Einstiegsplan ----------
{
  const stocks = JSON.parse(read("tests/browser/fixtures/stocks.json")), items = Object.fromEntries(stocks.items.map(x => [x.sym, x]));
  let snap = null; const firms = { firms: { SPEC: { role: "spec" } } };
  const D0 = { shared: { get: k => (k === "firms" ? firms : null), item: s => items[s] || null, setup: () => null }, pfSnapshot: () => snap, pfCurrency: () => "USD", pfRateOn: () => 1.25 };
  const { D, at } = site(["plan.js"], { now: "2026-12-28T10:00:00", dtd: D0 }), P = D.plan, today = "2026-12-28";
  // Aktie für Aktie dieselben Marken wie der Swing-Planer
  let states = {};
  for (const x of stocks.items) {
    const a = plain(P.setupFor(x, P.rules(), today)), b = plain(planner.setupFor(x, today));
    if (a.why === "flat") a.why = undefined;
    for (const k of ["state", "why", "entryType", "entry", "stop", "target", "stopPct", "targetPct", "s50", "s200", "ext", "earnSoon"]) if (JSON.stringify(a[k] ?? null) !== JSON.stringify(b[k] ?? null)) ok(false, `${x.sym}: ${k} im Plan ${a[k]}, im Swing-Planer ${b[k]}`);
    states[a.state] = (states[a.state] || 0) + 1; n++;
  }
  ok(["buy", "wait", "alert", "watch", "avoid"].every(k => states[k] > 0), `alle Zustände kommen in den Testdaten vor (${JSON.stringify(states)})`);
  // Betrag: 1 % Risiko, höchstens 10 % je Aktie, spekulative Werte die Hälfte, vorhandene Anteile zählen mit
  const buy = { sym: "KAUF", tv: "NASDAQ:KAUF", name: "Kauf AG", type: "Aktie", last: 100, atr: 2, d20: 1, d50: 1, d200: 12, mom: 20, dHi52: -4, hi52: 104.2 };
  items.KAUF = buy; items.SPEC = { ...buy, sym: "SPEC" }; items.RUHIG = { ...buy, sym: "RUHIG", atr: 0.4 }; items.KNAPP = { ...buy, sym: "KNAPP", d50: 0.2, d200: 0.5 };
  P.setCfg({ capital: 20000, risk: 1, max: 10 });
  let p = P.get("KAUF");
  ok(p.state === "buy" && p.stop === 94 && p.target === 112 && p.stopPct === -6 && p.size.eur === 2000 && p.size.capped && p.size.loss === 120 && Math.abs(p.size.qty - 2000 / 80) < 1e-9, `Kauf: 10 % von 20.000 €, Stop −6 %, Stück mit Wechselkurs (${JSON.stringify(p.size)})`);
  P.setCfg({ risk: 0.5 }); p = P.get("KAUF");
  ok(p.size.eur === 1667 && p.size.loss === 100 && !p.size.capped, `halbes Prozent Risiko: 100 € Verlust am Stop (${p.size.eur}, ${p.size.loss})`);
  P.setCfg({ risk: 1 });
  ok(P.get("SPEC").size.eur === 1000 && P.get("SPEC").size.spec, "spekulativer Wert: halb so viel");
  ok(P.get("RUHIG").size.eur === 2000, "ruhige Aktie: Obergrenze greift");
  ok(P.get("KNAPP").edge === true && /hauchdünn/.test(P.when(P.get("KNAPP"))), "hauchdünn über dem 200-Tage-Schnitt: ehrlicher Hinweis");
  P.setCfg({ capital: null }); at("2026-12-28T10:01:00");
  ok(P.get("KAUF").size.need === true && /Depotwert/.test(P.howMuch(P.get("KAUF"))), "ohne Depotwert und Kapital kein erfundener Betrag");
  snap = { value: 10000, rows: [{ sym: "KAUF", eur: { value: 600 } }] }; at("2026-12-28T10:02:00");
  ok(P.get("KAUF").size.eur === 400 && P.get("KAUF").size.held === 600, `vorhandene 600 € zählen zur Obergrenze von 1.000 € (${P.get("KAUF").size.eur})`);
  snap = { value: 10000, rows: [{ sym: "KAUF", eur: { value: 1500 } }] }; at("2026-12-28T10:03:00");
  p = P.get("KAUF"); ok(p.size.full && P.amount(p) === "genug davon" && /Davon haben Sie genug: 15 %/.test(P.howMuch(p)), "schon mehr als 10 %: kein Nachkauf");
  ok(P.setCfg({ capital: 5 }).capital === null && P.setCfg({ risk: 7 }).risk === 1 && P.setCfg({ max: 99 }).max === 10, "unsinnige Einstellungen werden verworfen");
}

// ---------- 5. Börsentage ----------
{
  const src = read("app.js"), a = src.indexOf("const ymd = "), c = src.indexOf("function duration(ms)");
  ok(a > 0 && c > a, "Kalender in app.js gefunden");
  const m = new Function(`${src.slice(a, c)}; return { holidays, marketState, MARKETS };`)();
  const week = d => ![0, 6].includes(new Date(`${d}T00:00Z`).getUTCDay());
  for (const y of [2026, 2027]) {
    const us = [...m.holidays("NYSE", y).off].filter(week).sort(), bot = [...trendBot.HOLIDAYS].filter(d => d.startsWith(String(y))).sort();
    same(us, bot, `NYSE-Feiertage ${y} wie beim Trend-Bot`);
  }
  same([...m.holidays("Xetra", 2027).off].filter(week).sort(), ["2027-01-01", "2027-03-26", "2027-03-29", "2027-12-24", "2027-12-31"], "Xetra-Feiertage 2027");
  const st = (name, iso) => { const s = m.marketState(m.MARKETS.find(x => x.name === name), new Date(iso)); return `${s.open ? "offen" : "zu"}${s.free ? " Feiertag" : ""}${s.short ? " kurz" : ""}`; };
  for (const [name, iso, want] of [["Xetra", "2026-12-29T10:00:00Z", /^offen$/], ["Xetra", "2026-12-31T10:00:00Z", /^zu/], ["NYSE", "2027-01-01T15:00:00Z", /^zu/], ["NYSE", "2026-11-27T17:30:00Z", /^offen/], ["NYSE", "2026-11-27T18:30:00Z", /^zu/], ["NYSE", "2026-10-26T13:45:00Z", /^offen$/]]) ok(want.test(st(name, iso)), `${name} ${iso}: ${st(name, iso)}`);
}

if (bad.length) { console.log(`\n${bad.length} von ${n} Prüfungen fehlgeschlagen.`); process.exit(1); }
console.log(`Seiten-Logik: alle ${n} Prüfungen bestanden.`);
