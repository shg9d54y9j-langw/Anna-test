// Abgeleitete Testdaten für die Browser-Tests (nicht im Repository): Noten wie auf der Website, eine Note-Bilanz aus erfundenen
// Kursen, ein früher Stand der Bilanz, Kennzahlen mit Jahreswerten für die Finanzkraft, erfundene EZB-Kurse und ein erfundenes
// Rechenmodell. Aufruf: node tests/browser/make-fixtures.mjs <ordner>
import { USED } from "../../scripts/model-data.mjs";
import { computeNotes, computeScores, addSnapshot, evaluate, addWeekdays, learn } from "../../scripts/note-track.mjs";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const out = process.argv[2] || "/tmp/rojko-fixtures";
mkdirSync(out, { recursive: true });
const fx = n => new URL(`./fixtures/${n}`, import.meta.url);
const src = readFileSync(new URL("../../score.js", import.meta.url), "utf8");
const stocks = JSON.parse(readFileSync(fx("stocks.json"), "utf8")), fund = JSON.parse(readFileSync(fx("fund.json"), "utf8"));

// Noten wie auf der Website
const notes = computeNotes(stocks, fund, src);
writeFileSync(join(out, "nt-notes.json"), JSON.stringify(notes));

// Note-Bilanz aus erfundenen Kursen: gute Noten steigen im Schnitt leicht, dazu Markt und Zufall (fester Startwert)
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
const days = [];
for (let k = 0; k < 140; k++) days.push(addWeekdays("2026-05-01", k + 1));
const mkt = days.map(() => gauss() * 0.009);
const closes = {};
for (const [s, n] of Object.entries(notes)) {
  let p = 100;
  closes[s] = days.map((d, k) => { p *= Math.exp(mkt[k] + (n - 50) / 50 * 0.0006 + gauss() * 0.018); return [d, +p.toFixed(4)]; });
}
let hist = { snaps: [] };
for (let k = 0; k < 70; k++) hist = addSnapshot(hist, days[k], Object.fromEntries(Object.entries(notes).map(([s, n]) => [s, Math.max(0, Math.min(100, n + Math.round(gauss() * 3)))])));
// „Note lernt dazu“: 240 Messtage mit erfundener Treffsicherheit je Teilnote (Trend gut, Experten schwach) → Gewichte zur Hälfte angepasst
const defaults = computeScores({ items: [] }, null, src).defaults;
const IC = { trend: 0.05, quality: 0.03, value: 0.02, growth: 0, experts: -0.02, risk: 0.01 };
const icList = Array.from({ length: 240 }, (_, k) => ({ d: addWeekdays("2026-01-01", k + 1), n: 400, ic: Object.fromEntries(defaults.map(d => [d.k, +((IC[d.k] || 0) + gauss() * 0.08).toFixed(4)])) }));
const learned = learn(icList, defaults);
writeFileSync(join(out, "nt-track.json"), JSON.stringify({ ...evaluate(hist, closes, addWeekdays(days[days.length - 1], 1)), learn: learned }));
writeFileSync(join(out, "nt-early.json"), JSON.stringify({ ...evaluate({ snaps: [hist.snaps[69]] }, closes, addWeekdays(days[69], 1)), learn: { ...learn([], defaults), firstAt: addWeekdays(days[69], 22) } }));
// Noten mit den gelernten Gewichten (so rechnet der Server, wenn note-recent.json Gewichte enthält)
writeFileSync(join(out, "nt-weights.json"), JSON.stringify(learned.weights));
writeFileSync(join(out, "nt-notes-w.json"), JSON.stringify(computeNotes(stocks, fund, src, learned.weights)));

// Kennzahlen mit Jahreswerten (Finanzkraft): NVDA stark (im Abwärtstrend), AAPL stark im Aufwärtstrend, KO mittel, AMD schwach, MSFT zu wenig
const f = JSON.parse(JSON.stringify(fund));
f.items.NVDA.fs = { roa: [0.45, 0.30], cr: [4.1, 3.5], gm: [0.75, 0.72], lev: [0.05, 0.08], at: [1.2, 1.0], fcfm: [0.45, 0.4], cfps: 2.6, eps: 2.4, y: "2025" };
f.items.KO.fs = { roa: [0.11, 0.12], cr: [1.1, 1.0], gm: [0.61, 0.6], lev: [0.42, 0.40], at: [0.45, 0.46], fcfm: [0.2, 0.22], cfps: 2.9, eps: 2.5, y: "2025" };
f.items.AMD.fs = { roa: [-0.02, 0.01], cr: [0.9, 1.2], gm: [0.45, 0.5], lev: [0.2, 0.1], at: [0.5, 0.55], fcfm: [-0.05, 0.03], cfps: -0.4, eps: -0.1, y: "2025" };
f.items.MSFT.fs = { roa: [0.2, 0.19], cr: [1.3, 1.2], y: "2025" };
f.items.AAPL.fs = { roa: [0.3, 0.28], cr: [1.0, 0.9], gm: [0.47, 0.46], lev: [0.25, 0.28], at: [1.1, 1.05], fcfm: [0.26, 0.25], cfps: 7.5, eps: 6.9, y: "2025" };
writeFileSync(join(out, "fund-fs.json"), JSON.stringify(f));
// EZB-Kurse (Einheiten je 1 Euro) für das Depot in Euro: US-Dollar steigt gleichmäßig von 1,03 auf 1,16, andere fest
const fxDates = [];
for (let t = Date.parse("2025-01-01T12:00:00Z"); t <= Date.parse("2026-11-09T12:00:00Z"); t += 864e5) { const dd = new Date(t); if (dd.getUTCDay() % 6) fxDates.push(dd.toISOString().slice(0, 10)); }
const fxN = fxDates.length - 1;
writeFileSync(join(out, "fx.json"), JSON.stringify({ updated: "2026-11-09T15:30:00Z", base: "EUR", start: fxDates[0], last: fxDates[fxN], dates: fxDates,
  rates: { USD: fxDates.map((_, k) => +(1.03 + 0.13 * k / fxN).toFixed(4)), CHF: fxDates.map(() => 0.94), GBP: fxDates.map(() => 0.84), DKK: fxDates.map(() => 7.46), SEK: fxDates.map(() => 11.2) } }));
