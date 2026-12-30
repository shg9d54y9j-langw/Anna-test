// Rechnungen und Sätze der Seite ohne Browser prüfen: Haushaltsbuch (budget.js), Kontoauszug und Mitteilungen (budget-import.js,
// mitteilungen.js), Erinnerungen
// (reminders.js), Einstiegsplan (plan.js – muss Aktie für Aktie dasselbe sagen wie der Swing-Planer im Skript), Börsen-Feiertage
// (app.js – müssen zu den Listen des Trend-Bots passen), Rechner (rechner.js), Zeitmaschine (zeitmaschine.js), Depot-Risiko (modell.js)
// und was Mia davon versteht (mia-rechnen.js). Jede Zahl wird hier auf einem anderen Weg nachgerechnet. Alle Beträge, Konten und
// Auszüge sind erfunden. Aufruf: node tests/site-logic.mjs
import { readFileSync, readdirSync } from "node:fs";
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
    location: { hash: "", origin: "https://beispiel.test", pathname: "/", search: "" }, localStorage: { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } },
    document: { addEventListener() {}, getElementById: () => null, hidden: false }, CustomEvent: class { constructor(type, o) { this.type = type; this.detail = o && o.detail; } }, ...extra });
  for (const f of files) vm.runInContext(read(f), ctx, { filename: f });
  return { D: win.DTD, mem, ctx, at: s => { t = new Real(s).getTime(); } };
}
const plain = x => JSON.parse(JSON.stringify(x));

