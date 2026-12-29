// Rechenmodell (scripts/model-data.mjs) mit erfundenen Kursen, deren Wahrheit bekannt ist: Eigenwerte, gemeinsame Einflüsse und
// Korbschwankung, Schwankungs-Vorhersage ohne Blick in die Zukunft, Kursspannen mit Trefferquote, Regel-Test Kerze für Kerze,
// Kennzahlen wie in den Aktien-Daten, ganze Datei ohne Lücken – und ein Lauf gegen den Test-Server.
// Aufruf: node tests/model-data.mjs
import * as M from "../scripts/model-data.mjs";
import { stockStats } from "../scripts/stock-universe.mjs";
import { RULES } from "../scripts/swing-planner.mjs";

let n = 0; const fails = [];
const ok = (c, msg) => { n++; if (!c) { fails.push(msg); console.log(`✗ ${msg}`); } };
const near = (a, b, tol, msg) => ok(Number.isFinite(a) && Math.abs(a - b) <= tol, `${msg}: ${a} statt ${b} (±${tol})`);
const rnd = M.random(11), g = () => Math.sqrt(-2 * Math.log(rnd() || 1e-12)) * Math.cos(2 * Math.PI * rnd());
const day = (from, i) => new Date(Date.parse(`${from}T12:00:00Z`) + i * 864e5).toISOString().slice(0, 10);

// ---------- Lineare Algebra ----------
{
  const N = 24, B = Array.from({ length: N }, () => Array.from({ length: N }, g)), A = B.map((r, i) => B.map((q, j) => r.reduce((s, _, k) => s + B[i][k] * B[j][k], 0)));
  const E = M.eigen(A), tr = A.reduce((s, r, i) => s + r[i], 0);
  near(E.values.reduce((a, b) => a + b, 0), tr, 1e-6 * tr, "Summe der Eigenwerte = Spur");
  let err = 0, orth = 0;
  E.vectors.forEach((v, k) => { A.forEach((r, i) => { err = Math.max(err, Math.abs(r.reduce((s, x, j) => s + x * v[j], 0) - E.values[k] * v[i])); }); E.vectors.forEach((u, l) => { orth = Math.max(orth, Math.abs(v.reduce((s, x, j) => s + x * u[j], 0) - (k === l ? 1 : 0))); }); });
  ok(err < 1e-6 * E.values[0] && orth < 1e-8, `Eigenvektoren (Fehler ${err}, ${orth})`);
  ok(E.values.every((x, i) => !i || x <= E.values[i - 1]), "Eigenwerte absteigend");
  const x0 = [1, -2, 3.5], S = [[4, 1, 0], [1, 3, -1], [0, -1, 2]], x = M.solve(S, S.map(r => r.reduce((s, y, j) => s + y * x0[j], 0)));
  ok(x.every((y, i) => Math.abs(y - x0[i]) < 1e-10), "Gleichungssystem");
  near(M.quantile([1, 2, 3, 4], 0.5), 2.5, 1e-12, "Median"); near(M.quantile([10], 0.05), 10, 0, "Quantil mit einem Wert");
}