// Rechenmodell: Schwankung und Marktanteil aus den Testkursen, dazu je Wert ein zweiter Einfluss (Währung, Branche); alles andere erfunden
const items = {};
for (const x of stocks.items) {
  if (!Number.isFinite(x.vol60)) continue;
  const e = +Math.max(8, x.vol60).toFixed(1), h = [...x.sym].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7), m = Math.max(10, Math.min(92, Math.round(Math.abs(Number.isFinite(x.beta) ? x.beta : 1) * 13 / e * 100))), l = [m, 0, 0, 0];
  l[1 + h % 3] = Math.round(Math.sqrt(1 - m * m / 1e4) * 45) * (h % 2 ? 1 : -1);
  items[x.sym] = { v: [1.08, 1, 0.96, 0.92].map(k => +(e * k).toFixed(1)), e, l, n: 208, ...(x.type === "Aktie" && h % 7 ? { r: [2 + h % 5, 1, -2.4, 12, 25, 18, 30] } : {}) };
}
items.NVDA.r = [6, 2, 13.1, 121, 198, 29, 50]; items.KO.r = [1, 0, -4.2, -4, 20, 5, 17]; delete items.AMD.r;
const variant = (year, mkt, win, dd) => ({ n: 3800, win, avg: 4.9, med: -3.8, avgWin: 34.2, avgLoss: -6.9, days: 60, stop: 29, p5: -15.4, worst: -45, best: 480, year, cap: year - 3, mkt, dd, years: { 2024: 12.9, 2025: 30.2, 2026: 9.5 } });
const exits = (k, o) => Object.fromEntries(["trail", "half", "fix", "trend"].map((n, i) => [n, variant(o[i], k, 38 - i * 2, 15 + i * 3)]));
writeFileSync(join(out, "model.json"), JSON.stringify({ version: 1, updated: "2026-11-07T09:10:00Z", source: "erfunden", asOf: "2026-11-02", from: "2007-08-20", drift: 6, quants: [0.05, 0.1, 0.25, 0.5, 0.75, 0.9, 0.95],
  horizons: [[4, 78], [13, 77], [26, 78], [52, 76]].map(([w, h80]) => ({ w, mix: [0.5, 0.4, 0.1], q: [-1.66, -1.19, -0.56, 0.04, 0.62, 1.17, 1.53], n: 500000, test: { from: 2017, n: 400000, h50: 48, h80, h90: 88, worst: [2022, 70], best: [2021, 84] }, fit: [0.6, 0.6] })),
  factors: { k: 4, weeks: 208, core: 600, explained: [21, 6, 5, 4], test: { n: 4500, med: 0.88, lo: 0.61, hi: 1.37, naive: 0.53, links: [0.78, 0.96, 1.16], month: 5.2, dates: [["2026-05-04", 1]] } },
  rule: { used: USED, stocks: 640, daily: exits(4, [9, 12, 18, 19]), weekly: exits(6, [8, 10, 15, 15]), etf: exits(5, [6, 7, 9, 9]), from: "2022-06-06", hold: 10.3, own: 0, holdDd: 51, ownDd: 27, byState: { buy: [2200, 28, 4], wait: [1050, 30, 5.8], alert: [550, 27, 6.6] } },
  trend: { weeks: 13, up: { n: 68000, avg: 3.7, med: 2, pos: 56, l10: 20, l20: 8.2, p5: -26 }, down: { n: 55000, avg: 3.5, med: 0.8, pos: 52, l10: 27.7, l20: 14.9, p5: -38 } }, count: Object.keys(items).length, items }));
console.log(`Testdaten in ${out}: ${Object.keys(notes).length} Noten, Note-Bilanz mit ${hist.snaps.length} Messtagen, Kennzahlen mit Jahreswerten, Rechenmodell mit ${Object.keys(items).length} Werten.`);