// ---------- 1. Haushaltsbuch: Sätze verstehen ----------
{
  const { D, mem, at } = site(["budget.js"], { now: "2026-12-14T10:00:00" }), B = D.budget;
  const P = t => plain(B.parse(t)).map(e => [e.t, e.a, e.c, e.d.slice(5), e.n, ...(e.every ? [`${e.every}M/${e.day}`] : []), ...(e.r ? ["zurück"] : [])]);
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
    // Geld zurück von einem Geschäft mindert dort die Ausgaben; von Menschen oder vom Finanzamt ist es eine Einnahme
    ["Amazon hat 30 Euro zurückgezahlt", [["out", 30, "shop", "12-14", "Amazon", "zurück"]]],
    ["Zalando 50 zurück", [["out", 50, "shop", "12-14", "Zalando", "zurück"]]],
    ["gestern 49,90 Rückerstattung Zalando", [["out", 49.9, "shop", "12-13", "Zalando", "zurück"]]],
    ["30 Euro von Amazon erstattet", [["out", 30, "shop", "12-14", "Amazon", "zurück"]]],
    ["ÖBB 20 Euro storniert", [["out", 20, "mobil", "12-14", "ÖBB", "zurück"]]],
    ["Paul hat 20 Euro zurückgezahlt", [["in", 20, "sonst", "12-14", "Paul"]]],
    ["300 Euro Steuerausgleich zurückbekommen", [["in", 300, "sonst", "12-14", "Steuerausgleich"]]],
    ["Kaution 1500 zurückbekommen", [["in", 1500, "sonst", "12-14", "Kaution"]]],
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

// ---------- 1b. Haushaltsbuch: Erstattungen, Aufteilen, Suchen, Tage, Auffälliges, Fixkosten mit neuem Preis, Excel-Datei ----------
{
  const { D, mem, at } = site(["budget.js"], { now: "2026-12-14T10:00:00" }), B = D.budget, db = () => JSON.parse(mem["dtd-budget"]);
  const put = l => B.addMany(l.map(([d, t, a, c, n, x = {}]) => ({ d, t, a, c, n, ...x }))), last = () => B.list()[0], by = n => B.list().filter(e => e.n === n);
  put([["2026-12-01", "in", 2000, "gehalt", "Beispiel GmbH"], ["2026-12-02", "out", 120, "shop", "Zalando"], ["2026-12-05", "out", 50, "food", "Billa"], ["2026-12-05", "out", 8.5, "out", "Kaffeehaus"], ["2026-12-10", "out", 100, "save", "Sparplan"], ["2026-11-20", "out", 60, "food", "Billa"]]);
  // Erstattung: mindert die Kategorie, zählt nicht als Einnahme und wird nicht hochgerechnet
  put([["2026-12-09", "out", 40, "shop", "Zalando", { r: 1 }]]);
  let an = B.analyze("2026-12"); const cat = (a, id) => a.cats.find(c => c.id === id);
  ok(an.income === 2000 && cat(an, "shop").sum === 80 && Math.abs(an.out - 138.5) < .001 && an.back === 40, `Erstattung mindert Shopping auf 80 € und die Ausgaben, die Einnahmen bleiben 2.000 € (${an.income}, ${cat(an, "shop").sum}, ${an.out})`);
  ok(B.val({ t: "out", a: 40, r: 1 }) === -40 && B.plus({ t: "out", r: 1 }) === true && B.plus({ t: "out" }) === false, "val und plus kennen Erstattungen");
  B.addMany([{ d: "2026-12-10", t: "out", a: 10, c: "save", n: "X", r: 1 }, { d: "2026-12-10", t: "in", a: 10, c: "sonst", n: "Y", r: 1 }]);
  ok(by("X")[0].r === undefined && by("Y")[0].r === undefined, "beim Sparen und bei Einnahmen gibt es keine Erstattung");
  B.removeMany([...by("X"), ...by("Y")].map(e => e.id));
  // Kategorie wählen: gemerkt fürs nächste Mal; „zählt nicht mit“ entfernt und merkt es sich; Rückgängig stellt alles wieder her
  put([["2026-12-11", "out", 12, "other", "Trafik Huber", { q: 1 }], ["2026-12-12", "out", 14, "other", "Trafik Huber", { q: 1 }], ["2026-12-12", "in", 30, "sonst", "About You", { q: 1 }], ["2026-12-13", "out", 200, "other", "Anna Huber", { q: 1 }]]);
  let old = B.setCat(by("Trafik Huber").map(e => e.id), "food");
  ok(by("Trafik Huber").every(e => e.c === "food" && !e.q) && B.ruleOf("Trafik Huber") === "food" && B.catOf("Trafik Huber Wien") === "food" && old.length === 2, "Kategorie für beide Einträge gewählt und gemerkt");
  B.put(old); ok(by("Trafik Huber").every(e => e.c === "other" && e.q === 1) && B.list().length === 11, "Rückgängig stellt die Einträge wieder her");
  B.setCat(by("Trafik Huber").map(e => e.id), "food");
  B.setCat(by("About You").map(e => e.id), "r:shop");
  ok(by("About You")[0].t === "out" && by("About You")[0].r === 1 && by("About You")[0].c === "shop" && cat(B.analyze("2026-12"), "shop").sum === 50, "„Erstattung: Shopping“ macht aus der Einnahme eine Erstattung");
  B.setCat(by("About You").map(e => e.id), "sonst"); ok(by("About You")[0].t === "in" && !by("About You")[0].r, "und zurück zur Einnahme");
  B.setCat(by("About You").map(e => e.id), "r:shop");
  old = B.setCat(by("Anna Huber").map(e => e.id), "-");
  ok(!by("Anna Huber").length && B.ruleOf("Anna Huber") === "-" && B.catOf("Anna Huber") === null && old[0].a === 200, "„Zählt nicht mit“: Eintrag weg, der Name ist gemerkt, die Kategorie bleibt offen");
  ok(!B.setCat(["b0000"], "food").length && !B.setCat(by("Billa").map(e => e.id), "gehalt").length && by("Billa").every(e => e.c === "food"), "unbekannter Eintrag oder falsche Art: nichts passiert");
  // Aufteilen
  const billa = by("Billa").find(e => e.d === "2026-12-05"); B.update(billa.id, { a: 50 });
  let sp = B.split(billa.id, 20, "shop");
  ok(sp && by("Billa").length === 3 && by("Billa").some(e => e.a === 30 && e.o === 50 && e.c === "food") && by("Billa").some(e => e.a === 20 && e.s === 1 && e.c === "shop"), "Aufteilen: 30 € Lebensmittel und 20 € Shopping, der ganze Betrag bleibt gemerkt");
  B.put([sp.old], [sp.neu.id]); ok(by("Billa").length === 2 && by("Billa").some(e => e.a === 50 && !e.o), "Aufteilen rückgängig");
  sp = B.split(billa.id, 25, "-"); ok(sp.neu === null && by("Billa").length === 2 && by("Billa").some(e => e.a === 25 && e.o === 50), "„zahlt jemand anders“: nur der eigene Teil bleibt");
  ok(B.split(billa.id, 25, "food") === null && B.split(billa.id, 0, "food") === null && B.split(billa.id, 5, "gibtsnicht") === null && B.split(by("Beispiel GmbH")[0].id, 5, "food") === null, "ungültig aufgeteilt: nichts passiert");
  // Betrag von Hand geändert: Der Betrag der Bank bleibt für den Abgleich gemerkt
  put([["2026-12-13", "out", 80, "out", "Gasthaus", { h: "mt123456789012" }]]); B.update(by("Gasthaus")[0].id, { a: 40 });
  ok(by("Gasthaus")[0].a === 40 && by("Gasthaus")[0].o === 80 && by("Gasthaus")[0].h === "mt123456789012", "geänderter Betrag: der ursprüngliche bleibt gemerkt");
  // Suchen
  const f = (q, l) => { const r = B.find(q, l); return r ? [r.items.length, Math.round(r.out * 100) / 100, Math.round(r.in * 100) / 100] : null; };
  for (const [q, want] of [["Billa", [2, 85, 0]], ["billa dezember", [1, 25, 0]], ["Billa im November 2026", [1, 60, 0]], ["lebensmittel", [4, 111, 0]], ["zalando", [2, 80, 0]], ["zala", [2, 80, 0]], ["über 90", [3, 120, 2000]], ["zalando über 100", [1, 120, 0]], ["unter 10", [1, 8.5, 0]],
    ["zwischen 50 und 70 euro", [1, 60, 0]], ["8,50", [1, 8.5, 0]], ["8", [1, 8.5, 0]], ["5.12.", [2, 33.5, 0]], ["05.12.2026", [2, 33.5, 0]], ["gestern", [1, 40, 0]], ["diese Woche", [0, 0, 0]], ["letzte Woche", [6, -4, 0]], ["letzten Monat", [1, 60, 0]], ["Einnahmen", [1, 0, 2000]], ["Erstattung", [2, -70, 0]], ["gibt es nicht", [0, 0, 0]], ["", null], ["bei", [1, 0, 2000]], ["sparplan", [1, 0, 0]]])
    ok(JSON.stringify(f(q)) === JSON.stringify(want), `Suche „${q}“ → ${JSON.stringify(f(q))}`);
  put([["2026-12-06", "out", 300, "fun", "Hotel Roma #rom"], ["2026-10-06", "out", 80, "fun", "Trattoria #rom"]]);
  ok(f("#rom")[1] === 380 && B.find("#rom").months.length === 2 && B.find("#rom").avg === 190 && f("ohne kategorie")[0] === 0, "Suche nach eigenem Schlagwort #rom: Summe, Schnitt, Monate");
  ok(B.find("sparplan").save === 100, "Gespartes hat in der Suche eine eigene Summe");
  ok([B.find("50% rabatt"), B.find("((( [a"), B.find("a".repeat(200))].every(r => r && r.items.length === 0), "seltsame Eingaben stören die Suche nicht");
  // Tage
  const T = B.days("2026-12"); ok(T["2026-12-05"].out === 33.5 && T["2026-12-05"].n === 2 && T["2026-12-09"].out === -40 && T["2026-12-01"].in === 2000 && T["2026-12-10"].out === 0 && !T["2026-12-03"], "Tagessummen: Erstattung zieht ab, Sparen zählt nicht als Ausgabe");
  // Doppelt abgebucht, Abo teurer
  put([["2026-12-12", "out", 39.9, "shop", "MediaMarkt"], ["2026-12-13", "out", 39.9, "shop", "MediaMarkt"], ["2026-10-03", "out", 12.99, "abo", "Netflix"], ["2026-11-03", "out", 12.99, "abo", "Netflix"], ["2026-12-03", "out", 15.99, "abo", "Netflix"], ["2026-12-11", "out", 2.4, "mobil", "Wiener Linien"], ["2026-12-12", "out", 2.4, "mobil", "Wiener Linien"]]);
  let ch = plain(B.checks("2026-12"));
  ok(ch.length === 2 && ch[0].kind === "double" && ch[0].n === "MediaMarkt" && ch[0].a === 39.9 && ch[1].kind === "price" && ch[1].was === 12.99 && ch[1].a === 15.99 && Math.abs(ch[1].more - 36) < .5, `Auffällig: MediaMarkt doppelt, Netflix 3 € teurer = 36 € im Jahr (${JSON.stringify(ch)})`);
  B.update(ch[0].id, { y: 1 }); B.update(ch[1].id, { y: 1 }); ok(!B.checks("2026-12").length, "„Passt so“: beide Hinweise weg");
  put([["2026-12-01", "out", 14, "out", "Kantine"], ["2026-12-02", "out", 14, "out", "Kantine"], ["2026-12-03", "out", 14, "out", "Kantine"]]); ok(!B.checks("2026-12").length, "dreimal derselbe Preis (Kantine) ist kein Verdacht");
  // Fixkosten mit neuem Preis: die echte Zahlung zählt, nicht zweimal
  const spo = B.addFix({ t: "out", a: 10.99, c: "abo", n: "Spotify", day: 8, every: 1, from: "2026-12" }).fix;
  let hit = B.fixFor({ t: "out", a: 12.99, d: "2026-12-09", n: "Spotify AB" });
  ok(hit && hit.f.id === spo.id && hit.e && hit.e.a === 10.99, "Spotify AB 12,99 € gehört zu den Fixkosten „Spotify“ 10,99 €");
  let u = B.takeFix(hit, { t: "out", a: 12.99, d: "2026-12-09", n: "Spotify AB", h: "mtabcabcabcabc" });
  ok(by("Spotify").length === 1 && by("Spotify")[0].a === 12.99 && by("Spotify")[0].d === "2026-12-09" && B.fixed().find(x => x.id === spo.id).a === 12.99, "ein Eintrag mit dem neuen Preis, die Fixkosten ab jetzt auch");
  B.untakeFix(u); ok(by("Spotify")[0].a === 10.99 && by("Spotify")[0].d === "2026-12-08" && B.fixed().find(x => x.id === spo.id).a === 10.99, "Rückgängig: alter Preis wieder da");
  const ver = B.addFix({ t: "out", a: 50, c: "health", n: "Uniqa", day: 16, every: 1, from: "2026-12" }).fix;
  hit = B.fixFor({ t: "out", a: 52, d: "2026-12-14", n: "Uniqa Versicherung" }); u = B.takeFix(hit, { t: "out", a: 52, d: "2026-12-14", n: "Uniqa Versicherung", h: "mtabcabcabcabd" });
  ok(hit && !hit.e && by("Uniqa Versicherung").length === 1 && by("Uniqa Versicherung")[0].f === ver.id && B.fixed().find(x => x.id === ver.id).next === "2027-01-16", "zwei Tage vor dem Termin abgebucht: verknüpft, der nächste Termin ist im Jänner");
  at("2026-12-17T10:00:00"); B.runFixed(); ok(by("Uniqa").length === 0 && by("Uniqa Versicherung").length === 1, "am Termin kommt kein zweiter Eintrag"); at("2026-12-14T10:00:00");
  ok(B.fixFor({ t: "out", a: 30, d: "2026-12-09", n: "Spotify" }) === null && B.fixFor({ t: "out", a: 12.99, d: "2026-12-25", n: "Spotify" }) === null && B.fixFor({ t: "out", a: 12.99, d: "2026-12-09", n: "Billa" }) === null, "viel teurer, weit weg oder anderer Name: keine Fixkosten");
  put([["2026-11-28", "out", 22, "abo", "A1 Telekom"]]); B.addFix({ t: "out", a: 20, c: "abo", n: "A1 Telekom", day: 28, every: 1, from: "2026-11" });
  ok(by("A1 Telekom").length === 1 && by("A1 Telekom")[0].f && B.fixed().find(x => x.n === "A1 Telekom").a === 22, "neue Fixkosten übernehmen den schon gebuchten Betrag mit neuem Preis");
  // Kategorie eines Eintrags aus den Fixkosten geändert: die Fixkosten ziehen mit, Rückgängig stellt beides wieder her
  const kv = B.addFix({ t: "out", a: 12, c: "other", n: "Vereinsbeitrag", day: 3, every: 1, from: "2026-12" }).fix; old = B.setCat(by("Vereinsbeitrag").map(e => e.id), "fun");
  ok(by("Vereinsbeitrag")[0].c === "fun" && B.fixed().find(x => x.id === kv.id).c === "fun" && B.ruleOf("Vereinsbeitrag") === "fun", "Kategorie gewählt: Eintrag, Fixkosten und Gemerktes stimmen überein");
  B.put(old); ok(by("Vereinsbeitrag")[0].c === "other" && B.fixed().find(x => x.id === kv.id).c === "other" && B.ruleOf("Vereinsbeitrag") === null, "Rückgängig: Eintrag, Fixkosten und Gemerktes wie vorher");
  // doppelt abgebucht, dazwischen etwas anderes aus demselben Geschäft
  put([["2026-12-08", "out", 23.45, "food", "Interspar"], ["2026-12-08", "out", 4.2, "food", "Interspar"], ["2026-12-09", "out", 23.45, "food", "Interspar"]]);
  ch = plain(B.checks("2026-12")); ok(ch.length === 1 && ch[0].kind === "double" && ch[0].a === 23.45, `doppelte Abbuchung mit einem anderen Einkauf dazwischen (${JSON.stringify(ch)})`); B.update(ch[0].id, { y: 1 });
  // Excel-Datei
  const csv = B.csv([{ d: "2026-12-05", t: "out", a: 1234.5, c: "food", n: '=HYPERLINK("x")' }, { d: "2026-12-01", t: "in", a: 2000, c: "gehalt", n: "Lohn; Dezember" }, { d: "2026-12-06", t: "out", a: 40, c: "shop", n: "Zalando", r: 1 }]), L = csv.split("\r\n");
  ok(csv.startsWith("\ufeff\"Datum\";") && L[1] === '01.12.2026;"Einnahme";2000,00;"Gehalt & Lohn";"Lohn; Dezember";""' && L[2] === `05.12.2026;"Ausgabe";-1234,50;"Lebensmittel & Drogerie";"'=HYPERLINK(""x"")";""` && L[3].startsWith('06.12.2026;"Erstattung";40,00;'), `Excel-Datei: Strichpunkt, Dezimalkomma, keine Formeln (${L[2]})`);
  // Regeln: Bezeichnungen der Kategorien sind keine Namen; nur die letzten 400 bleiben, das Neueste zuerst gerettet
  B.learn([{ t: "out", c: "fun", n: "Sonstiges" }]); ok(!db().rules.sonstiges, "„Sonstiges“ wird nicht als Geschäft gelernt");
  B.learn(Array.from({ length: 420 }, (_, i) => ({ t: "out", c: "fun", n: `Laden ${"abcdefghijklmnopqrstuvwxyz"[i % 26]}${"abcdefghijklmnopqrstuvwxyz"[Math.floor(i / 26)]}x` }))); B.learn([{ t: "out", c: "food", n: "Neuester" }]);
  ok(B.ruleOf("Neuester") === "food" && B.ruleOf("Trafik Huber") === null, "über 400 gelernte Namen: das Älteste fällt weg, das Neueste bleibt");
}

// ---------- 1c. Haushaltsbuch: bis zum Gehalt, Kontostand, Tempo, Umschichten, Kündigung, eigene Kategorien, Umbenennen ----------
{
  const { D, mem, at } = site(["budget.js"], { now: "2026-12-14T10:00:00" }), B = D.budget, db = () => JSON.parse(mem["dtd-budget"]), cat = (a, id) => a.cats.find(c => c.id === id);
  const fix = (t, a, c, n, day, every = 1, from = "2026-12") => B.addFix({ t, a, c, n, day, every, from }).fix;
  const pay = fix("in", 2300, "gehalt", "Gehalt", 28), rent = fix("out", 780, "wohnen", "Miete", 1), nf = fix("out", 13.99, "abo", "Netflix", 9), ins = fix("out", 312, "health", "Haushaltsversicherung", 12, 12, "2027-01");
  fix("in", 60, "neben", "Nachhilfe", 20); fix("out", 200, "save", "Sparplan", 31);
  // Gehaltstag: das Gehalt, nicht die Nachhilfe; am Gehaltstag selbst zählt schon der nächste
  same([B.payday().d, B.payday().a], ["2026-12-28", 2300], "nächster Gehaltstag aus den Fixkosten, Kleines zählt nicht");
  same(plain(B.ahead("2027-01-31")).map(f => [f.d.slice(2), f.n]), [["26-12-20", "Nachhilfe"], ["26-12-28", "Gehalt"], ["26-12-31", "Sparplan"], ["27-01-01", "Miete"], ["27-01-09", "Netflix"], ["27-01-12", "Haushaltsversicherung"], ["27-01-20", "Nachhilfe"], ["27-01-28", "Gehalt"], ["27-01-31", "Sparplan"]], "Fälliges der Reihe nach über den Jahreswechsel");
  same(plain(B.upcoming()).map(f => f.n), ["Nachhilfe", "Gehalt", "Sparplan"], "im laufenden Monat nur bis Monatsende");
  let o = B.outlook();
  ok(o.days === 14 && o.out === 0 && o.inc === 60 && o.free === null && o.bal === null, `bis zum Gehalt: 14 Tage, 60 € kommen noch, ohne Kontostand keine Zahl für „frei“ (${JSON.stringify([o.days, o.out, o.inc, o.free])})`);
  at("2026-12-29T18:00:00"); B.runFixed();
  B.setBalance(1500); B.setOpt({ buf: 100 });
  o = B.outlook();
  ok(o.pay.d === "2027-01-28" && o.days === 30 && Math.abs(o.out - (200 + 780 + 13.99 + 312)) < 1e-9 && o.inc === 60 && Math.abs(o.free - (1500 + 60 - 1305.99 - 100)) < 1e-9, `nach dem Gehalt: alles bis 28. Jänner, Puffer abgezogen (${o.free})`);
  // Was nach dem Kontostand dazukommt, zählt mit – was davor war, steckt schon drin
  at("2026-12-29T18:05:00"); B.add({ t: "out", a: 40, c: "food", n: "Billa", d: "2026-12-29" }); B.add({ t: "out", a: 25, c: "food", n: "Hofer", d: "2026-12-27" });
  B.addMany([{ t: "out", a: 9, c: "out", n: "Bank", d: "2026-12-29", h: "abc12345" }]);
  ok(B.balance().v === 1460 && B.balance().n === 1, `Kontostand: neue Ausgabe von heute zählt, Nachgetragenes und Eingelesenes vom selben Tag nicht (${B.balance().v})`);
  at("2027-01-02T09:00:00"); B.runFixed();
  ok(B.balance().v === 1460 - 200 - 780, `Kontostand läuft mit den Fixkosten mit (${B.balance().v})`);
  ok(Math.abs(B.outlook().out - (13.99 + 312)) < 1e-9 && Math.abs(B.outlook().free - (480 + 60 - 325.99 - 100)) < 1e-9, "Gebuchtes ist vom Konto weg und steht nicht mehr in der Vorschau");
  B.setOpt({ bal: null, buf: 0 }); ok(B.balance() === null && !("buf" in B.opt()), "Kontostand und Puffer entfernt");
  // Rücklage für seltene Zahlungen
  same([B.reserve().list.length, B.reserve().v], [1, 26], "Jahresbetrag 312 €: 26 € im Monat zurücklegen");
  same([B.reserve().list[0].left, B.reserve().later.length, B.reserve().need], [1, 0, 0], "in zehn Tagen fällig: Ansparen geht sich nicht mehr aus, also kein Rat dazu");
  // Gekündigt: Am letzten Tag des Vertrags wird nicht mehr gebucht, danach fällt jede Abbuchung auf
  B.updateFix(nf.id, { to: "2027-02-09" });
  same(plain(B.ahead("2027-06-30")).filter(f => f.n === "Netflix").map(f => f.d), ["2027-01-09"], "gekündigt zum 9. Februar: nur noch die Abbuchung im Jänner");
  at("2027-02-11T09:00:00"); B.runFixed();
  ok(B.list().filter(e => e.n === "Netflix").map(e => e.d).join() === "2027-01-09,2026-12-09" && !B.fixed().some(f => f.n === "Netflix") && B.fixed(true).some(f => f.n === "Netflix" && f.over), "beendeter Vertrag bucht nicht mehr und steht nicht mehr bei den Fixkosten");
  ok(B.fixFor({ t: "out", a: 13.99, n: "Netflix", d: "2027-02-10" }) === null, "eine Abbuchung danach gehört nicht mehr zu den Fixkosten");
  B.add({ t: "out", a: 13.99, c: "abo", n: "Netflix", d: "2027-02-10" });
  same(plain(B.checks("2027-02")).map(c => [c.kind, c.n, c.to]), [["ended", "Netflix", "2027-02-09"]], "trotz Kündigung abgebucht: gemeldet");
  B.update(B.checks("2027-02")[0].id, { y: 1 }); ok(!B.checks("2027-02").length, "„Passt so“ gilt auch hier");
  B.updateFix(nf.id, { to: "" }); ok(B.fixed().some(f => f.n === "Netflix"), "Kündigung zurückgenommen");
  const rate = d => { at(`${d}T09:00:00`); const r = B.reserve(); return [r.list[0].next, r.list[0].left, Math.round(r.need * 100) / 100]; };
  same([rate("2027-01-13").length, ...rate("2027-02-11")], [3, "2028-01-12", 12, 26], "gerade bezahlt: zwölf Raten zu 26 €");
  same(rate("2027-07-15"), ["2028-01-12", 6, 52], "ein halbes Jahr vorher: sechs Raten zu 52 €");
  same(rate("2027-12-01"), ["2028-01-12", 2, 156], "sechs Wochen vorher: zwei Raten zu 156 €");
}
{
  // Tempo: Alltag gegen gleichmäßig verteilt; der Abstand zum Ende ist genau „noch frei“
  const { D, mem, at } = site(["budget.js"], { now: "2026-12-11T10:00:00" }), B = D.budget, cat = (a, id) => a.cats.find(c => c.id === id);
  const put = l => B.addMany(l.map(([d, a, c, n, x = {}]) => ({ d, t: "out", a, c, n, ...x })));
  B.addFix({ t: "in", a: 2000, c: "gehalt", n: "Gehalt", day: 1, every: 1, from: "2026-12" }); B.addFix({ t: "out", a: 700, c: "wohnen", n: "Miete", day: 2, every: 1, from: "2026-12" });
  put([["2026-12-03", 60, "food", "Billa"], ["2026-12-05", 30, "out", "Kaffeehaus"], ["2026-12-05", 20, "food", "Hofer", { r: 1 }], ["2026-12-10", 90, "shop", "Zalando"], ["2026-12-04", 120, "wohnen", "Strom"]]);
  let an = B.analyze(), t = B.tempo(an);
  same(plain(t.pts), [0, 0, 60, 60, 70, 70, 70, 70, 70, 160, 160], "Verlauf des Alltags ohne Miete und Strom, Erstattung abgezogen");
  ok(t.v === 160 && Math.abs(t.plan - t.v - an.free.v) < 1e-9 && t.by === "free" && Math.abs(t.diff - (1180 * 11 / 31 - 160)) < 1e-9, `Abstand zum Plan ist „noch frei“ (${t.plan}, ${an.free.v}, ${t.diff})`);
  B.setOpt({ buf: 150 }); an = B.analyze(); ok(an.free.v === 2000 - 700 - 120 - 160 - 150 && an.free.buf === 150 && B.tempo(an).plan === 1030, "Puffer bleibt außen vor, auch beim Tempo");
  // Umschichten: nur für diesen Monat, nie mehr als übrig ist, das eigentliche Limit bleibt
  B.setLimit("shop", 60); B.setLimit("food", 200); B.setLimit("out", 40);
  an = B.analyze();
  ok(cat(an, "shop").over && cat(an, "shop").left === -30, "Shopping 30 € über dem Limit");
  same(plain(B.spare(an)).map(s => [s.id, s.v]), [["food", 160], ["out", 10]], "Ausgleich möglich aus Lebensmittel und Auswärts essen");
  ok(!B.move("out", "shop", 40) && !B.move("mobil", "shop", 5) && !B.move("shop", "shop", 5) && B.move("food", "shop", 30), "umgeschichtet nur aus Kategorien mit Limit und nicht das ganze Limit");
  an = B.analyze();
  ok(!cat(an, "shop").over && cat(an, "shop").limit === 90 && cat(an, "shop").set === 60 && cat(an, "food").limit === 170 && B.limits().shop === 60, "30 € von Lebensmittel: beide Limits für diesen Monat angepasst");
  at("2027-01-05T10:00:00"); ok(!B.analyze().cats.find(c => c.id === "shop").moved && cat(B.analyze("2026-12"), "shop").moved === 30, "im nächsten Monat gilt wieder das eigentliche Limit");
  at("2026-12-11T10:00:00"); B.unmove("shop"); ok(cat(B.analyze(), "food").limit === 200 && !B.movesOf("food").length, "Umschichten zurückgenommen");
  // Eigene Kategorie: Stichwort, Limit, Fixkosten; gelöscht zählt alles zu Sonstiges
  const id = B.addOwn("Haustier", "need");
  ok(/^u/.test(id) && B.CATS[id].n === "Haustier" && Object.keys(B.CATS).slice(-3).join() === `${id},other,save` && B.addOwn("haustier") === id && B.addOwn("Mobilität") === "mobil" && B.addOwn(" <b> ") !== "" && B.own().length === 2, "eigene Kategorie angelegt, gleicher Name nicht doppelt");
  B.removeOwn(B.own()[1].id);
  same(plain(B.parse("Haustier 30")).map(e => [e.c, e.sure]), [[id, true]], "ihr Name wird beim Eintragen erkannt");
  for (const e of B.parse("Haustier 30")) B.add(e);
  B.setLimit(id, 25); an = B.analyze();
  ok(cat(an, id).sum === 30 && cat(an, id).over && cat(an, id).ref === null && an.flags.some(f => f.id === id && /über dem Limit/.test(f.text) && f.tip), "eigene Kategorie wird mit dem eigenen Limit verglichen");
  ok(B.updateOwn(id, { n: "Hund" }) && B.CATS[id].n === "Hund" && !B.updateOwn(id, { n: "Sonstiges" }), "umbenannt, aber nicht auf einen vorhandenen Namen");
  ok(B.removeOwn(id) && !B.CATS[id] && B.list().find(e => e.n === "Haustier").c === "other" && !B.limits()[id], "gelöscht: Einträge zählen zu „Sonstiges“");
  // Umbenennen gilt für alle gleichen Namen und beim nächsten Mal
  put([["2026-12-08", 11, "food", "BILLA DANKT 0012"], ["2026-12-09", 12, "food", "BILLA DANKT 4711"]]);
  const old = B.rename("BILLA DANKT 0012", "Billa");
  ok(old.length === 2 && B.list().filter(e => e.n === "Billa").length === 3 && B.nameFor("BILLA DANKT 99") === "Billa" && B.nameFor("Spar") === "Spar", "beide umbenannt und für das nächste Einlesen gemerkt");
  B.put(old); ok(B.list().filter(e => e.n === "Billa").length === 1 && B.nameFor("BILLA DANKT 99") === "BILLA DANKT 99", "Umbenennen zurückgenommen");
  // Absetzbar: bleibt am Eintrag, wird gefunden und steht in der Excel-Datei
  const e = B.list().find(x => x.n === "Zalando"); B.update(e.id, { x: 1 });
  ok(B.find("absetzbar 2026").items.length === 1 && /"absetzbar"/.test(B.csv(B.list())) && B.list().find(x => x.id === e.id).x === 1, "„absetzbar“ gemerkt, gefunden und in der Datei");
  // Kaputte Einstellungen richten nichts an
  mem["dtd-budget"] = JSON.stringify({ v: 2, items: [{ id: "b12345", d: "2026-12-01", t: "out", a: 5, c: "uxxxx", n: "x" }], set: { bal: { v: "NaN", at: -1 }, buf: -5 }, own: [{ id: "save", n: "Böse" }, { id: "u12345", n: "<i>Gut</i>" }], names: { a: 1, "billa dankt": "<img>" }, moves: [{ m: "2026-12", from: "food", to: "nix", v: 5 }], fix: [{ id: "f12345", t: "out", a: 5, c: "abo", n: "A", day: 1, every: 1, from: "2026-12", to: "bald" }] });
  ok(B.list()[0].c === "other" && JSON.stringify(B.opt()) === "{}" && B.own().length === 1 && B.own()[0].n === "iGut/i" && B.CATS.save.n === "Sparen & Investieren" && !B.movesOf("food").length && !("to" in B.fixed()[0]), "unbrauchbare Angaben werden verworfen");
}

// ---------- 1d. Rückblick, Geldfluss, Kalender-Datei, Kündigen, Mia im Haushalt, Kacheln ----------
{
  // Montag, 14. Dezember: gebucht sind November und Dezember, Miete und Gehalt als Fixkosten
  const { D, mem, at } = site(["budget.js", "budget-icons.js", "budget-look.js", "budget-fix.js", "kuendigen.js", "mia-haushalt.js"], { now: "2026-12-14T10:00:00" }), B = D.budget, L = D.budgetLook;
  const put = l => B.addMany(l.map(([d, a, c, n, x = {}]) => ({ d, t: "out", a, c, n, ...x })));
  B.addFix({ t: "in", a: 2000, c: "gehalt", n: "Gehalt", day: 1, every: 1, from: "2026-11" }); B.addFix({ t: "out", a: 700, c: "wohnen", n: "Miete", day: 2, every: 1, from: "2026-11" });
  put([["2026-11-05", 50, "food", "Billa"], ["2026-11-10", 30, "food", "Hofer"], ["2026-11-20", 100, "shop", "Zalando"], ["2026-12-03", 60, "food", "Billa"], ["2026-12-05", 30, "out", "Kaffeehaus"], ["2026-12-05", 20, "food", "Billa", { r: 1 }], ["2026-12-10", 90, "shop", "Zalando", { x: 1 }], ["2026-12-12", 100, "save", "Sparplan"]]);
  const r = L.review("m");
  same([r.title, r.running, r.end, r.before, r.out, r.in, r.save, r.fix, r.back, r.tax, r.taxN], ["Dezember 2026", true, "2026-12-14", "im November", 860, 2000, 100, 700, 0, 90, 1], "Rückblick Dezember: Ausgaben, Einnahmen, Gespartes und Fixkosten getrennt, Absetzbares gezählt");
  ok(r.was.out === 780 && r.was.in === 2000, `verglichen wird mit November bis zum 14. (${r.was && r.was.out})`);
  same(r.cats.map(c => [c.id, c.v, c.was]), [["wohnen", 700, 700], ["shop", 90, 0], ["food", 40, 80], ["out", 30, 0]], "Kategorien der Größe nach, Erstattung abgezogen");
  same(r.shops.map(g => [g.name, g.v, g.n]), [["Zalando", 90, 1], ["Billa", 40, 1], ["Kaffeehaus", 30, 1]], "Geschäfte ohne Fixkosten, die Erstattung zählt nicht als Einkauf");
  same([r.days, r.quiet, plain(r.streak), plain(r.top)], [14, 11, { n: 4, from: "2026-12-06", to: "2026-12-09" }, { d: "2026-12-10", v: 90 }], "14 Tage, 11 ohne eigene Ausgaben, längste Serie 6. bis 9. Dezember");
  const v = L.review("m", -1);
  ok(!v.running && v.out === 880 && v.was === null && v.title === "November 2026", "November: ganzer Monat; ohne Vergleich, weil das Buch erst da beginnt");
  same([L.span("w"), L.span("w", -1), L.span("q", -1), L.span("m", -10), L.span("y", -1)].map(s => [s.from, s.to]), [["2026-12-14", "2026-12-20"], ["2026-12-07", "2026-12-13"], ["2026-07-01", "2026-09-30"], ["2026-02-01", "2026-02-28"], ["2025-01-01", "2025-12-31"]], "Zeiträume: Woche ab Montag, Quartal, Monat, Jahr");
  same(plain(L.periods("m")).map(x => [x.l, x.v]), [["Nov", 880], ["Dez", 860]], "Säulen beginnen mit dem ersten geführten Monat");
  // Geldfluss: links und rechts gleich viel
  const M = L.money(r), sum = l => l.reduce((a, x) => a + x.v, 0);
  ok(sum(M.left) === 2000 && sum(M.right) === 2000 && M.right.at(-1).n === "Noch da" && M.right.at(-1).v === 1040, `Geldfluss geht auf, 1.040 € sind noch da (${JSON.stringify(M.right.at(-1))})`);
  const S = L.money({ cats: [{ id: "food", n: "Essen", v: 600 }, { id: "out", n: "Auswärts", v: -20 }], in: 500, out: 580, save: 0, inc: { gehalt: 500 }, running: false });
  same(plain(S.left).map(x => [x.n, x.v]), [["Gehalt & Lohn", 500], ["Geld zurück", 20], ["Vom Ersparten", 80]], "mehr ausgegeben als eingenommen: der Rest kommt vom Ersparten");
  ok(sum(S.left) === sum(S.right), "auch dann sind beide Seiten gleich groß");
  // Am 31. März zählt der ganze Februar als „bis zum gleichen Tag“
  put([["2027-02-28", 25, "food", "Spar"]]); at("2027-03-31T10:00:00"); ok(L.review("m").was.cats.food === 25, "31. März gegen Februar: bis zum 28.");
  at("2026-12-14T10:00:00");

  // Kalender-Datei: Tag davor erinnern, kurze Monate, Kündigung, Sonderzeichen
  const F = (n, day, next, x = {}) => ({ id: `f${n.length}`, t: "out", a: 780, c: "wohnen", n, day, every: 1, next, ...x }), ics = D.budgetFix.ics([F("Miete; Haus, 1", 1, "2027-01-01"), F("Letzter", 31, "2026-12-31"), F("Dreißigster", 30, "2026-12-30"), F("Bald aus", 9, "2027-01-09", { to: "2027-02-09" })]);
  ok(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n") && ics.endsWith("END:VCALENDAR\r\n") && (ics.match(/BEGIN:VEVENT/g) || []).length === 4 && !/[^\r]\n/.test(ics), "Kalender-Datei: Aufbau und Zeilenenden");
  ok(ics.includes("SUMMARY:Miete\\; Haus\\, 1 −780\\,00 €") && ics.includes("DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101"), "Kalender-Datei: Sonderzeichen geschützt, Ende am Folgetag");
  ok(ics.includes("BYMONTHDAY=1\r\n") && ics.includes("BYMONTHDAY=-1\r\n") && ics.includes("BYMONTHDAY=28,29,30;BYSETPOS=-1\r\n") && ics.includes("BYMONTHDAY=9;UNTIL=20270208"), "Kalender-Datei: Monatsende und Vertragsende");
  same(["Gehalt", "Pension PVA", "Lohn November", "Muster GmbH", ""].map(n => D.budgetFix.till({ n })), ["bis zum Gehalt", "bis zur Pension", "bis zum Lohn", "bis zum nächsten Geldeingang", "bis zum Gehalt"], "der nächste Geldeingang heißt, wie er ist");

  // Kündigen: Anbieter erkennen, ohne auf ähnliche Namen hereinzufallen
  const K = D.kuendigen;
  for (const [n, want] of [["Netflix International B.V.", "Netflix"], ["A1 Telekom Austria", "A1"], ["HoT", "HoT"], ["Hotel Sacher", "Hotel Sacher"], ["SPOTIFY P1234", "Spotify"], ["Sky Österreich", "Sky"], ["Skyscanner", "Skyscanner"], ["Max Mustermann", "Max Mustermann"], ["HBO Max", "HBO Max"], ["Drei", "Drei"], ["Dreier Tischlerei", "Dreier Tischlerei"]]) ok(K.find(n).n === want, `Kündigen: „${n}“ → ${K.find(n).n}`);
  same(["Wien Energie", "Gasthaus Post", "Wiener Städtische", "Handy", "Clever fit", "Zeitung"].map(n => K.find(n).k), ["kwh", "", "ins", "tel", "fit", ""], "Kündigen: Art des Vertrags");
  same([["out", "abo", "Netflix"], ["out", "wohnen", "Miete"], ["out", "save", "Sparplan"], ["out", "wohnen", "Kredit Bank"], ["in", "gehalt", "Gehalt"]].map(([t, c, n]) => K.can({ t, c, n })), [true, false, false, false, false], "Miete, Kredit und Sparplan sind keine Abos");
  ok(K.find("Unbekannt").u === "" && K.find("Unbekannt").how.length === 3 && !K.known("Unbekannt"), "ohne geprüften Weg kein erfundener Link");

  // Mia versteht die Fragen
  const low = t => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss"), P = (t, day = "2026-12-14") => { const x = D.miaHaushalt.parse(t, low(t), day); return x ? [x.a, ...("q" in x ? [x.q] : []), ...("kind" in x ? [x.kind, x.k] : []), ...(x.done ? ["done"] : [])] : null; };
  for (const [t, want, day] of [
    ["Was kommt noch bis zum Gehalt?", ["ahead"]], ["Was geht diesen Monat noch ab?", ["ahead"]], ["Reicht mein Geld bis zum Gehalt?", ["ahead"]], ["Wann kommt mein Gehalt?", ["ahead"]], ["Welche Zahlungen kommen noch?", ["ahead"]], ["Wie lange reicht mein Geld?", null], ["Gehalt 2.300 bekommen", null],
    ["Wie kündige ich Netflix?", ["cancel", "Netflix"]], ["Wie kündige ich mein Netflix-Abo?", ["cancel", "Netflix"]], ["Handyvertrag kündigen", ["cancel", "Handyvertrag"]], ["Wie kündige ich mein Zeitungsabo bei der Presse?", ["cancel", "Presse"]], ["Ich will ein Abo loswerden", ["cancel", ""]], ["Ich habe Netflix gekündigt", ["cancel", "Netflix", "done"]],
    ["Wie war mein Monat?", ["review", "m", 0]], ["Wie war mein Monat?", ["review", "m", -1], "2027-01-03"], ["Wie war der letzte Monat?", ["review", "m", -1]], ["Wie war der Oktober?", ["review", "m", -2]], ["Wie war der Dezember?", ["review", "m", -1], "2027-01-20"], ["Rückblick auf das Jahr", ["review", "y", 0]], ["Wie war mein Jahr?", ["review", "y", -1], "2027-01-10"], ["Wie war 2025?", ["review", "y", -1]], ["Quartalsrückblick", ["review", "q", 0]], ["Wie war Apple im Dezember?", null], ["Wie war mein Depot im Dezember?", null],
    ["Monat planen", ["plan"]], ["Hilf mir ein Budget zu erstellen", ["plan"]], ["Was kann ich absetzen?", ["deduct"]], ["Kann ich Verluste absetzen?", null], ["45 Euro bei Billa", null], ["Wann soll ich Apple kaufen?", null]]) same(P(t, day), want, `Mia im Haushalt „${t}“`);

  // Kacheln: jede Fläche entspricht dem Anteil, nichts überlappt, nichts ragt hinaus
  const T = site(["depot-tiles.js"], { now: "2026-12-14T10:00:00", extra: { innerWidth: 390 } }).D.depotTiles, vals = [6, 6, 4, 3, 2, 2, 1], R = T.squarify(vals.map(x => ({ v: x })), 600, 400), hit = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1e-6 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1e-6;
  ok(R.length === 7 && R.every((q, i) => Math.abs(q.w * q.h - vals[i] / 24 * 240000) < 1e-6) && R.every(q => q.x > -1e-6 && q.y > -1e-6 && q.x + q.w < 600 + 1e-6 && q.y + q.h < 400 + 1e-6) && !R.some((a, i) => R.some((b, k) => k > i && hit(a, b))), "Kacheln: Fläche gleich Anteil, ohne Überlappung");
  ok(R.every(q => Math.max(q.w / q.h, q.h / q.w) < 4) && !T.squarify([], 600, 400).length && !T.squarify([{ v: 1 }], 0, 0).length, "Kacheln: keine schmalen Streifen, leer bleibt leer");

  // Alle Limits auf einmal, 0 nimmt eines weg und mit ihm die Umschichtung
  B.setLimits({ food: 300, out: 100, shop: 80 }); ok(B.move("food", "shop", 10), "umgeschichtet"); B.setLimits({ food: 0, out: 120, shop: 80 });
  ok(JSON.stringify(plain(B.limits())) === JSON.stringify({ out: 120, shop: 80 }) && !B.movesOf("shop").length, `Limits in einem Schritt (${JSON.stringify(B.limits())})`);
  // Umbenennen in Ketten; Sammelnamen lassen sich nicht umbenennen
  put([["2026-12-11", 9, "out", "SUMUP *CAFE X 01"]]); B.rename("SUMUP *CAFE X 01", "Cafe X"); B.rename("Cafe X", "Stammcafé");
  ok(B.nameFor("SUMUP *CAFE X 02") === "Stammcafé" && B.generic("Lebensmittel & Drogerie") && !B.generic("Billa") && !B.rename("Lebensmittel & Drogerie", "Essen").length, `zweimal umbenannt gilt beim nächsten Einlesen der letzte Name (${B.nameFor("SUMUP *CAFE X 02")})`);
  ok(JSON.parse(mem["dtd-budget"]).v === 2, "Format der Daten unverändert");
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

// ---------- 2b. Mitteilungen anderer Apps ----------
// Banken veröffentlichen ihre Texte nicht: alle Beispiele sind erfunden, in vielen Schreibweisen
{
  const fxRate = { USD: 1.07, CHF: .94 };
  const { D, mem, at } = site(["budget.js", "trimport.js", "budget-import.js", "mitteilungen.js"], { now: "2026-12-29T18:00:00", dtd: { pfRateOn: c => fxRate[c] || null }, extra: { $: () => null, openDrawer() {}, closeDrawer() {}, navigator: {} } });
  const N = D.notices, I = D.budgetImport, B = D.budget, one = s => N.read({ d: "2026-12-28", hm: "14:23", parts: s.split(/\s*[;|]\s*/) });
  const short = x => (x.skip ? `– ${x.skip}` : x.order ? `Order ${x.order.side} ${x.order.q} ${x.order.name} ${x.order.p} ${x.order.cur}` : `${x.t} ${x.a} ${x.cur} ${I.merchant(x.who, "") || x.who || "?"} ${B.catOf(x.who, x.t) || B.catOf(x.rest, x.t, true) || "?"}`);
  for (const [text, want] of [
    // Karte
    ["George; Kartenzahlung; 23,40 € bei BILLA DANKT 1234 WIEN", "out 23.4 EUR Billa food"],
    ["Kartenzahlung; Sie haben EUR 12,90 bei HOFER bezahlt. Verfügbar: EUR 1.234,56", "out 12.9 EUR Hofer food"],
    ["ELBA; Umsatz auf Ihrem Konto: -61,20 EUR, OMV TANKSTELLE GRAZ. Kontostand: 512,33 EUR", "out 61.2 EUR OMV Tankstelle mobil"],
    ["N26; Du hast 9,99 € bei Spotify ausgegeben 🎵", "out 9.99 EUR Spotify abo"],
    ["Revolut; Amazon; Du hast 34,99 € bei Amazon bezahlt. Dein Guthaben: 201,10 €", "out 34.99 EUR Amazon shop"],
    ["Revolut; 🛒 Paid €12.40 at Lidl; Spending today: €20.10", "out 12.4 EUR Lidl food"],
    ["Trade Republic; Kartenzahlung; Du hast 7,80 € bei McDonald's bezahlt. 0,08 € Saveback gesammelt", "out 7.8 EUR McDonald's out"],
    ["Klarna; Deine Zahlung von 49,90 € an H&M war erfolgreich", "out 49.9 EUR H&M shop"],
    ["Neue Kartenzahlung; Betrag: 54,10 EUR; Händler: MEDIA MARKT WIEN; Datum: 28.12.2026", "out 54.1 EUR Media Markt shop"],
    ["Ihre Karte wurde mit 23,40 EUR belastet (BILLA DANKT 1234).", "out 23.4 EUR Billa food"],
    ["SPAR DANKT 4711 € 18,90", "out 18.9 EUR Spar food"],
    ["Apple Pay; Uber Eats; 21,30 €", "out 21.3 EUR Uber Eats out"],
    ["Payment to Uber; €14.20", "out 14.2 EUR Uber mobil"],
    ["Paid €1,249.00 at IKEA", "out 1249 EUR Ikea shop"],
    ["LIBRO; 7,99", "out 7.99 EUR Libro shop"],
    ["Kartenzahlung; 45,00 CHF (47,90 €) bei SBB", "out 47.9 EUR SBB mobil"],
    ["Tesco; £4.50", "out 4.5 GBP Tesco food"],
    ["Du hast 7,80 € bezahlt und 0,08 € Cashback erhalten; Bäckerei Beispiel", "out 7.8 EUR Bäckerei Beispiel food"],
    // Geld kommt
    ["Geldeingang; Beispiel GmbH hat Ihnen 2.400,00 € überwiesen", "in 2400 EUR Beispiel ?"],
    ["Paul sent you €20.00", "in 20 EUR Paul ?"],
    ["Überweisung von Paul Beispiel: 50,00 €", "in 50 EUR Paul Beispiel ?"],
    ["Gehaltseingang; 2.300,00 EUR wurden Ihrem Konto gutgeschrieben", "in 2300 EUR Gehalt gehalt"],
    ["Amazon hat Ihnen 30,00 € zurückerstattet", "in 30 EUR Amazon sonst"],
    // Geld geht
    ["Überweisung gesendet; Du hast 25,00 € an Paul Beispiel überwiesen", "out 25 EUR Paul Beispiel ?"],
    ["Lastschrift; Wien Energie GmbH hat 89,00 € abgebucht", "out 89 EUR Wien Energie wohnen"],
    ["PayPal; Sie haben 29,99 € an Zalando gezahlt. Der Betrag wird von Ihrem Bankkonto abgebucht.", "out 29.99 EUR Zalando shop"],
    // keine Zahlung
    ["Kartenzahlung abgelehnt; 23,40 € bei BILLA. Zu wenig Guthaben.", "– fail"],
    ["Ihre TAN lautet 123456 für EUR 120,00 an Zalando", "– ask"],
    ["Bitte bestätigen Sie die Zahlung von 49,90 € an H&M in der App", "– ask"],
    ["Paul Beispiel bittet dich um 12,00 €", "– ask"],
    ["Ihr Kontostand beträgt 1.234,56 €", "– balance"],
    ["Netflix: 13,99 € werden am 02.01.2027 abgebucht", "– later"],
    ["Ihre Rechnung über 49,90 € ist da", "– later"],
    ["NVIDIA ist um 5 % auf 162,30 € gestiegen", "– quote"],
    ["Nur heute: 20 € Rabatt bei Zalando", "– ad"],
    ["Neue Nachricht von Ihrem Berater", "– none"],
    // Orders
    ["Trade Republic; Order ausgeführt; Du hast 2 Aktien von NVIDIA zu 142,30 € gekauft", "Order buy 2 NVIDIA 142.3 EUR"],
    ["Trade Republic; Deine Order wurde ausgeführt: 2 Apple zu 212,30 € gekauft", "Order buy 2 Apple 212.3 EUR"],
    ["Sparplan ausgeführt; 0,5 Stück iShares Core MSCI World für 50,00 €", "Order buy 0.5 iShares Core MSCI World 100 EUR"],
    ["Verkauf ausgeführt: 10 Stück Porr AG zu 27,45 EUR", "Order sell 10 Porr AG 27.45 EUR"],
    ["Deine Limit-Order für Rheinmetall wurde ausgeführt", "– order"],
  ]) same(short(one(text)), want, `Mitteilung „${text}“`);
  // ganze Dateien: Datum in vielen Schreibweisen, Umbrüche, Bildschirmfoto, doppelt Gemeldetes
  const pays = t => N.digest(t).pays.map(x => `${x.d} ${x.hm || "--:--"} ${x.t} ${x.a} ${x.who}`);
  same(pays("29.12.2026, 14:23; Kartenzahlung; Du hast 23,40 € bei Billa bezahlt\n29.12.2026 um 14:23; BILLA; 23,40 €\n27. Dez. 2026 um 18:00; Geldeingang; Paul Beispiel hat Ihnen 50,00 € überwiesen\n27.12.26, 18:01; Ihr Kontostand beträgt 1.234,56 €"),
    ["2026-12-29 14:23 out 23.4 Billa", "2026-12-27 18:00 in 50 Paul Beispiel"], "Datei: Bank und Wallet melden dieselbe Zahlung nur einmal");
  same(pays("Dec 28, 2026 at 2:23\u202fPM; Card payment; €12.40 at Lidl\n12/28/2026, 9:05 AM; Payment; €5.00 to Uber\n2026-12-28T09:05:11+01:00; Kartenzahlung; 9,99 € bei Spotify"), ["2026-12-28 14:23 out 12.4 Lidl", "2026-12-28 09:05 out 5 Uber", "2026-12-28 09:05 out 9.99 Spotify"], "Datei: englische Daten und ISO");
  same(pays("29.12.2026, 14:23\nKartenzahlung\nDu hast 23,40 € bei Billa bezahlt\nVerfügbar: 1.200,00 €\n29.12.2026, 15:10\nKartenzahlung\n12,90 € bei HOFER"), ["2026-12-29 14:23 out 23.4 Billa", "2026-12-29 15:10 out 12.9 HOFER"], "Datei: Umbruch in der Mitteilung");
  same(pays("Kartenzahlung\n14:23\nDu hast 23,40 € bei Billa\nbezahlt. Verfügbar: 1.200,00 €\nGeldeingang\nGestern, 09:12\nPaul Beispiel hat Ihnen 50,00 € überwiesen"), ["2026-12-29 14:23 out 23.4 Billa", "2026-12-28 09:12 in 50 Paul Beispiel"], "Bildschirmfoto: Uhrzeit neben der Überschrift");
  same(pays("BILLA 23,40 €\nHOFER 12,90 €"), ["2026-12-29 --:-- out 23.4 BILLA", "2026-12-29 --:-- out 12.9 HOFER"], "Text: je Zeile eine Zahlung");
  same(pays("29.12.2026, 08:01; Trafik Huber; 3,20 €\n29.12.2026, 08:01; Trafik Huber; 3,20 €\n29.12.2026, 17:40; Trafik Huber; 3,20 €").length, 2, "Doppelt gesammelt zählt einmal, der zweite Besuch extra");
  same(N.digest("30.12.2026, 08:00; Kartenzahlung; 5,00 € bei Billa").left[0].skip, "future", "Datum in der Zukunft bleibt draußen");
  ok(N.looksLike("29.12.2026, 14:23; Kartenzahlung; 23,40 € bei Billa") && !N.looksLike("Buchungsdatum;Partnername;Betrag;Währung\n12.12.2026;BILLA DANKT 0001234;-45,00;EUR") && !N.looksLike('27.12.2026;"Bezahlung Karte 26.12. 18:22 K002 SPAR DANKT 4711";27.12.2026;-18,90;EUR;27.12.2026 04:11:22:333'), "Mitteilungen und Kontoauszug werden unterschieden");
  // Abgleich mit dem Haushaltsbuch
  const file = "26.12.2026, 10:00; Kartenzahlung; 23,40 € bei Billa\n26.12.2026, 12:00; Kartenzahlung; 40,00 $ bei Steam\n26.12.2026, 13:00; Umbuchung; 200,00 € auf Ihr Sparkonto\n26.12.2026, 14:00; Kartenzahlung; 3,00 $ bei Kiosk";
  const r = plain(I.notes(file));
  same(r.list.map(e => [e.n, e.a, e.c, e.own, e.was || ""]), [["Billa", 23.4, "food", false, ""], ["Steam", 37.38, "fun", false, "40,00 USD"], ["Umbuchung", 200, "save", true, ""], ["Kiosk", 2.8, null, false, "3,00 USD"]].map(x => { const e = r.list.find(y => y.n === x[0]); return [x[0], x[1], e && x[2] === null ? e.c : x[2], x[3], x[4]]; }), "Mitteilungen → Buchungen, Dollar zum Kurs umgerechnet");
  ok(r.list.every(e => N.isMark(e.h)) && N.isFx(r.list[1].h) && !N.isFx(r.list[0].h), "Prüfwerte: umgerechnete Zahlungen sind erkennbar");
  same(B.addMany(r.list.filter(e => !e.own).map(e => ({ t: e.t, a: e.a, d: e.d, c: e.c || "other", n: e.n, h: e.h }))), 3, "drei Buchungen übernommen");
  N.remember(r.list.map(e => e.h));
  const again = plain(I.notes(`${file}\n27.12.2026, 09:00; Kartenzahlung; 4,10 € bei Trafik Beispiel`));
  same([again.list.map(e => e.a), again.skip.known], [[4.1], 4], "dieselbe Datei noch einmal: nur Neues, auch die abgewählte Umbuchung nicht wieder");
  ok(N.daysSince() === 0, "zuletzt eingelesen: heute");
  // der Kontoauszug danach: dieselben Zahlungen, später gebucht und mit dem Kurs der Bank
  const csv = (rows, head = "Buchungsdatum;Partnername;Betrag;Währung") => plain(I.entries(I.read([head, ...rows].join("\n"))));
  at("2027-01-04T10:00:00");
  same(csv(["28.12.2026;BILLA DANKT 0001234;-23,40;EUR", "30.12.2026;STEAM GAMES;-37,90;EUR", "28.12.2026;HOFER DANKT 0567;-41,10;EUR", "04.01.2027;BILLA DANKT 0001234;-23,40;EUR"]).list.map(e => [e.n, e.a]), [["Hofer", 41.1], ["Billa", 23.4]], "Kontoauszug nach den Mitteilungen: keine Buchung doppelt, spätere mit gleichem Betrag bleibt");
  // umgekehrt: erst der Kontoauszug oder von Hand, dann die Mitteilung
  B.addMany([{ t: "out", a: 12.9, d: "2026-12-30", c: "food", n: "Hofer", h: "abc123def" }]); B.add({ t: "out", a: 8.5, d: "2026-12-30", c: "out", n: "Mittagessen" });
  same(plain(I.notes("28.12.2026, 10:00; Kartenzahlung; 12,90 € bei HOFER\n30.12.2026, 12:10; Kartenzahlung; 8,50 € bei Gasthaus Beispiel\n30.12.2026, 12:40; Kartenzahlung; 8,50 € bei Gasthaus Beispiel")).list.map(e => [e.d, e.a]), [["2026-12-30", 8.5]], "Mitteilung zu schon Gebuchtem zählt nicht, jeder Eintrag deckt nur eine");
  // eine Mitteilung in der Eingabezeile
  same(plain(I.single("Kartenzahlung: 23,40 € bei Billa. Verfügbar: 1.204,55 €") || []).map(e => [e.t, e.a, e.c, e.n, e.sure]), [["out", 23.4, "food", "Billa", true]], "Eingabezeile: der Kontostand zählt nicht als Ausgabe");
  ok(I.single("45 Billa") === null && I.single("Miete 750 jeden Monat am 1.") === null && I.single("gestern 60 Euro getankt und 12 Kaffee") === null, "Eingabezeile: eigene Sätze liest weiter das Haushaltsbuch");
  ok(!/Billa|Beispiel|23/.test(mem["dtd-notice"]), "gemerkt werden nur Prüfwerte, kein Text und kein Betrag");
  // Stichwörter: ganze Wörter statt Wortteile
  for (const [t, want] of [["Überweisung über 40 Euro", null], ["Uber", "mobil"], ["Buchung 123", null], ["Kaffee bei Hofer", "food"], ["Einkauf bei Ikea", "shop"], ["ÖBB Ticket", "mobil"]]) same(B.catOf(t), want, `Kategorie „${t}“`);
}

// ---------- 2c. Trade Republic: nur diese Mitteilungen, ohne Nachfrage, ab dem Starttag ----------
// Der genaue Wortlaut ist nicht veröffentlicht; belegt ist nur ein Text der Form „36,99 € ausgegeben“. Alles hier ist erfunden.
{
  const win = { title: "", html: "" }, said = [], els = {};
  const { D, mem, at } = site(["budget.js", "trimport.js", "budget-import.js", "mitteilungen.js", "budget-auto.js"], { now: "2026-12-30T18:00:00", dtd: { pfRateOn: c => ({ USD: 1.07 })[c] || null, matchStocks: () => [], matchRank: () => 9 },
    extra: { $: id => els[id] || null, openDrawer(t, h) { win.title = t; win.html = h; }, closeDrawer() { win.title = ""; win.html = ""; }, toast: (t, s) => said.push(`${t}: ${s}`), navigator: {}, document: { addEventListener(k, f) { (els[`on${k}`] = els[`on${k}`] || []).push(f); }, getElementById: () => null, hidden: false } } });
  const N = D.notices, I = D.budgetImport, B = D.budget, A = D.budgetAuto, T = "28.12.2026, 14:32; ", APP = "trade republic";
  const read = s => { const r = N.digest(T + s, APP); return [...r.pays.map(x => `${x.t === "in" ? "+" : "−"}${x.a} ${x.who || "?"}${x.vague ? " unsicher" : ""}`), ...r.orders.map(o => `${o.order.side} ${o.order.q} ${o.order.name} ${o.order.p}`), ...r.left.map(x => x.skip)].join(" | "); };
  for (const [s, want] of [
    // Kartenzahlungen: Das Geschäft steht im Titel oder im Text
    ["Billa; 36,99 € ausgegeben", "−36.99 Billa"], ["Billa; Ausgegeben: 36,99 €", "−36.99 Billa"], ["Billa; −36,99 €", "−36.99 Billa"], ["Billa; 36,99 €", "−36.99 Billa"], ["Trade Republic; Du hast 36,99 € bei Billa ausgegeben", "−36.99 Billa"],
    ["Trade Republic; Billa; 36,99 € ausgegeben", "−36.99 Billa"], ["Billa; Spent €36.99", "−36.99 Billa"], ["PayPal; 12,00 € ausgegeben", "−12 PayPal"], ["Netflix; 13,99 € ausgegeben", "−13.99 Netflix"], ["Restaurant Goldener Hirsch Graz; 48,00 $ (44,12 €)", "−44.12 Restaurant Goldener Hirsch Graz"],
    ["McDonald's; 7,80 € ausgegeben. 0,08 € Saveback investiert", "−7.8 McDonald's"], ["McDonald's; 7,80 € ausgegeben; 0,20 € Round up investiert", "−7.8 McDonald's"], ["Bankomat; 100,00 € abgehoben", "−100 Bankomat"],
    // Geld zurück, Zinsen, Dividende, Überweisungen
    ["Zalando; Rückerstattung 30,00 €", "+30 Zalando"], ["Zalando; 30,00 € zurückerhalten", "+30 Zalando"], ["Zahlung storniert; 20,00 € von Billa wurden gutgeschrieben", "+20 Billa"], ["Zinsen; Du hast im Dezember 12,34 € verdient", "+12.34 Zinsen"],
    ["Dividende; Du hast 3,20 € für 10 Aktien von Porr erhalten", "+3.2 Porr"], ["Geld erhalten; Max Muster hat dir 20,00 € geschickt", "+20 Max Muster"], ["Geld gesendet; Du hast Max Muster 20,00 € geschickt", "−20 Max Muster"], ["Überweisung; Beispiel GmbH: 2.300,00 € erhalten", "+2300 Beispiel GmbH"],
    // Sparpläne und Orders
    ["Sparplan ausgeführt; Dein Sparplan über 50,00 € in iShares Core MSCI World wurde ausgeführt", "−50 Sparplan iShares Core MSCI World"], ["Round up; 3,10 € wurden investiert", "−3.1 Round up"], ["Saveback; Dein Saveback von 4,20 € wurde investiert", "bonus"],
    ["Order ausgeführt; Kauf 2 Stück Apple zu 212,30 €", "buy 2 Apple 212.3"], ["Order erstellt; Kauf 2 Stück Apple zu 212,30 €", "later"], ["Deine Order wird ausgeführt; Kauf 2 Stück Apple zu 212,30 €", "later"], ["Sparplan nicht ausgeführt; Zu wenig Guthaben für 50,00 €", "fail"],
    // keine Zahlung
    ["Apple; Apple ist heute um 3 % auf 212,30 € gestiegen", "quote"], ["Netflix; Netflix ist heute um 3 % auf 612,30 $ gefallen", "quote"], ["Trade Republic; Dein Kartenlimit wurde auf 500,00 € geändert", "info"], ["Trade Republic; Verdiene 2 % Zinsen auf bis zu 50.000 €", "ad"],
    ["Zahlung bestätigen; 45,00 € bei Zara", "ask"], ["Kartenzahlung abgelehnt; 45,00 € bei Zara", "fail"], ["Trade Republic; Lade Freunde ein und erhalte 25 €", "−25 Lade Freunde ein und erhalte unsicher"],
  ]) same(read(s).replace(/^(\w+)$/, k => (k === "gift" ? "bonus" : k)), want, `Trade Republic „${s}“`);
  ok(Object.keys(N.WHY).includes("info") && N.WHY.info && N.WHY.early && N.WHY.empty, "jeder Grund hat einen Text");
  // nur Dateien, die nach Trade Republic heißen
  same(["TradeRepublic.txt", "Trade Republic.txt", "trade_republic 2.txt", "RojkoMoney.txt", "umsaetze.csv", "Mein TradeRepublic.txt"].map(A.mine), [true, true, true, false, false, false], "nur die Datei TradeRepublic.txt wird ohne Nachfrage eingetragen");
  // Kurzbefehl mit Symbol: Schlüssel und Text aus der Adresse, einfach oder doppelt codiert; alles andere ist keine solche Adresse
  const K = "abcdefghijkmnpqrstuv", say = "30.12.2026, 08:12; Bäckerei & Co; 4,80 € ausgegeben, 3 % Rabatt", adr = h => { const x = A.fromAddress(h); return x && [x.key, x.text, x.long]; };
  same([adr(`#einlesen=${K};${encodeURIComponent(say)}`), adr(`#einlesen=${K};${encodeURIComponent(encodeURIComponent(say))}`), adr(`#einlesen=${K}%3B${encodeURIComponent(say)}`), adr(`#einlesen=${K};${say}`)], [[K, say, false], [K, say, false], [K, say, false], [K, say, false]], "Adresse des Kurzbefehls: Schlüssel und Text");
  same([adr(`#einlesen=${K};`), adr(`#einlesen=;${say}`), adr("#budget"), adr(""), adr("#depot=tr,eur,SAP.DE:3:180")], [[K, "", false], ["", say, false], null, null, null], "leer, ohne Schlüssel oder eine andere Adresse");
  same(adr(`#einlesen=${K};${"x".repeat(70000)}`)[2], true, "sehr lange Adresse wird erkannt");
  // Bezahltes mit Billa vor dem Start, danach Kategorie bekannt und unbekannt, Erstattung, Sparplan, leerer Text, Umbuchung, Order, Werbung
  const old = "28.12.2026, 08:12; Billa; 23,40 € ausgegeben", neu = ["02.01.2027, 08:12; Billa; 23,40 € ausgegeben", "02.01.2027, 19:12; Zum Goldenen Beispiel; 31,00 € ausgegeben", "03.01.2027, 10:00; Zalando; Rückerstattung 15,00 €", "04.01.2027, 09:00; Sparplan ausgeführt; Dein Sparplan über 100,00 € in Welt ETF wurde ausgeführt",
    "04.01.2027, 10:00; Einzahlung; 500,00 € sind auf deinem Konto eingegangen", "04.01.2027, 11:00; Order ausgeführt; Kauf 3 Stück Siemens Energy zu 121,50 €", "04.01.2027, 12:00; Trade Republic; Deine neue Karte kostet einmalig 5 €", "05.01.2027, 07:00;"].join("\n");
  ok(A.start() === "2027-01-01" && !A.live() && !A.due() && A.state() === "" && /Einrichten/.test(A.line()), "vor dem Einrichten: Start am 1. Jänner 2027 vorgeschlagen, nichts läuft");
  await A.take(old);
  ok(!B.list().length && /Das Einlesen klappt/.test(win.html) && /1 Zahlung<\/b>|1 Zahlung erkannt/.test(win.html) && /1\. Jänner/.test(win.html), "vor dem 1. Jänner: erkannt, aber nichts eingetragen");
  ok(N.info().auto.on && N.info().auto.from === "2027-01-01" && A.state() === "startet am 1. Jänner" && !A.live(), "der Test hat eingerichtet, gestartet wird am 1. Jänner");
  at("2027-01-05T18:00:00");
  ok(A.live() && A.due() && A.state() === "vor 6 Tagen eingelesen" && /data-ba="file">Einlesen/.test(A.line()), `ab dem Starttag: ein Knopf „Einlesen“ (${A.state()})`);
  await A.take(`${old}\n${neu}`);
  const items = () => plain(B.list()).map(e => [e.d.slice(5), e.t, e.a, e.c, e.n, e.r || 0, e.q || 0]).sort();
  same(items(), [["01-02", "out", 23.4, "food", "Billa", 0, 0], ["01-02", "out", 31, "other", "Zum Goldenen Beispiel", 0, 1], ["01-03", "out", 15, "shop", "Zalando", 1, 0], ["01-04", "out", 100, "save", "Sparplan Welt ETF", 0, 0]], "ohne Nachfrage eingetragen: Einkauf, Lokal ohne Kategorie, Erstattung, Sparplan; nichts vor dem Start");
  ok(/4 Zahlungen/.test(win.html) && /Wofür war das\?/.test(win.html) && /Nicht sicher eine Zahlung/.test(win.html) && /Für Ihr Depot/.test(win.html) && /Kauf: 3 Stück Siemens Energy/.test(win.html) && /1 Mitteilung kam<\/b>|1 Mitteilung kam ohne Text an/.test(win.html), "Fenster danach: Summe, offene Kategorie, Unsicheres, Order nur zum Prüfen, Hinweis auf leere Texte");
  ok(/zwischen eigenen Konten|eigenes Konto|eigene/i.test(win.html) && !/<script/i.test(win.html), "die Einzahlung vom eigenen Konto steht unter „Ausgelassen“");
  ok(!/Billa|Zalando|Beispiel|23[.,]4|Siemens/.test(mem["dtd-notice"]), "gemerkt werden nur Prüfwerte, kein Text und kein Betrag");
  ok(A.state() === "heute eingelesen, 4 Zahlungen" && !A.due(), `Stand: ${A.state()}`);
  // dieselbe Datei noch einmal: nichts Doppeltes; wächst sie, kommt nur das Neue
  said.length = 0; const n1 = B.list().length; await A.take(`${old}\n${neu}\n05.01.2027, 17:00; Hofer; 12,00 € ausgegeben`);
  ok(B.list().length === n1 + 1 && B.list().some(e => e.n === "Hofer" && e.a === 12), "gewachsene Datei: nur die neue Zahlung kommt dazu");
  I.undo(); ok(B.list().length === n1 && !B.list().some(e => e.n === "Hofer"), "Rückgängig nimmt nur den letzten Lauf zurück");
  await A.take(`${old}\n${neu}\n05.01.2027, 17:00; Hofer; 12,00 € ausgegeben`); ok(B.list().length === n1 + 1, "nach dem Rückgängig lässt sie sich wieder eintragen");
  // Einstellungen überleben, die Prüfwerte auch
  const a0 = plain(N.info().auto); N.remember(["mtabcabcabcabc"]); N.forget(["mtabcabcabcabc"]); ok(N.info().auto.on === a0.on && N.info().auto.from === a0.from, "Einstellungen bleiben beim Merken und Vergessen erhalten");
  // Fixkosten mit neuem Preis: die Zahlung ersetzt den Eintrag, ein Hinweis erscheint, Rückgängig stellt den alten Preis her
  B.addFix({ t: "out", a: 12.99, c: "abo", n: "Netflix", day: 4, every: 1, from: "2027-01" }); const nf = () => B.list().filter(e => e.n === "Netflix").map(e => e.a), n2 = B.list().length;
  await A.take("05.01.2027, 06:00; Netflix; 15,99 € ausgegeben");
  same([nf(), B.fixed().find(f => f.n === "Netflix").a, B.list().length - n2, /kostet jetzt 15,99.€ statt 12,99.€/.test(win.html)], [[15.99], 15.99, 0, true], "Netflix teurer: ein Eintrag mit dem neuen Preis, Fixkosten angepasst");
  I.undo(); same([nf(), B.fixed().find(f => f.n === "Netflix").a], [[12.99], 12.99], "Rückgängig: alter Preis");
  // „zählt nicht mit“ gilt beim nächsten Mal
  B.setCat(B.list().filter(e => e.n === "Zum Goldenen Beispiel").map(e => e.id), "-"); const n3 = B.list().length;
  await A.take("05.01.2027, 20:00; Zum Goldenen Beispiel; 18,00 € ausgegeben"); ok(B.list().length === n3 && /Nichts Neues/.test(said[said.length - 1]), "einmal „zählt nicht mit“ gewählt: bleibt beim nächsten Mal draußen, ohne neue Nachfrage");
  // ein ungültiges Startdatum oder eine kaputte Einstellung ändert nichts
  N.setAuto({ from: "quatsch" }); ok(/^\d{4}-\d\d-\d\d$/.test(A.start()), "kaputtes Startdatum wird nicht übernommen");
}

// ---------- 2d. Transaktionsexport von Trade Republic: Branchencode, Sparplan, Bonus, Wertpapiere ----------
// Spalten nach öffentlich beschriebenem Aufbau (23 Spalten, englische Namen); Reihenfolge und Werte erfunden
{
  const { D } = site(["budget.js", "trimport.js", "budget-import.js", "mitteilungen.js"], { now: "2027-01-31T10:00:00", dtd: { pfRateOn: () => null }, extra: { $: () => null, openDrawer() {}, closeDrawer() {}, navigator: {} } }), B = D.budget, I = D.budgetImport;
  const H = "datetime,date,account_type,category,type,asset_class,name,symbol,shares,price,amount,fee,tax,currency,original_amount,original_currency,fx_rate,description,transaction_id,counterparty_name,counterparty_iban,payment_reference,mcc_code".split(",");
  const line = o => H.map(k => `"${o[k] === undefined ? "" : o[k]}"`).join(","), at = d => ({ datetime: `2027-01-${d}T10:00:00Z`, date: `2027-01-${d}`, account_type: "DEFAULT", currency: "EUR" });
  const L = [{ ...at("04"), category: "CASH", type: "CARD_TRANSACTION", amount: "-31.00", description: "Zum Goldenen Beispiel", counterparty_name: "Zum Goldenen Beispiel", mcc_code: "5812" }, { ...at("05"), category: "CASH", type: "CARD_TRANSACTION", amount: "-18.40", counterparty_name: "BILLA DANKT 1234", mcc_code: "5411" },
    { ...at("06"), category: "CASH", type: "CARD_TRANSACTION_REFUND", amount: "15.00", counterparty_name: "Beispiel Mode", mcc_code: "5651" }, { ...at("07"), category: "TRADING", type: "BUY", asset_class: "STOCK", name: "Beispiel AG", symbol: "AT0000652011", shares: "2", price: "30.00", amount: "-60.00", fee: "-1.00" },
    { ...at("08"), category: "TRADING", type: "SAVINGS_PLAN", asset_class: "FUND", name: "Welt ETF", symbol: "IE00B4L5Y983", shares: "0.5", price: "100.00", amount: "-50.00" }, { ...at("09"), category: "CASH", type: "SAVEBACK", amount: "4.20", description: "Saveback" },
    { ...at("10"), category: "CASH", type: "INTEREST_PAYMENT", amount: "3.10", description: "Interest" }, { ...at("11"), category: "CASH", type: "DIVIDEND", asset_class: "STOCK", name: "Beispiel AG", symbol: "AT0000652011", amount: "2.40" }, { ...at("12"), category: "CASH", type: "CUSTOMER_INBOUND", amount: "500.00", description: "Einzahlung" }];
  const run = have => plain(I.entries(I.read([H.map(h => `"${h}"`).join(","), ...L.map(line)].join("\n")), have || B.list())), R = run();
  const put = R.list.filter(e => !e.own).map(e => [e.d.slice(8), e.t, e.a, e.c, e.r || 0]);
  same(put, [["04", "out", 31, "out", 0], ["05", "out", 18.4, "food", 0], ["06", "out", 15, "shop", 1], ["08", "out", 50, "save", 0], ["10", "in", 3.1, "kapital", 0], ["11", "in", 2.4, "kapital", 0]], `Export: Kategorie aus dem Branchencode, Sparplan gespart, Erstattung, Zinsen und Dividende (${JSON.stringify(put)})`);
  ok(R.skip.gift === 1 && R.list.filter(e => e.own).map(e => e.a).sort().join() === "500,60", "Bonus zählt nicht, Aktienkauf und Einzahlung sind Umbuchungen");
  B.addMany([{ t: "out", a: 31, d: "2027-01-04", c: "out", n: "Zum Goldenen Beispiel", h: "mt000000000001" }, { t: "out", a: 18.4, d: "2027-01-04", c: "food", n: "Billa", h: "mt000000000002" }]);
  same([run().skip.known, run().list.filter(e => !e.own).length], [2, 4], "was schon aus Mitteilungen eingetragen ist, kommt durch den Export nicht doppelt");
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
  // echter Lader (data.js) mit nachgebautem Netz; ein Wert ohne Kurs seit Wochen gehört in keine Liste mehr
  const over = { ...items.KO, sym: "WEG", name: "Weg AG", asOf: "2026-10-01" }, fetch = async u => ({ ok: true, json: async () => (/stocks\.json/.test(u) ? { ...stocks, count: 0, items: [...stocks.items, over] } : null) });
  const { D, at } = site(["data.js", "plan.js"], { now: "2026-12-28T10:00:00", dtd: { pfSnapshot: () => snap, pfCurrency: () => "USD", pfRateOn: () => 1.25 }, extra: { fetch } }), P = D.plan, S = D.shared, today = "2026-12-28";
  const loaded = await S.load("stocks"), etfs = stocks.items.filter(x => x.type === "ETF");
  ok(S.gone("WEG") && S.gone("WEG").last === over.last && !S.item("WEG") && S.gone("KO") === null && S.item("KO") && loaded.count === loaded.items.length && loaded.gone.length >= 1 && loaded.items.every(x => x.asOf > "2026-10-20"), `Werte ohne neuen Kurs stehen in „gone“ (${loaded.gone.map(x => x.sym).join()})`);
  // Art eines Papiers: bekannte Fonds, unbekannte über den Namen
  for (const [k, l] of Object.entries({ broad: "SPY VOO SXR8.DE IUSQ.DE VGWD.DE EEM VT.US", bond: "AGG BND TIP", cash: "BIL IB01.L", gold: "GLD SLV PPFB.DE", geared: "SOXL SQQQ TQQQ UPRO SSO TMF UVXY", roll: "USO UNG VXX", theme: "CIBR XLE INDA QQQ SMH ARKK IBIT TLT HYG", share: "AAPL KO SAP.DE" }))
    for (const s of l.split(" ")) if (items[s]) ok(S.kind(items[s]) === k, `${s} ist „${k}“ (bekommen: ${S.kind(items[s])})`);
  for (const [name, k] of [["Amundi MSCI World UCITS ETF", "broad"], ["Xtrackers MSCI World Information Technology UCITS ETF", "theme"], ["Vanguard FTSE All-World UCITS ETF", "broad"], ["Invesco MSCI World Equal Weight", "theme"], ["WisdomTree S&P 500 3x Daily Leveraged", "geared"], ["ProShares UltraShort Gold", "geared"], ["Direxion Daily Robotics Bull 2X", "geared"], ["Short VIX Fund", "roll"], ["Global X Robotics", "theme"], ["", "theme"]]) ok(S.kind({ type: "ETF", sym: "NEU", name }) === k, `unbekannter Fonds „${name}“ ist „${k}“ (bekommen: ${S.kind({ type: "ETF", sym: "NEU", name })})`);
  ok(S.twin(items.SPY).sym === "SXR8.DE" && S.twin(items.GLD).sym === "PPFB.DE" && S.twin(items["SXR8.DE"]) === null && S.twin(items.AAPL) === null && S.usFund(items["VT.US"]) && !S.usFund(items["IUSQ.DE"]) && !S.usFund(items.KO), "US-Fonds und ihr Gegenstück in Europa");
  ok(etfs.filter(S.usFund).every(x => { const t = S.twin(x); return !t || (S.kind(t) === S.kind(x) && !S.usFund(t)); }), "jedes Gegenstück ist von derselben Art und kein US-Fonds");
  Object.assign(S, { get: k => (k === "firms" ? firms : null), item: s => items[s] || null, setup: () => null });
  // Aktie für Aktie dieselben Marken wie der Swing-Planer
  let states = {};
  for (const x of stocks.items) {
    const a = plain(P.setupFor(x, P.rules(), today)), b = plain(planner.setupFor(x, today));
    if (a.why === "flat") a.why = undefined;
    for (const k of ["state", "why", "entryType", "entry", "stop", "stopPct", "s50", "s200", "ext", "earnSoon"]) if (JSON.stringify(a[k] ?? null) !== JSON.stringify(b[k] ?? null)) ok(false, `${x.sym}: ${k} im Plan ${a[k]}, im Swing-Planer ${b[k]}`);
    states[a.state] = (states[a.state] || 0) + 1; n++;
  }
  ok(["buy", "wait", "alert", "watch", "avoid"].every(k => states[k] > 0), `alle Zustände kommen in den Testdaten vor (${JSON.stringify(states)})`);
  // Fonds: breit, Anleihen und Geldmarkt jederzeit, gehebelt und Terminkontrakte nie, Themen wie eine Aktie
  for (const x of etfs) {
    const q = P.get(x.sym), k = S.kind(x), [lab, cls] = P.label(q), t = `${x.sym} (${k}): ${q.state}, „${lab}“`;
    if (S.isLong(x)) ok(q.state === "long" && q.kind === k && !q.alarm && !q.size && q.trade && !(q.entry > 0) && P.amount(q) === "" && P.when(q).length > 40 && cls !== "red", t);
    else if (S.noHold(x)) ok(q.state === "avoid" && lab === "Nichts zum Halten" && cls === "red" && !q.alarm && !q.size && !(q.entry > 0) && P.amount(q) === "" && P.howMuch(q) === "", t);
    else ok(q.state === plain(planner.setupFor(x, today)).state && !["Finger weg", "Langfristig jederzeit", "Nichts zum Halten"].includes(lab), t);
  }
  ok(/zwei von drei/.test(P.when(P.get("SPY"))) && /streut selbst/.test(P.howMuch(P.get("SPY"))) && /Parkplatz/.test(P.when(P.get("IB01.L"))) && /ruhige Teil/.test(P.when(P.get("AGG"))) && /einen Tag/.test(P.when(P.get("SOXL"))) && /Terminkontrakte/.test(P.when(P.get("USO"))), "Fonds: jede Art hat ihren eigenen Satz");
  // Betrag: 1 % Risiko, höchstens 10 % je Aktie, spekulative Werte die Hälfte, vorhandene Anteile zählen mit
  const buy = { sym: "KAUF", tv: "NASDAQ:KAUF", name: "Kauf AG", type: "Aktie", last: 100, atr: 2, d20: 1, d50: 1, d200: 12, mom: 20, dHi52: -4, hi52: 104.2 };
  items.KAUF = buy; items.SPEC = { ...buy, sym: "SPEC" }; items.RUHIG = { ...buy, sym: "RUHIG", atr: 0.4 }; items.KNAPP = { ...buy, sym: "KNAPP", d50: 0.2, d200: 0.5 };
  P.setCfg({ capital: 20000, risk: 1, max: 10 });
  let p = P.get("KAUF");
  ok(p.state === "buy" && p.stop === 94 && p.s200 === 89.29 && !("target" in p) && /Verkaufslinie schließt \(heute 89,29\)/.test(P.howMuch(p)) && p.stopPct === -6 && p.size.eur === 2000 && p.size.capped && p.size.loss === 120 && Math.abs(p.size.qty - 2000 / 80) < 1e-9, `Kauf: 10 % von 20.000 €, Stop −6 %, Stück mit Wechselkurs (${JSON.stringify(p.size)})`);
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

// ---------- 6. Rechner ----------
const parseNum = new Function(`${/^const parseNum = .*$/m.exec(read("app.js"))[0]} return parseNum;`)();
const near = (a, b, eps = 1e-9) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= eps * Math.max(1, Math.abs(b));
{
  let snap = { rows: [], value: null }, count = 0; const RATE = { USD: 1.25, CHF: 0.9 };
  const fund = { items: { AAA: { div: 2, cty: "US" }, BBB: { div: 3, cty: "DE" }, CCC: { div: null, cty: "US" } } };
  const D0 = { shared: { get: k => (k === "fund" ? fund : null), load: () => Promise.resolve(null), item: () => null }, pfSnapshot: () => snap, portfolioCount: () => count, pfRateOn: c => RATE[c] ?? null, sparplanGet: () => ({ ret: 7, infl: 2, ter: 0.2 }) };
  const { D, mem, at } = site(["budget.js", "rechner.js"], { now: "2026-12-14T10:00:00", dtd: D0, extra: { parseNum } }), R = D.rechner;
  // Kredit: Die Summe aller abgezinsten Raten ergibt genau den Kredit; Restschuld über die geschlossene Formel
  for (const [sum, z, y, e] of [[10000, 6, 5, 40], [250000, 3.65, 25, 200], [1500, 11.9, 1, 25], [18000, 0, 3, 100], [7000, 4.5, 7.5, 0]]) {
    const x = R.loan(sum, z, y, e), i = z / 1200, m = Math.round(y * 12); let pv = 0; for (let k = 1; k <= m; k++) pv += x.pay / (1 + i) ** k;
    ok(near(pv, sum) && near(x.total, x.pay * m, 1e-6) && near(x.interest, x.pay * m - sum, 1e-6) && x.months === m, `Kredit ${sum}/${z} %/${y} J.: Barwert der Raten = Summe (${pv})`);
    if (!e) { ok(!x.extra, "ohne Extra-Tilgung keine zweite Rechnung"); continue; }
    const P = x.pay + e, rest = k => (i ? sum * (1 + i) ** k - P * ((1 + i) ** k - 1) / i : sum - P * k); let k = 0; while (rest(k) > 0.005) k++;
    ok(x.extra.months === k && x.extra.sooner === m - k && near(x.extra.interest, P * (k - 1) + rest(k - 1) * (1 + i) - sum, 1e-6) && near(x.extra.saved, x.interest - x.extra.interest), `Kredit ${sum}: mit ${e} € extra nach ${k} Monaten fertig (${JSON.stringify(x.extra)})`);
  }
  ok(R.loan(0, 5, 5) === null && R.loan(1000, -1, 5) === null && R.loan(1000, 5, 0) === null, "Kredit: unsinnige Eingaben ergeben keine Zahl");
  // Verkauf: KESt 27,5 % auf den Saldo des Jahres, einmal vor und einmal nach dem Verkauf gerechnet
  const kest = v => 0.275 * Math.max(0, v);
  for (const [q, p, a, fee, year] of [[10, 120, 100, 1, null], [10, 80, 100, 1, null], [10, 120, 100, 1, -150], [10, 80, 100, 0.99, 500], [10, 80, 100, 1, 100], [3.5, 41.2, 12.9, 1, 260.4], [10, 150, 100, 1, -900]]) {
    const s = R.sell(q, p, a, fee, year), gain = q * p - q * a, y = year ?? 0, tax = kest(y + gain) - kest(y);
    ok(near(s.gain, gain) && near(s.tax, tax) && near(s.net, q * p - fee - tax) && near(s.pct, (p - a) / a * 100), `Verkauf ${q} × ${p} (Kauf ${a}, heuer ${year}): KESt ${s.tax}, bleibt ${s.net}`);
  }
  ok(R.sell(10, 80, 100, 1, null).tax === 0 && near(R.sell(10, 80, 100, 1, 500).tax, -55) && near(R.sell(10, 80, 100, 1, 100).tax, -27.5) && R.sell(0, 10, 10) === null, "Verlust: ohne Gewinne keine Steuer, sonst höchstens die gezahlte zurück");
  const av = R.average(10, 100, 200, 50);
  ok(near(av.qty, 14) && near(av.avg, 1200 / 14) && near(av.wasZero, 100) && near(50 * (1 + av.toZero / 100), av.avg) && R.average(10, 100, 0, 50) === null, `Nachkauf: 10 zu 100 und 200 € zu 50 ergeben Ø ${av.avg}`);
  // Dividenden: höchstens 15 % der Quellensteuer rechnet die KESt an
  for (const [cc, wht] of [["US", 15], ["DE", 26.375], ["CH", 35]]) ok(near(R.divNet(cc), 1 - (wht + 27.5 - Math.min(15, wht)) / 100), `Dividende ${cc}: es bleiben ${R.divNet(cc) * 100} %`);
  ok(R.divNet("FR") === null, "Quellensteuer unbekannt: keine erfundene Zahl");
  snap = { value: 3500, rows: [{ sym: "AAA", eur: { value: 1000 }, qty: 1 }, { sym: "BBB", eur: { value: 2000 }, qty: 1 }, { sym: "CCC", eur: { value: 400 }, qty: 1 }, { sym: "DDD.PA", eur: { value: 100 }, qty: 1 }, { sym: "EEE", eur: null }] }; count = 5;
  let d = R.dividends();
  ok(near(d.gross, 20 + 60) && near(d.net, 20 * 0.725 + 60 * 0.61125) && d.sure && d.missing === 1 && d.rows.length === 4 && d.rows[0].sym === "BBB", `Dividenden im Jahr: ${d.gross} brutto, ${d.net} netto, ein Wert ohne Angabe`);
  d = R.dividends({ "DDD.PA": 5, AAA: 0 });
  ok(near(d.gross, 60 + 5) && !d.sure && d.missing === 0, "eigene Rendite zählt; ohne sichere Quellensteuer kein Netto-Versprechen");
  // Währung
  ok(near(R.convert(100, "USD", "EUR"), 80) && near(R.convert(80, "EUR", "USD"), 100) && near(R.convert(100, "USD", "CHF"), 72) && R.convert(1, "USD", "XXX") === null, "Umrechnen über den Euro, unbekannte Währung ergibt keine Zahl");
  ok(near(R.realReturn().v, 1.07 * 0.998 / 1.02 - 1), "reale Rendite nach Kosten und Inflation");
  // Nettovermögen: Gruppen, Schulden, Verlauf, Schutz vor Unsinn
  snap = { rows: [], value: null }; count = 0;
  ok(R.net().empty && R.net().sum === 0, "leeres Nettovermögen");
  const giro = R.addItem({ k: "konto", n: "  Erste <b>Bank  ", a: 1200.456 });
  ok(giro && giro.n === "Erste bBank" && giro.a === 1200.46 && giro.t === "2026-12-14", `Name ohne Klammern, Betrag auf Cent (${JSON.stringify(giro)})`);
  ok(R.addItem({ k: "yacht", a: 5 }) === null && R.addItem({ k: "konto", a: -5 }) === null && R.addItem({ k: "konto", a: NaN }) === null, "unbekannte Art, Minus und Nicht-Zahlen werden abgelehnt");
  R.setItem(giro.id, 1200); R.addItem({ k: "kredit", n: "", a: 8000 }); snap = { value: 5000, rows: [{ sym: "AAA", qty: 1, eur: { value: 5000 } }] }; count = 1;
  let N = R.net();
  ok(N.sum === 1200 + 5000 - 8000 && N.groups.debt === 8000 && N.groups.cash === 1200 && N.items.some(i => i.n === "Kredit, Schulden"), `Nettovermögen ${N.sum}: Konto + Depot − Kredit`);
  snap = { rows: [], value: null }; ok(R.net().wait === true, "Depot ohne Kurse: wartet, statt eine falsche Summe zu zeigen"); snap = { value: 5000, rows: [{ sym: "AAA", qty: 1, eur: { value: 5000 } }] };
  R.setItem(giro.id, 1300); at("2027-01-10T10:00:00");
  N = R.net(); same(plain(N.hist), [["2026-12", -1700], ["2027-01", -1700]], "Dezember gemerkt, Jänner läuft mit");
  const etf = R.addItem({ k: "etf", n: "Altes Depot", a: 1000 }, true); same(plain(R.net().hist), [["2026-12", -700], ["2027-01", -700]], "Posten, den es schon gab, zählt auch im Dezember");
  R.addItem({ k: "sache", n: "Rad", a: 300 }); same(plain(R.net().hist), [["2026-12", -700], ["2027-01", -400]], "neuer Posten zählt erst ab jetzt");
  ok(R.dropItem(etf.id) && !R.dropItem(etf.id) && R.net().sum === -1400, "Posten gelöscht");
  mem["dtd-net"] = JSON.stringify({ items: [{ k: "konto", a: "viel" }, null, 7, { k: "spar", a: 50 }], hist: { "2026-12": "x", kaputt: 3, "2026-11": 40 }, spend: -3 });
  N = R.net(); ok(N.items.length === 1 && N.groups.cash === 50 && !N.hist.some(h => h[0] === "2026-12" || h[0] === "kaputt"), "beschädigter Speicher: nur gültige Posten zählen");
  // Reserve in Monaten: aus vollen Monaten des Haushaltsbuchs
  at("2027-03-05T10:00:00"); mem["dtd-net"] = JSON.stringify({ items: [{ k: "spar", a: 6000 }] });
  for (const m of ["2027-01", "2027-02"]) for (const [i, a] of [[3, 700], [8, 200], [15, 60], [20, m === "2027-01" ? 40 : 240]]) D.budget.add({ t: "out", a, c: "food", d: `${m}-${String(i).padStart(2, "0")}`, n: "Test" });
  N = R.net(); ok(N.spend.src === "budget" && near(N.spend.v, 1100) && near(N.months, 6000 / 1100), `Reserve: 6.000 € bei 1.100 € im Monat (${N.months})`);
}

// ---------- 7. Zeitmaschine ----------
{
  const H = JSON.parse(read("data/history.json")), { D } = site(["zeitmaschine.js"], { now: "2026-12-14T10:00:00" }), Z = D.zeit, x = H.x;
  const months = (+H.end.slice(0, 4) - +H.start.slice(0, 4)) * 12 + +H.end.slice(5) - +H.start.slice(5) + 1, steps = x.slice(1).map((v, i) => v / x[i] - 1), year = x[x.length - 1] ** (12 / (x.length - 1)) - 1;
  ok(x.length === months && x[0] === 1 && x.every(v => v > 0) && Math.min(...steps) > -0.3 && Math.max(...steps) < 0.6 && year > 0.065 && year < 0.075, `Datenreihe: ${x.length} Monate, ${(year * 100).toFixed(2)} % im Jahr nach Inflation, Monate von ${(Math.min(...steps) * 100).toFixed(0)} bis ${(Math.max(...steps) * 100).toFixed(0)} %`);
  for (const p of [{ start: 1000, rate: 200, years: 20 }, { start: 0, rate: 50, years: 1 }, { start: 5000, rate: 0, years: 40 }]) {
    const F = Z.runs(x, p), m = p.years * 12, paid = p.start + p.rate * m; let off = 0, below = 0, worst = 0, best = 0;
    const sim = s => { let v = p.start; for (let k = 0; k < m; k++) v = (v + p.rate) * (x[s + k + 1] / x[s + k]); return v; }, all = F.map((_, s) => sim(s));
    all.forEach((v, s) => { off = Math.max(off, Math.abs(v / F[s] - 1)); if (v < paid) below++; if (v < all[worst]) worst = s; if (v > all[best]) best = s; });
    const S = Z.summary(F, paid), w = Z.path(x, p, S.worst); let peak = 0, dd = 0; for (let k = 0; k <= m; k++) { peak = Math.max(peak, x[S.worst + k]); dd = Math.max(dd, (1 - x[S.worst + k] / peak) * 100); }
    ok(F.length === x.length - m && off < 1e-9, `${p.years} Jahre: ${F.length} Starts, Formel und Monat-für-Monat gleich (${off})`);
    ok(S.worst === worst && S.best === best && near(S.below, below / F.length * 100) && all.filter(v => v <= all[S.median]).length === Math.floor((all.length - 1) / 2) + 1 && S.late === F.length - 1, `${p.years} Jahre: schlechtester, mittlerer, bester Start, ${S.below.toFixed(1)} % unter der Einzahlung`);
    ok(near(w.v[m], F[S.worst]) && w.paid[m] === paid && near(w.dd, dd), `${p.years} Jahre: Weg des schlechtesten Starts, Rückgang ${dd.toFixed(0)} %`);
  }
}

// ---------- 8. Depot-Risiko ----------
{
  const T = 52, model = { drift: 6, asOf: "2026-12-11", horizons: [{ w: 4, q: [-1.6, -1.2, -0.6, 0, 0.65, 1.25, 1.7] }, { w: 52, q: [-1.7, -1.3, -0.7, 0, 0.7, 1.3, 1.75] }],
    items: { AAA: { v: [28, 24], e: 25, l: [70, 30, 0] }, BBB: { v: [40, 44], e: 42, l: [50, -40, 20] }, CCC: { v: [18, 17], e: 17, l: [-10, 5, 80] }, "IUSQ.DE": { v: [15, 15], e: 15, l: [97, 0, 0] } } };
  const { D } = site(["modell.js"], { now: "2026-12-14T10:00:00", dtd: { shared: { get: k => (k === "model" ? model : null), item: () => null } } }), M = D.model;
  // ganze Matrix statt der gemeinsamen Einflüsse
  const syms = Object.keys(model.items), it = s => model.items[s], rho = (a, b) => (a === b ? 1 : it(a).l.reduce((s, v, k) => s + v * it(b).l[k], 0) / 1e4), cov = (a, b) => rho(a, b) * it(a).e * it(b).e / 1e4;
  for (const list of [[["AAA", 100]], [["AAA", 500], ["BBB", 300], ["CCC", 200]], [["AAA", 10], ["AAA", 30], ["BBB", 60], ["FEHLT", 100]], [["IUSQ.DE", 800], ["BBB", 200]]]) {
    const own = new Map(); for (const [s, e] of list) if (it(s)) own.set(s, (own.get(s) || 0) + e);
    const sum = [...own.values()].reduce((a, b) => a + b, 0), W = [...own].map(([s, e]) => [s, e / sum]), v = W.reduce((a, [s, w]) => a + W.reduce((c, [t, u]) => c + w * u * cov(s, t), 0), 0), b = M.basket(list.map(([sym, eur]) => ({ sym, eur })));
    ok(near(b.vol, Math.sqrt(v) * 100) && near(b.value, sum), `Depot ${W.map(w => w[0]).join("+")}: Schwankung ${b.vol.toFixed(2)} % wie mit der ganzen Matrix`);
    ok(b.rows.every(r => { const w = W.find(q => q[0] === r.sym)[1]; return near(r.money, w * 100) && near(r.risk, w * W.reduce((c, [t, u]) => c + u * cov(r.sym, t), 0) / v * 100); }) && near(b.rows.reduce((a, r) => a + r.risk, 0), 100), "Risiko je Position summiert sich auf 100 %");
    const cy = W.reduce((c, [s, w]) => c + w * cov(s, "IUSQ.DE"), 0);
    ok(near(M.beta(b, "IUSQ.DE"), cy / cov("IUSQ.DE", "IUSQ.DE")) && near(M.corrTo(b, "IUSQ.DE"), Math.min(1, cy / Math.sqrt(v) / 0.15)), `Empfindlichkeit und Gleichlauf zum Weltmarkt (${M.beta(b, "IUSQ.DE").toFixed(2)})`);
    const lost = list.filter(([s]) => !it(s)).reduce((a, x) => a + x[1], 0); ok(near(b.left, lost / (sum + lost) * 100, 1e-9), `ohne Daten: ${b.left.toFixed(0)} % des Geldes`);
  }
  ok(M.basket([]) === null && M.basket([{ sym: "FEHLT", eur: 5 }]) === null && M.corr("AAA", "FEHLT") === null && M.world() === "IUSQ.DE" && M.corr("AAA", "AAA") === 1, "leeres Depot und fehlende Werte ergeben keine Zahl");
  const bl = M.blend([{ sym: "AAA", eur: 600 }, { sym: "BBB", eur: 400 }], "IUSQ.DE", 0.25); same(bl.map(p => [p.sym, p.eur]), [["AAA", 450], ["BBB", 300], ["IUSQ.DE", 250]], "Beimischen: Gesamtbetrag bleibt");
  // vier gleich große unabhängige Werte zählen als vier
  for (const s of ["U1", "U2", "U3", "U4"]) model.items[s] = { v: [20, 20], e: 20, l: [0, 0, 0] };
  ok(near(M.basket(["U1", "U2", "U3", "U4"].map(sym => ({ sym, eur: 50 }))).bets, 4), "vier unabhängige gleich große Werte streuen wie vier");
  // Spanne: geeichte Zeiträume genau, dazwischen gleitend
  const mu = Math.log(1.06), f = (vol, w, q) => Math.exp(mu * w / T - vol ** 2 * w / T / 2 + q * vol * Math.sqrt(w / T));
  ok(M.range("BBB", 4).f.every((v, k) => near(v, f(0.40, 4, model.horizons[0].q[k]))) && M.range("BBB", 52).f.every((v, k) => near(v, f(0.44, 52, model.horizons[1].q[k]))), "Kursspanne für 1 und 12 Monate");
  const mid = M.range("BBB", 13); ok(mid.vol > 40 && mid.vol < 44 && mid.f.every((v, k) => !k || v > mid.f[k - 1]) && mid.f[1] > M.range("BBB", 52).f[1] && mid.f[1] < M.range("BBB", 4).f[1], `Kursspanne für 3 Monate liegt dazwischen (${mid.vol.toFixed(1)} %)`);
  ok(near(M.low(25), (f(0.25, 4, -1.6) - 1) * 100), `schlechter Monat bei 25 % Schwankung: ${M.low(25).toFixed(1)} %`);
  // Marke berühren: ohne Drift ist die Wahrscheinlichkeit doppelt so groß wie am Ende darunter zu liegen; mit Drift gegen 40.000 zufällige Verläufe
  const phi = z => { let s = z, t = z; for (let i = 1; i < 200; i++) { t *= z * z / (2 * i + 1); s += t; } return 0.5 + s * Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI); };
  const v0 = 0.44 ** 2; model.drift = (Math.exp(v0 / 2) - 1) * 100;
  for (const r of [0.6, 0.8, 0.95, 1.1, 1.5]) ok(Math.abs(M.touch("BBB", r, 52) - 2 * phi(-Math.abs(Math.log(r)) / 0.44)) < 1e-6, `Marke bei ${r}: ${(M.touch("BBB", r, 52) * 100).toFixed(1)} % (Spiegelprinzip)`);
  model.drift = 6; let seed = 11; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, gs = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
  { const K = 80, runs = 40000, sg = 0.44 / Math.sqrt(K), m = (mu - v0 / 2) / K, lo = Math.log(0.8) + 0.5826 * sg, hi = Math.log(1.3) - 0.5826 * sg; let a = 0, b = 0;   // 0,5826 σ√dt: Korrektur, weil nur 80-mal hingesehen wird
    for (let i = 0; i < runs; i++) { let p = 0, L = 0, U = 0; for (let k = 0; k < K; k++) { p += m + sg * gs(); if (p < L) L = p; if (p > U) U = p; } if (L <= lo) a++; if (U >= hi) b++; }
    ok(Math.abs(a / runs - M.touch("BBB", 0.8, 52)) < 0.012 && Math.abs(b / runs - M.touch("BBB", 1.3, 52)) < 0.012, `Stop und Ziel berühren: ${(M.touch("BBB", 0.8, 52) * 100).toFixed(1)} / ${(M.touch("BBB", 1.3, 52) * 100).toFixed(1)} %, gewürfelt ${(a / runs * 100).toFixed(1)} / ${(b / runs * 100).toFixed(1)} %`); }
  ok(M.touch("BBB", 1, 52) === 1 && M.touch("BBB", 0, 52) === null && M.touch("FEHLT", 0.9, 52) === null && M.touch("BBB", 0.01, 4) < 1e-6, "Marke: Grenzfälle");
}

// ---------- 9. Mia rechnet ----------
{
  const { D } = site(["budget.js", "mia-rechnen.js"], { now: "2026-12-14T10:00:00", dtd: { shared: {} }, extra: { parseNum } }), R = D.miaRechnen, low = t => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss"), am = D.budget.amounts;
  const conv = t => { const c = R.parseConvert(low(t)); return c ? [c.v, c.from.id, c.to.id] : null; }, acc = t => { const a = R.parseAccount(t, low(t), am); return a ? [a.k, a.a] : null; }, loan = t => { const l = R.parseLoan(t, low(t), am); return l ? [l.a, l.z, l.y, l.guess.length] : null; };
  for (const [t, want] of [["Wie viel sind 100 Dollar in Euro?", [100, "USD", "EUR"]], ["1.250,50 Euro in Franken", [1250.5, "EUR", "CHF"]], ["Was sind 80 kanadische Dollar?", [80, "CAD", "EUR"]], ["Rechne 5000 Yen in Euro um", [5000, "JPY", "EUR"]], ["Wie viel sind 20 €?", [20, "EUR", "USD"]],
    ["Sag Bescheid, wenn NVIDIA unter 120 Dollar fällt", null], ["45 Euro bei Billa", null], ["100 Euro in Euro", null]]) same(conv(t), want, `Umrechnen „${t}“`);
  for (const [t, want] of [["Auf dem Girokonto liegen 1.200 Euro", ["konto", 1200]], ["Mein Kontostand ist 830,20 Euro", ["konto", 830.2]], ["Am Sparbuch habe ich 5.000 Euro", ["spar", 5000]], ["Beim Kredit sind noch 8.000 Euro offen", ["kredit", 8000]], ["Meine Wohnung ist 240.000 Euro wert", ["immo", 240000]], ["Das Auto ist noch 6.500 Euro wert", ["sache", 6500]], ["Ich habe 900 Euro in Bitcoin", ["etf", 900]],
    ["Auto Reparatur 300 Euro", null], ["Ich habe 200 Euro aufs Sparbuch gelegt", null], ["Miete für die Wohnung 750 Euro", null], ["Kreditrate 230 Euro monatlich", null], ["Wie viel ist am Girokonto?", null], ["Vom Girokonto 50 Euro abgehoben", null], ["Ich habe 45 Euro für das Auto ausgegeben", null], ["Ich habe 20 Euro für Schmuck bezahlt", null]]) same(acc(t), want, `Kontostand „${t}“`);
  for (const [t, want] of [["Kredit 10.000 Euro, 5 Jahre, 6 Prozent", [10000, 6, 5, 0]], ["Was kostet ein Kredit über 15.000 Euro?", [15000, 6, 5, 2]], ["Kredit 8000 Euro auf 48 Monate zu 7,9 %", [8000, 7.9, 4, 0]], ["Kredit über 5.000 Euro auf zwei Jahre mit 5 Prozent", [5000, 5, 2, 0]], ["Kreditkarte 80 Euro", null], ["Beim Kredit sind noch 8.000 Euro offen", null]]) same(loan(t), want, `Kredit „${t}“`);
  // Jede Beispielfrage findet ihr eigenes Thema: über den genauen Wortlaut und über das Suchmuster
  const W = site(["mia-wissen.js"], { now: "2026-12-14T10:00:00", dtd: { shared: { get: () => null } } }).D.miaWissen;
  ok(W.TOPICS.length >= 28 && W.TOPICS.every(t => W.exact(t.q) === t && W.exact(t.q.replace("?", "").toUpperCase()) === t), "Wissen: jede Beispielfrage im Wortlaut gefunden");
  same(W.TOPICS.filter(t => W.match(low(t.q)) !== t).map(t => `${t.id} → ${(W.match(low(t.q)) || {}).id}`), [], "Wissen: jedes Suchmuster trifft die eigene Beispielfrage");
  for (const [t, want] of [["Welche Gefahr hat der Dollar für meine Aktien", "waehrung"], ["Soll ich kaufen was schon stark gestiegen ist", "momentum"], ["Was wird in 20 Jahren aus 200 Euro im Monat", "zinseszins"], ["Wie kann ich mehr sparen", "sparen"], ["Wie oft soll ich mein Depot umschichten", "ausgleich"], ["45 Euro bei Billa", undefined]]) same((W.match(low(t)) || {}).id, want, `Wissen „${t}“`);
  for (const [t, want] of [["Was wäre, wenn ich vor 20 Jahren begonnen hätte?", 20], ["Hätte ich vor 1 Jahr angefangen", 1], ["Was wäre, wenn ich vor zehn Jahren investiert hätte", 10], ["Hätte ich vor fünfzehn Jahren begonnen", 15], ["Zeitmaschine", 20], ["Vor 3 Jahren war ich in Wien", null]]) same(R.parseTime(low(t)), want, `Rückblick „${t}“`);
}

// ---------- 10. Lexikon: Begriffe finden, wie jemand danach fragt ----------
{
  const items = { AAPL: { sym: "AAPL", vol60: 24.31, beta: 1.12, d200: -3.4, mdd: 21.5 } }, funds = { AAPL: { pe: 38.04, div: 0.4 }, KEINE: { div: 0 } };
  const { D } = site(["glossary.js"], { now: "2026-12-14T10:00:00", dtd: { shared: { item: s => items[s] || (s === "KEINE" ? { sym: s } : null), fund: s => funds[s] || null } } }), G = D.terms;
  const src = read("glossary.js"), keys = [...src.slice(src.indexOf("const TERMS = {"), src.indexOf("const AKA = {")).matchAll(/^ {4}"?([a-z0-9-]+)"?: \{ g:/gm)].map(m => m[1]), low = t => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss");
  ok(keys.length >= 50 && keys.every(k => { const T = G.info(k); return T && T.g && T.t && T.what.length > 30 && /[.!?…]$/.test(T.what); }), `Lexikon: ${keys.length} Begriffe vollständig`);
  ok(keys.filter(k => !k.startsWith("n-")).every(k => !/\b(Sie|Ihr|Ihre[mnrs]?)\b/.test([G.info(k).what, G.info(k).read, G.info(k).tip].filter(Boolean).join(" "))), "Lexikon: ohne direkte Anrede, damit es auch per Du passt");
  for (const [w, k] of [["ETF", "etf"], ["Aktie", "aktie"], ["KGV", "kgv"], ["Kurs-Gewinn-Verhältnis", "kgv"], ["Dividende", "dividende"], ["Dividendenrendite", "dividende"], ["Stop-Loss", "stop"], ["Stop", "stop"], ["Verkaufslinie", "stop"], ["200-Tage-Schnitt", "d200"], ["50-Tage-Linie", "ma"], ["Beta", "beta"], ["Volatilität", "schwankung"], ["Limit-Order", "order"], ["Limit", "order"],
    ["Spread", "spread"], ["KESt", "kest"], ["Kapitalertragsteuer", "kest"], ["steuereinfach", "steuereinfach"], ["CFDs", "hebel"], ["Day-Trading", "swing"], ["Swingtrade", "swing"], ["Kaufzone", "kaufzone"], ["DAX", "index"], ["S&P 500", "index"], ["Diversifikation", "streuung"], ["ISIN", "isin"], ["Staatsanleihe", "anleihe"], ["Zinsen", "zinsen"], ["Tagesgeld", "tagesgeld"], ["Börsenwert", "boersenwert"],
    ["Gesamtnote", "note"], ["Momentum", "momentum"], ["Drawdown", "rueckgang"], ["Quartalszahlen", "zahlen"], ["mein Risiko", ""], ["heute zu tun", ""], ["Bitcoin", ""], ["Billa", ""], ["", ""]]) same(G.find(low(w)), k, `Lexikon: „${w}“`);
  for (const [t, k] of [["Wie hoch ist das KGV der Apple Aktie?", "kgv"], ["Wie stark schwankt Apple", "schwankung"], ["Welche Dividende zahlt Apple", "dividende"], ["Wann soll ich Apple kaufen?", ""], ["Betabel", ""]]) same(G.find(low(t), "value"), k, `Kennzahl im Satz „${t}“`);
  same([G.value("kgv", "AAPL"), G.value("dividende", "AAPL"), G.value("dividende", "KEINE"), G.value("schwankung", "AAPL"), G.value("spread", "AAPL"), G.value("kgv", "FEHLT")], ["KGV 38,0", "Dividendenrendite 0,4 %", "zahlt derzeit keine Dividende", "Schwankung 24,3 % pro Jahr", "", ""], "Lexikon: Wert der Aktie");
  same(G.strip("wie hoch ist das kgv der apple aktie", "kgv").replace(/\s+/g, " "), "wie hoch ist das der apple aktie", "Lexikon: Begriff aus dem Satz genommen");
}

// ---------- Klappen bleiben offen, wenn neue Daten die Seite neu zeichnen ----------
// Den Zustand liest redraw() über data-keep direkt von der Seite. Das Ereignis „toggle“ taugt dafür nicht: Kommen Daten genau beim
// Aufklappen, wird neu gezeichnet, bevor es eintrifft. Ausnahmen: Mias Bühne und Fenster, die nur einmal gezeichnet werden; pfPushSetup
// liest seinen Zustand selbst von der Seite.
{
  const once = { "assistant.js": 2, "kuendigen.js": 2, "mia-stage.js": 1, "portfolio.js": 1 }, found = {};
  let all = 0;
  for (const f of readdirSync(root).filter(f => f.endsWith(".js") && f !== "sw.js").sort()) {
    const src = readFileSync(join(root, f), "utf8").split("\n").filter(l => !/^\s*\/\//.test(l)).join("\n");
    for (const [tag] of src.matchAll(/<details[\s"][^\n]*?(?=<summary|$)/gm)) { all++; if (!/data-(keep|fold)=/.test(tag)) found[f] = (found[f] || 0) + 1; }
  }
  ok(all > 40, `Klappen gefunden: ${all}`);
  same(found, once, "jede Klappe hat data-keep (oder steht bei den Ausnahmen)");
}

if (bad.length) { console.log(`\n${bad.length} von ${n} Prüfungen fehlgeschlagen.`); process.exit(1); }
console.log(`Seiten-Logik: alle ${n} Prüfungen bestanden.`);