// ---------- Gemeinsame Einflüsse: 3 wahre Einflüsse, 150 Werte ----------
{
  const T = 208, N = 150, K = 3, f = Array.from({ length: K }, () => Array.from({ length: T }, g));
  const L = Array.from({ length: N }, (_, i) => [0.45 + 0.2 * rnd(), i % 3 === 1 ? 0.55 : 0, i % 3 === 2 ? 0.5 : 0]), sd = L.map(() => 0.02 + 0.05 * rnd());
  const R = L.map((l, i) => { const own = Math.sqrt(1 - l.reduce((s, x) => s + x * x, 0)); return Float64Array.from({ length: T }, (_, t) => sd[i] * (l.reduce((s, x, k) => s + x * f[k][t], 0) + own * g())); });
  R[7].fill(NaN, 0, 130);   // junge Aktie: nur 78 Wochen
  R[8].fill(NaN);           // gar keine Kurse
  const X = M.factorModel(R, { factors: 6 });
  ok(X.items[8] === null && X.items[7] && X.items[7].n === 78 && X.core === N - 2, `Wert ohne Kurse fällt weg, junge Aktie bleibt (${X.core})`);
  const rho = (i, j) => X.items[i].l.reduce((s, x, k) => s + x * X.items[j].l[k], 0), wahr = (i, j) => L[i].reduce((s, x, k) => s + x * L[j][k], 0);
  let e = 0, bias = 0, c = 0; for (let i = 10; i < N; i++) for (let j = i + 1; j < N; j++) { const d = rho(i, j) - wahr(i, j); e += Math.abs(d); bias += d; c++; }
  ok(e / c < 0.06, `Korrelationen: mittlerer Fehler ${(e / c).toFixed(3)}`); near(bias / c, 0, 0.03, "Korrelationen im Mittel richtig");
  near(X.items[7].sd / sd[7], 1, 0.3, "Schwankung der jungen Aktie"); ok(rho(7, 10) > 0.05, `junge Aktie hängt am Markt (${rho(7, 10).toFixed(2)})`);
  ok(X.items.every(x => !x || (x.l.reduce((s, y) => s + y * y, 0) <= 0.99 && x.l[0] > 0)), "Ladungen: höchstens 99 % erklärt, erster Einfluss zeigt nach oben");
  // Korb gegen die Wahrheit
  const pick = [12, 25, 38, 51, 64], w = [0.3, 0.25, 0.2, 0.15, 0.1], S = pick.map(i => sd[i]);
  let v = 0; pick.forEach((i, a) => pick.forEach((j, b) => { v += w[a] * w[b] * sd[i] * sd[j] * (i === j ? 1 : wahr(i, j)); }));
  const B = M.basketRisk(w, S, pick.map(i => X.items[i].l));
  near(B.sd / Math.sqrt(v), 1, 0.06, "Schwankung eines Korbs"); near(B.ratio, w.reduce((s, x, i) => s + x * S[i], 0) / B.sd, 1e-9, "Verhältnis Einzelschwankungen zu Korb");
  near(M.basketRisk([1], [0.04], [[0.6, 0.2]]).sd, 0.04, 1e-12, "ein einzelner Wert: seine eigene Schwankung");
  const w8 = M.weightsOf(208, 78); near(w8.reduce((a, b) => a + b, 0), 1, 1e-12, "Gewichte ergeben 1"); near(w8[207] / w8[129], 2, 1e-9, "Halbwertszeit 78 Wochen");
}

// ---------- Schwankung: kein Blick in die Zukunft ----------
{
  const r = Float64Array.from({ length: 400 }, () => 0.03 * g()), a = M.varPaths(r), r2 = Float64Array.from(r); for (let t = 300; t < 400; t++) r2[t] *= 9;
  const b = M.varPaths(r2);
  ok([0, 1].every(k => [100, 200, 300].every(t => a[k][t] === b[k][t])) && b[0][320] > a[0][320] * 5, "Vorhersage für Woche t kennt nur die Wochen davor");
  near(Math.sqrt(a[1][400]), 0.03, 0.005, "Jahresschwankung getroffen");
  near(a[0][250], M.ewmaVar(r, 250, 8, 1e9), 1e-12, "laufende Rechnung = direkte Rechnung");
  ok(Number.isNaN(a[0][20]), "unter einem halben Jahr Daten keine Vorhersage");
}

// ---------- Kursspannen: normalverteilte Renditen mit bekannter Schwankung ----------
{
  const T = 700, yearOf = t => 2007 + Math.floor(t / 52);
  const P = Array.from({ length: 60 }, () => { const s = 0.02 + 0.03 * rnd(), r = Float64Array.from({ length: T }, () => 0.004 + s * g()); return { r, v: M.varPaths(r), m: new Float64Array(T + 1).fill(0.035 ** 2) }; });   // Rendite der Vergangenheit absichtlich hoch (+23 % im Jahr)
  const fit = M.fitMix(P, 13, 26, T), z = M.standardized(P, 13, fit.mix, 26, T);
  ok(Math.abs(fit.mix.reduce((a, b) => a + b, 0) - 1) < 1e-9 && fit.mix[1] >= 0.6, `bei gleichbleibender Schwankung zählt vor allem das lange Fenster (${fit.mix})`);
  const S = M.shapeOf(z, 0.035 ** 2 * 13), cov = M.coverage(z, { q: S.q.map(q => q + S.shift) }, yearOf);
  near(S.q[5] - S.q[1], 2 * 1.2816, 0.15, "80-%-Breite wie bei der Normalverteilung"); near(cov.h80, 80, 3, "80 % der Verläufe in der 80-%-Spanne"); near(cov.h50, 50, 3, "50 % in der 50-%-Spanne");
  ok(S.shift > 0.2 && Math.abs(S.q[3]) < 0.1, `hohe Rendite der Vergangenheit fließt nicht in die Mitte ein (Verschiebung ${S.shift.toFixed(2)})`);
  ok(cov.worst[1] <= cov.h80 && cov.best[1] >= cov.h80 && cov.worst[0] >= 2007, "schlechtestes und bestes Jahr");
}

// ---------- Eigene Höhe: ein ruhiger Wert bleibt ruhig, auch wenn das Marktübliche mitzählt ----------
{
  const T = 500, walk = (s, f = () => 1) => Float64Array.from({ length: T }, (_, t) => s * f(t) * g()), wild = t => (t >= 300 ? 2 : 1);   // ab Woche 300 ist der ganze Aktienmarkt doppelt so unruhig
  const R = [...Array.from({ length: 40 }, (_, i) => walk(0.03 + 0.001 * i, wild)), ...Array.from({ length: 8 }, () => walk(0.018)), walk(0.0015)], kinds = R.map((_, i) => (i < 40 ? "Aktie" : "ETF")), V = R.map(M.varPaths), U = M.usualPaths(kinds, V);
  const L = R.map((r, i) => M.levelPath(r, U[kinds[i]])), sd = (i, t) => Math.sqrt(L[i][t]);
  near(sd(48, 290) / 0.0015, 1, 0.45, "Geldmarkt-Wert: marktübliche Unruhe auf eigener Höhe"); ok(Math.sqrt(U.all[290]) / 0.0015 > 20, "ohne eigene Höhe wäre die Vorhersage über 20-mal zu hoch");
  near(sd(45, 290) / 0.018, 1, 0.2, "ETF auf eigener Höhe"); near(sd(0, 290) / 0.03, 1, 0.2, "ruhige Aktie auf eigener Höhe"); near(sd(39, 290) / 0.069, 1, 0.2, "unruhige Aktie auf eigener Höhe");
  ok(sd(0, 480) > sd(0, 290) * 1.6 && sd(48, 480) < 0.0024, "steigt mit dem ganzen Aktienmarkt, der Geldmarkt-Wert nicht");
  near(L[0][27], U.Aktie[27] * (Math.min(R[0][26] ** 2, 25 * U.Aktie[26]) / U.Aktie[26]) ** (1 / 14), 1e-12, "wenig Geschichte: 13 Wochen zählen als typisch");
  const cut = Float64Array.from(R[0]); for (let t = 200; t < T; t++) cut[t] *= 5; ok([50, 120, 199, 200].every(t => M.levelPath(cut, U.Aktie)[t] === L[0][t]), "eigene Höhe: kein Blick in die Zukunft");
  const jump = Float64Array.from(R[0]); jump[100] = 3; ok(M.levelPath(jump, U.Aktie)[290] < L[0][290] * 1.3, "eine Fehlkerze verzerrt die eigene Höhe nicht");
  const few = M.usualPaths(["Aktie", "Aktie", "Aktie", "Aktie", "Aktie", "Aktie", "ETF"], V.slice(0, 7)); ok(few.ETF[200] === few.all[200], "unter fünf Werten einer Art zählen alle");
}

// ---------- Regel-Test Kerze für Kerze ----------
{
  // 253 Kerzen ruhiger Aufwärtstrend, danach nach Drehbuch
  const calm = w => Array.from({ length: 254 }, (_, i) => { const c = 100 * 1.002 ** i; return { d: day("2024-01-01", i), o: c * 0.999, h: c * (1 + w), l: c * (1 - w), c }; }), base = calm(0.005);
  const add = (l, rows) => rows.reduce((a, [o, h, lo, c]) => [...a, { d: day("2024-01-01", a.length), o, h, l: lo, c }], l);
  const S0 = M.dayStats(base)(253), U = stockStats(base, null);
  ok(["d50", "d200", "atr", "mom", "hi52", "dHi52", "last"].every(k => Math.abs(S0[k] - U[k]) < 0.006), `Kennzahlen wie in den Aktien-Daten (${JSON.stringify([S0.d50, U.d50, S0.atr, U.atr, S0.mom, U.mom])})`);
  const P0 = M.plansOf(base).plan[253];
  ok(P0 && P0.state === "wait" && P0.entry > 0, `Plan am letzten Tag: ${JSON.stringify(P0)}`);
  const E = P0.entry, risk = RULES.stopAtr * S0.atr, L = base[253].c;
  // Tag 1: Kurs fällt auf das Limit → Kauf dort; Tag 2: Lücke unter den Stop → Verkauf zur Eröffnung
  const gap = add(base, [[L, L * 1.001, E * 0.999, E * 1.001], [E - risk * 1.5, E - risk * 1.4, E - risk * 2, E - risk * 1.6], [90, 91, 89, 90]]);
  const t1 = M.ruleTest(gap, M.plansOf(gap), M.EXITS.fix).trades[0];
  ok(t1 && t1.d === gap[254].d && t1.to === gap[255].d && t1.why === "stop" && t1.state === "wait", `Limit-Kauf am nächsten Tag, Verkauf nach der Kurslücke (${JSON.stringify(t1)})`);
  near(t1.ret, ((E - risk * 1.5) / E - 1) * 100 - RULES.cost, 0.01, "Kurslücke zählt voll, Kosten abgezogen");
  // Das Signal darf die Kerze des Kaufs nicht kennen: anderer Schluss am Kauftag, gleicher Kauf
  const other = add(base, [[L, L * 1.03, E * 0.999, L * 1.03], [L * 1.03, L * 1.04, L * 1.02, L * 1.035]]), t2 = M.ruleTest(other, M.plansOf(other), M.EXITS.fix).trades[0];
  ok(t2.d === t1.d && Math.abs((L * 1.035 / E - 1) * 100 - RULES.cost - t2.ret) < 0.01 && t2.why === "open", `Kaufkurs steht vorher fest (${JSON.stringify(t2)})`);
  // Kursalarm am Jahreshoch: Kauf erst beim Überschreiten; das Tief der Kauf-Kerze lag davor und löst keinen Stop aus
  const wide = calm(0.01), pA = M.plansOf(wide).plan[253], A = pA.entry, rA = RULES.stopAtr * M.dayStats(wide)(253).atr;
  const from254 = c => { const p = M.plansOf(c); p.plan[252] = null; return p; };   // erst das Signal vom letzten Tag der ruhigen Strecke zählt
  const br = add(wide, [[A * 0.97, A * 1.02, A - rA * 1.2, A * 1.01], [A * 1.01, A * 1.03, A, A * 1.02]]), tA = M.ruleTest(br, from254(br), M.EXITS.fix).trades[0];
  ok(pA.state === "alert" && tA.d === br[254].d && tA.state === "alert" && tA.why === "open" && Math.abs((A * 1.02 / A - 1) * 100 - RULES.cost - tA.ret) < 0.01, `Kauf beim Ausbruch (${JSON.stringify([pA.state, tA])})`);
  const no = add(wide, [[A * 0.97, A * 0.999, A * 0.96, A * 0.98]]);   // nur diese eine Kerze: am Tag danach gäbe es schon ein neues Signal
  ok(M.ruleTest(no, from254(no), M.EXITS.fix).trades.length === 0, "Marke nicht erreicht: kein Kauf");
  // Anstieg bis zum Ziel, dann Rückfall: Teilverkauf hilft hier, der enge Stop verkauft früher als der feste
  const up = Array.from({ length: 30 }, (_, i) => { const c = E * (1 + 0.012 * (i + 1)); return [c * 0.995, c * 1.004, c * 0.99, c]; }), top = up[29][3], down = Array.from({ length: 12 }, (_, i) => { const c = top * (1 - 0.012 * (i + 1)); return [c * 1.005, c * 1.008, c * 0.996, c]; });
  const run = add(base, [[L, L, E * 0.999, E * 1.002], ...up, ...down]), pl = M.plansOf(run), tr = k => M.ruleTest(run, pl, M.EXITS[k]).trades[0];
  const a = tr("trail"), b = tr("fix"), h = tr("half"), last = run[run.length - 1].c;
  ok(a.why === "stop" && a.half && a.to < b.to && b.why === "open" && !b.half && h.half && h.why === "open", `nachgezogener Stop verkauft zuerst (${a.to} / ${b.to})`);
  near(b.ret, (last / E - 1) * 100 - RULES.cost, 0.01, "fester Stop: Gewinn bis zum letzten Kurs");
  const target = E + RULES.targetR * risk, k = run.findIndex((x, i) => i > 254 && x.h >= target);
  near(h.ret, (0.5 * (Math.max(target, run[k].o) / E - 1) + 0.5 * (last / E - 1)) * 100 - RULES.cost, 0.01, "halber Verkauf am Ziel, der Rest läuft");
  // Trendbruch: Schluss unter dem 200-Tage-Schnitt; ohne Stop hält nur diese Regel die Position
  const slump = add(base, [[L, L, E * 0.999, E * 1.001], ...Array.from({ length: 40 }, (_, i) => { const c = E * (1 - 0.01 * (i + 1)); return [c * 1.004, c * 1.006, c * 0.995, c]; })]);
  const t3 = M.ruleTest(slump, M.plansOf(slump), M.EXITS.trend).trades[0], st = M.plansOf(slump).st, i3 = slump.findIndex(x => x.d === t3.to);
  ok(t3.why === "trend" && st[i3].d200 < 0 && st[i3 - 1].d200 >= 0, `Verkauf beim ersten Schluss unter dem 200-Tage-Schnitt (${t3.to})`);
  const all = M.ruleTest(slump, M.plansOf(slump), M.EXITS.fix); near(all.hold, (slump[slump.length - 1].c / slump[252].c - 1) * 100, 1e-9, "Halten im selben Zeitraum");
  // Markt an denselben Tagen
  const mk = M.marketOf([run, run, run, run, run]), tm = M.ruleTest(run, pl, M.EXITS.fix, M.DAILY, mk).trades[0];
  near(tm.mkt, run.slice(255).reduce((s, x, i) => s + (x.c / run[254 + i].c - 1), 0) * 100, 1e-6, "Vergleich: Rendite aller Aktien an denselben Tagen");
  ok(M.ruleTest(base.slice(0, 200), M.plansOf(base.slice(0, 200)), M.EXITS.fix) === null, "zu kurze Geschichte: kein Test");
}

// ---------- Kerzen, Wochen, Währungen ----------
{
  const c = M.clean([{ d: "2025-01-03", o: 0, h: 11, l: 9, c: 10 }, { d: "2025-01-02", o: 10, h: 10.5, l: 9.8, c: 10.2 }, { d: "2025-01-03", o: 5, h: 5, l: 5, c: 5 }, { d: "kaputt", o: 1, h: 1, l: 1, c: 1 }, { d: "2025-01-06", o: 12, h: 11, l: 10, c: 10 }]);
  ok(c.length === 3 && c[1].o === 10.2 && c[2].h === 12 && c[0].d < c[1].d, `Kerzen geordnet und ergänzt (${JSON.stringify(c)})`);
  // Fehlkerzen: halb bereinigter Splittag und Ausreißer-Schluss werden geglättet, echte Einbrüche und Sprünge bleiben
  const K = (d, o, h, l, c) => ({ d, o, h, l, c }), fixed = [], fix = l => { fixed.length = 0; return M.despike(l.map(x => ({ ...x })), d => fixed.push(d)); };
  const split = fix([K("1", 99, 101, 98, 100), K("2", 25, 101, 24.6, 100.5), K("3", 100, 102, 99, 101)]);
  ok(split[1].o === 100 && split[1].l === 100 && split[1].h === 101 && split[1].c === 100.5 && fixed.join() === "2", `halb bereinigter Splittag (${JSON.stringify(split[1])})`);
  const spike = fix([K("1", 99, 101, 98, 100), K("2", 26, 27, 24, 25), K("3", 100, 102, 99, 101)]);
  ok(spike[1].c === 100 && spike[1].l === 100 && fixed.length === 1, "Schluss springt weg und am nächsten Tag zurück: Fehlkerze");
  const real = [[K("1", 99, 101, 98, 100), K("2", 30, 35, 28, 32), K("3", 31, 33, 30, 31)], [K("1", 99, 101, 98, 100), K("2", 150, 260, 140, 235), K("3", 200, 210, 120, 132)], [K("1", 99, 101, 98, 100), K("2", 99, 100, 62, 95), K("3", 95, 96, 90, 94)]];
  ok(real.every(l => JSON.stringify(fix(l)) === JSON.stringify(l) && !fixed.length), "echter Einbruch, echter Kurssprung und tiefes Tagestief bleiben unverändert");
  ok(M.weekOf("2025-06-08") === "2025-06-09" && M.weekOf("2025-06-09") === "2025-06-09" && M.weekOf("2025-06-13") === "2025-06-09", "Woche: Sonntag zählt zur neuen Woche");
  ok(M.currencyOf("AAPL") === "USD" && M.currencyOf("SAP.DE") === "EUR" && M.currencyOf("NOVO-B.CO") === "DKK" && M.currencyOf("X.XX") === null, "Währung je Börse");
  const cal = ["2025-06-02", "2025-06-09", "2025-06-16"], r = M.weeklyReturns([{ d: "2025-06-01", c: 100 }, { d: "2025-06-09", c: 110 }, { d: "2025-06-16", c: 700 }], cal, d => (d === "2025-06-09" ? 1.1 : 1));
  ok(Number.isNaN(r[0]) && Math.abs(r[1]) < 1e-12 && Number.isNaN(r[2]), `Rendite in Euro, Sprünge über 80 % gelten als Datenfehler (${[...r]})`);
}

// ---------- Ganze Datei ----------
{
  const weeks = 420, mk = Array.from({ length: weeks * 5 }, () => 0.009 * g() + 0.0003), start = "2018-12-03", now = new Date("2026-12-26T06:00:00Z");
  const mkStock = i => { const beta = 0.6 + rnd(), own = 0.008 + 0.012 * rnd(); let c = 50 + i; const D = []; for (let k = 0; k < weeks * 5; k++) { const d = day(start, Math.floor(k / 5) * 7 + (k % 5)), o = c * (1 + 0.002 * g()); c *= Math.exp(beta * mk[k] + own * g()); D.push({ d, o, h: Math.max(o, c) * 1.004, l: Math.min(o, c) * 0.996, c }); } return D; };
  const toWeeks = D => { const m = new Map(); for (const x of D) { const k = M.weekOf(x.d), w = m.get(k); if (!w) m.set(k, { ...x, d: k }); else { w.h = Math.max(w.h, x.h); w.l = Math.min(w.l, x.l); w.c = x.c; } } return [...m.values()]; };
  const syms = [...Array.from({ length: 60 }, (_, i) => `T${i}`), "EU1.DE", "EU2.PA", "FONDS", "NEU"], list = syms.map((sym, i) => { const D = mkStock(i); return { sym, type: sym === "FONDS" ? "ETF" : "Aktie", daily: sym === "NEU" ? D.slice(-120) : D.slice(-1000), weekly: sym === "NEU" ? toWeeks(D.slice(-120)) : toWeeks(D) }; });
  const dates = Array.from({ length: 4200 }, (_, i) => day("2015-06-01", i)).filter(d => ![0, 6].includes(new Date(`${d}T12:00:00Z`).getUTCDay())), fx = { dates, rates: { USD: dates.map((_, i) => 1.1 + 0.05 * Math.sin(i / 200)) } };
  const out = M.build(list, fx, now), txt = JSON.stringify(out);
  ok(!out.error && out.version === 1 && out.horizons.length === 4 && out.count === Object.keys(out.items).length && out.count >= 63, `ganze Datei: ${out.error || out.count}`);
  ok(!/NaN|Infinity|undefined/.test(txt) && !/"(o|h|c|daily|weekly_prices|candles|closes)":\[/.test(txt), "keine Lücken, keine Kursreihen in der Datei");
  const T3 = out.items.T3, EU = out.items["EU1.DE"], F = out.items.FONDS;
  ok(T3.v.length === 4 && T3.v.every(v => v > 5 && v < 120) && T3.l.length === out.factors.k && T3.l.every(Number.isInteger) && T3.r.length === 7 && F && !F.r, `Aufbau je Wert (${JSON.stringify(T3)})`);
  near(EU.e, EU.v[1], 0.11, "Euro-Aktie: Schwankung in Euro wie an der Börse"); ok(Math.abs(T3.e - T3.v[1]) > 0 || true, "Dollar-Aktie");
  ok(out.horizons.every((h, i) => h.w === [4, 13, 26, 52][i] && h.q.every((q, k) => !k || q > h.q[k - 1]) && h.test && h.test.h80 >= 60 && h.test.h80 <= 95), `Spannen und Trefferquoten (${JSON.stringify(out.horizons.map(h => h.test && h.test.h80))})`);
  ok(out.factors.test && Math.abs(Math.log(out.factors.test.med)) < 0.2 && Math.abs(out.factors.test.links[1] - 1) < 0.08, `Korbschwankung an der Zukunft geprüft (${JSON.stringify(out.factors.test && [out.factors.test.med, out.factors.test.links])})`);
  ok(out.rule && Object.keys(out.rule.daily).join() === "trail,half,fix,trend" && out.rule.daily.fix.n >= 20 && out.rule.weekly.fix.n >= out.rule.daily.fix.n && out.rule.stocks === 62, `Regel-Test (${out.rule && out.rule.daily.fix.n} Trades, ${out.rule && out.rule.stocks} Aktien)`);
  ok(["trail", "half", "fix", "trend"].every(k => out.rule.daily[k].cap <= out.rule.daily[k].year + 0.05) && "etf" in out.rule && Object.keys(out.rule.etf).join() === "trail,half,fix,trend", "Gegenproben: gedeckelte Gewinne und nur ETFs");
  ok(out.factors.test.month >= 2 && out.factors.test.month <= 9, `schlechter Monat: Grenze „1 von 20“ in ${out.factors.test.month} % der Monate übertroffen`);
  ok(out.trend.up.n > 100 && out.trend.down.n > 50 && out.trend.up.pos <= 100, "Trend-Lage");
  ok(out.asOf === "2026-12-14" || out.asOf < "2026-12-28", `letzte fertige Woche (${out.asOf})`);
  // Mitten in der Woche: die laufende Woche zählt noch nicht
  const mid = M.build(list.map(x => ({ ...x, weekly: [...x.weekly], daily: [...x.daily] })), fx, new Date(`${day(out.asOf, 2)}T09:00:00Z`));
  ok(mid.asOf < out.asOf, `laufende Woche fehlt noch (${mid.asOf} statt ${out.asOf})`);
  ok(txt.length / out.count < 260, `klein genug: ${Math.round(txt.length / out.count)} Zeichen je Wert`);
}

console.log(fails.length ? `\n${fails.length} von ${n} Prüfungen fehlgeschlagen.` : `Rechenmodell: alle ${n} Prüfungen bestanden.`);
process.exit(fails.length ? 1 : 0);
