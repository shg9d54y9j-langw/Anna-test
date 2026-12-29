// Rechenmodell für Risiko, Kursspannen und Regel-Test (GitHub Actions, einmal pro Woche): model.json auf dem Zweig model-data.
// Grundlage: bis zu 1.000 Tages- und 1.000 Wochenkerzen je Wert der Aktien-Daten (rund 4 und 19 Jahre) und die EZB-Kurse.
// Veröffentlicht werden nur abgeleitete Zahlen, keine Kursreihen.
//
//  1. Zusammenhänge (Depot-Risiko): Wochenrenditen in Euro der letzten 4 Jahre, jüngere zählen mehr. Aus allen Werten werden die
//     gemeinsamen Einflüsse geschätzt (Hauptkomponenten, Connor & Korajczyk 1986) – je Wert bleiben ein paar Ladungen und ein
//     eigener Rest. So passt die Korrelation von über 1.000 Werten in eine kleine Datei, und Zufall in einzelnen Paaren schlägt
//     nicht durch (Problem der reinen Stichproben-Kovarianz: Ledoit & Wolf 2004).
//  2. Schwankung: Mischung aus letzten Wochen, letztem Jahr und dem Marktüblichen – Schwankung kehrt langsam zum Mittel zurück
//     (Corsi 2009). Das Marktübliche zählt auf der eigenen Höhe des Werts, sonst bekäme ein Geldmarkt-ETF die Unruhe einer Aktie.
//     Die Gewichte wählt das Programm dort, wo die Vorhersage am besten war.
//  3. Kursspannen für 1, 3, 6 und 12 Monate: Wie weit liefen Kurse früher, gemessen an der vorhergesagten Schwankung? Die Lage der
//     Mitte kommt nicht aus der Vergangenheit (heutige Lieblingsaktien sehen im Rückblick zu gut aus), sondern aus einer festen,
//     vorsichtigen Annahme: 6 % Rendite im Jahr. Geprüft an Jahren, die bei der Eichung nicht dabei waren.
//  4. Regel-Test: dieselben Kaufregeln wie im Einstiegsplan (scripts/swing-planner.mjs) auf rund 3 Jahre Tageskerzen angewandt,
//     Kauf erst am nächsten Tag, mit Kosten – im Vergleich zum einfachen Halten derselben Aktie.
//  5. Trend-Lage seit etwa 2007: Wie ging es in den 3 Monaten danach weiter, wenn ein Kurs über bzw. unter dem 200-Tage-Schnitt lag?
//
// Ehrliche Grenze, die in der App steht: Getestet wird mit den Aktien, die heute in der App stehen. Die meisten Pleiten fehlen darin.
// Aufruf: STOCKS_IN=stocks.json FX_CSV=eurofxref-hist.csv MODEL_OUT=model.json node scripts/model-data.mjs (Schlüssel ETORO_API_KEY, ETORO_USER_KEY)
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { field, findArray, num, log, warn, fail, hasKeys, call } from "./etoro.mjs";
import { allInstruments, typeIndex, instrumentTypes, suffixOf } from "./stock-universe.mjs";
import { RULES, setupFor } from "./swing-planner.mjs";
import { parse as parseFx, rateOn } from "./fx-data.mjs";

export const MODEL = {
  weeks: 208, half: 78, factors: 10, minWeeks: 52,          // Zusammenhänge: 4 Jahre, Halbwertszeit 1,5 Jahre, 10 Einflüsse, mindestens 1 Jahr Daten
  horizons: [4, 13, 26, 52],                                // Wochen: 1, 3, 6 und 12 Monate
  quants: [0.05, 0.1, 0.25, 0.5, 0.75, 0.9, 0.95],
  levelPrior: 13, levelCap: 25,                             // eigene Höhe: erstes Vierteljahr zählt als typisch, eine Woche höchstens wie das Fünffache der üblichen Schwankung
  drift: 0.06,                                              // angenommene mittlere Rendite pro Jahr
  daily: 1000, weekly: 1000,
};
export const USED = "fix";                                  // Verkaufsregel, die der Einstiegsplan empfiehlt
const W = 52;                                               // Wochen im Jahr
const SQ = Math.sqrt;
const mean = a => { let s = 0; for (const x of a) s += x; return a.length ? s / a.length : NaN; };
const r0 = x => (Number.isFinite(x) ? Math.round(x) : null);
const r1 = x => (Number.isFinite(x) ? Math.round(x * 10) / 10 : null);
const r2 = x => (Number.isFinite(x) ? Math.round(x * 100) / 100 : null);
const r3 = x => (Number.isFinite(x) ? Math.round(x * 1000) / 1000 : null);
/** Quantil aus sortierten Werten (linear zwischen den Nachbarn). */
export const quantile = (s, q) => { if (!s.length) return NaN; const p = (s.length - 1) * q, i = Math.floor(p), f = p - i; return i + 1 < s.length ? s[i] * (1 - f) + s[i + 1] * f : s[i]; };
/** Reproduzierbarer Zufall (mulberry32). */
export const random = seed => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ---------- Lineare Algebra ----------
/** Eigenwerte und Eigenvektoren einer symmetrischen Matrix (Jacobi), größte zuerst. A: Array aus Zeilen. */
export function eigen(A) {
  const n = A.length, a = A.map(r => Float64Array.from(r)), v = Array.from({ length: n }, (_, i) => { const r = new Float64Array(n); r[i] = 1; return r; });
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0, dia = 0;
    for (let i = 0; i < n; i++) { dia += a[i][i] * a[i][i]; for (let j = i + 1; j < n; j++) off += a[i][j] * a[i][j]; }
    if (off <= 1e-20 * (dia || 1)) break;
    for (let p = 0; p < n - 1; p++) for (let q = p + 1; q < n; q++) {
      const apq = a[p][q];
      if (Math.abs(apq) < 1e-300) continue;
      const th = (a[q][q] - a[p][p]) / (2 * apq), t = Math.sign(th || 1) / (Math.abs(th) + SQ(th * th + 1)), c = 1 / SQ(t * t + 1), s = t * c;
      const rp = a[p], rq = a[q];
      for (let k = 0; k < n; k++) { const x = rp[k], y = rq[k]; rp[k] = c * x - s * y; rq[k] = s * x + c * y; }
      for (let k = 0; k < n; k++) { const r = a[k], x = r[p], y = r[q]; r[p] = c * x - s * y; r[q] = s * x + c * y; }
      const vp = v[p], vq = v[q];
      for (let k = 0; k < n; k++) { const x = vp[k], y = vq[k]; vp[k] = c * x - s * y; vq[k] = s * x + c * y; }
    }
  }
  const order = [...Array(n).keys()].sort((i, j) => a[j][j] - a[i][i]);
  return { values: order.map(i => a[i][i]), vectors: order.map(i => v[i]) };
}
/** Lineares Gleichungssystem (kleine Matrizen, mit Zeilentausch). */
export function solve(A, b) {
  const n = b.length, m = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(m[r][i]) > Math.abs(m[p][i])) p = r;
    [m[i], m[p]] = [m[p], m[i]];
    if (Math.abs(m[i][i]) < 1e-14) return null;
    for (let r = i + 1; r < n; r++) { const f = m[r][i] / m[i][i]; if (f) for (let k = i; k <= n; k++) m[r][k] -= f * m[i][k]; }
  }
  const x = new Array(n);
  for (let i = n - 1; i >= 0; i--) { let s = m[i][n]; for (let k = i + 1; k < n; k++) s -= m[i][k] * x[k]; x[i] = s / m[i][i]; }
  return x;
}

// ---------- 1. Gemeinsame Einflüsse ----------
export function weightsOf(T, half) { const w = Float64Array.from({ length: T }, (_, t) => 0.5 ** ((T - 1 - t) / half)); let s = 0; for (const x of w) s += x; return w.map(x => x / s); }
/**
 * Statistisches Faktormodell. R: je Wert eine Reihe mit T Wochenrenditen (NaN = fehlt). Ergebnis je Wert: l = Ladungen auf die
 * Einflüsse in Einheiten der eigenen Schwankung (Korrelation zweier Werte = Summe l_i·l_j), sd = Schwankung je Woche, n = Wochen.
 * Der Anteil, den K Einflüsse allein durch Zufall erklären, wird herausgerechnet.
 */
export function factorModel(R, { half = MODEL.half, factors = MODEL.factors, minWeeks = MODEL.minWeeks } = {}) {
  const N = R.length, T = N ? R[0].length : 0, w = weightsOf(T, half);
  const st = R.map(r => {
    let sw = 0, m = 0, n = 0; for (let t = 0; t < T; t++) if (r[t] === r[t]) { sw += w[t]; m += w[t] * r[t]; n++; }
    if (n < Math.min(minWeeks, T)) return null;
    m /= sw; let v = 0; for (let t = 0; t < T; t++) if (r[t] === r[t]) v += w[t] * (r[t] - m) ** 2;
    return { m, sd: SQ(v / sw), n, sw };
  });
  const core = []; for (let i = 0; i < N; i++) if (st[i] && st[i].sd > 1e-6 && st[i].n >= T * 0.97) core.push(i);
  const K = Math.max(1, Math.min(factors, Math.floor(core.length / 3), Math.floor(T / 6)));
  // Gram-Matrix über die Wochen: so groß wie der Zeitraum, egal wie viele Werte
  const G = Array.from({ length: T }, () => new Float64Array(T)), sq = w.map(SQ);
  for (const i of core) {
    const r = R[i], s = st[i], z = new Float64Array(T);
    // Ausreißer (Übernahme, Zulassung) auf 6 Schwankungen begrenzen, damit ein einzelner Tag keinen Einfluss erfindet
    for (let t = 0; t < T; t++) z[t] = r[t] === r[t] ? Math.max(-6, Math.min(6, (r[t] - s.m) / s.sd)) * sq[t] : 0;
    for (let a = 0; a < T; a++) { const za = z[a], g = G[a]; if (za) for (let b = a; b < T; b++) g[b] += za * z[b]; }
  }
  for (let a = 0; a < T; a++) for (let b = a; b < T; b++) { G[a][b] /= core.length || 1; G[b][a] = G[a][b]; }
  const E = eigen(G), F = E.vectors.slice(0, K).map(v => Float64Array.from(v, (x, t) => x / sq[t]));   // Einflüsse mit gewichteter Varianz 1
  const teff = 1 / w.reduce((s, x) => s + x * x, 0), noise = 1 / teff;                                    // so viel „erklärt“ Zufall je Einfluss
  // Vorwissen für Werte mit kurzer Geschichte: die mittlere Ladung aller Werte
  const prior = new Array(K).fill(0);
  const load = (i, prev) => {
    const r = R[i], s = st[i];
    if (s.n >= T * 0.97) return F.map(f => { let x = 0; for (let t = 0; t < T; t++) if (r[t] === r[t]) x += w[t] * (r[t] - s.m) * f[t]; return x / s.sw / s.sd; });
    const A = F.map((f, a) => F.map((g, b) => { let x = a === b ? 12 * noise : 0; for (let t = 0; t < T; t++) if (r[t] === r[t]) x += w[t] / s.sw * f[t] * g[t]; return x; }));
    const b = F.map((f, a) => { let x = 12 * noise * prev[a]; for (let t = 0; t < T; t++) if (r[t] === r[t]) x += w[t] / s.sw * (r[t] - s.m) / s.sd * f[t]; return x; });
    return solve(A, b) || prev;
  };
  const out = new Array(N).fill(null);
  for (const i of core) { const l = load(i, prior); l.forEach((x, k) => { prior[k] += x / core.length; }); out[i] = l; }
  for (let i = 0; i < N; i++) if (st[i] && st[i].sd > 1e-6 && !out[i]) out[i] = load(i, prior);
  // Vorzeichen: Jeder Einfluss zeigt in die Richtung, in die die meisten Werte gehen (der erste ist damit „der Markt steigt“)
  for (let k = 0; k < K; k++) { let s = 0; for (const i of core) s += out[i][k]; if (s < 0) { for (const l of out) if (l) l[k] = -l[k]; F[k] = F[k].map(x => -x); } }
  const items = out.map((l, i) => {
    if (!l) return null;
    // Zufallsanteil abziehen: jede Ladung zum Quadrat ist im Mittel um (1−h)/T_eff zu groß
    const h0 = l.reduce((s, x) => s + x * x, 0), eN = Math.max(0, 1 - h0) * noise / Math.max(0.05, 1 - K * noise);
    const adj = l.map(x => (x * x > eN ? Math.sign(x) * SQ(x * x - eN) : 0));
    let h = adj.reduce((s, x) => s + x * x, 0);
    if (h > 0.985) { const f = SQ(0.985 / h); for (let k = 0; k < K; k++) adj[k] *= f; h = 0.985; }
    return { l: adj, h, sd: st[i].sd, m: st[i].m, n: st[i].n };
  });
  const tot = E.values.reduce((s, x) => s + Math.max(0, x), 0) || 1;
  return { items, F, K, T, teff, core: core.length, explained: E.values.slice(0, K).map(x => x / tot) };
}
/** Schwankung eines Korbs: weights, sds (gleiche Einheit) und Ladungen → { sd, ratio } (ratio = Summe der Einzelschwankungen ÷ Korb). */
export function basketRisk(w, sds, ls) {
  const K = ls[0].length, S = new Array(K).fill(0);
  let own = 0, sum = 0;
  w.forEach((x, i) => { const e = x * sds[i]; sum += Math.abs(e); let h = 0; for (let k = 0; k < K; k++) { S[k] += e * ls[i][k]; h += ls[i][k] ** 2; } own += e * e * (1 - Math.min(1, h)); });
  const v = S.reduce((s, x) => s + x * x, 0) + own;
  return { sd: SQ(v), ratio: v > 0 ? sum / SQ(v) : 1 };
}
/** Prüfung an der Zukunft: Körbe aus 3–15 zufälligen Werten; Schwankung der nächsten 26 Wochen ÷ vorhergesagte. sdAt: Vorhersage je Wert (Stand Woche end). */
export function checkFactors(R, { every = 26, ahead = 26, window = MODEL.weeks, baskets = 150, seed = 7, q05 = null, sdAt = (i, end) => recentSd(R[i], end), ...o } = {}) {
  const T = R[0].length, rnd = random(seed), ratios = [], byDate = [], naive = [], links = [], mon = [0, 0], muM = Math.log(1 + MODEL.drift) * 4 / W;
  for (let end = T - ahead; end >= Math.min(window, T - ahead); end -= every) {
    const from = Math.max(0, end - window), M = factorModel(R.map(r => r.subarray ? r.subarray(from, end) : r.slice(from, end)), o);
    const ok = M.items.map((m, i) => (m && m.n >= 104 && !hasGap(R[i], end, end + ahead) && sdAt(i, end) > 0 ? i : -1)).filter(i => i >= 0);
    if (ok.length < 30) break;
    const here = [];
    for (let b = 0; b < baskets; b++) {
      const n = 3 + Math.floor(rnd() * 13), pick = []; while (pick.length < n) { const i = ok[Math.floor(rnd() * ok.length)]; if (!pick.includes(i)) pick.push(i); }
      const raw = pick.map(() => 0.3 + rnd()), sum = raw.reduce((s, x) => s + x, 0), w = raw.map(x => x / sum);
      const sds = pick.map(i => sdAt(i, end)), p = basketRisk(w, sds, pick.map(i => M.items[i].l)).sd;
      let v = 0; for (let t = end; t < end + ahead; t++) { let r = 0; pick.forEach((i, j) => { r += w[j] * R[i][t]; }); v += r * r; }
      const real = SQ(v / ahead);
      // „schlechter Monat“ aus der Oberfläche: Wie oft war der Verlust in 4 Wochen größer als die 1-in-20-Grenze?
      if (q05 !== null) for (let t = end; t + 4 <= end + ahead; t += 4) { let r = 0; for (let u = t; u < t + 4; u++) pick.forEach((i, j) => { r += w[j] * R[i][u]; }); mon[1]++; if (r < muM - p * p * 2 + q05 * p * 2) mon[0]++; }
      // nur die Zusammenhänge prüfen: mit den tatsächlichen Einzelschwankungen gerechnet
      links.push(real / basketRisk(w, pick.map(i => { let s = 0; for (let t = end; t < end + ahead; t++) s += R[i][t] ** 2; return SQ(s / ahead); }), pick.map(i => M.items[i].l)).sd);
      here.push(real / p); naive.push(real / w.reduce((s, x, j) => s + x * sds[j], 0));
    }
    ratios.push(...here); byDate.push({ end, med: quantile([...here].sort((a, b) => a - b), 0.5) });
  }
  const s = [...ratios].sort((a, b) => a - b), nv = [...naive].sort((a, b) => a - b), lk = [...links].sort((a, b) => a - b);
  return { n: s.length, med: quantile(s, 0.5), lo: quantile(s, 0.1), hi: quantile(s, 0.9), naive: quantile(nv, 0.5), links: [quantile(lk, 0.1), quantile(lk, 0.5), quantile(lk, 0.9)], month: mon[1] ? mon[0] / mon[1] * 100 : null, byDate };
}
const hasGap = (r, a, b) => { for (let t = a; t < b; t++) if (r[t] !== r[t]) return true; return false; };

// ---------- 2. Schwankung ----------
/** Exponentiell gewichtete Varianz der Wochenrenditen bis vor Woche end (Halbwertszeit in Wochen). */
export function ewmaVar(r, end, half, max = 260) {
  let s = 0, sw = 0, n = 0;
  for (let t = end - 1, k = 0; t >= 0 && k < max; t--, k++) if (r[t] === r[t]) { const w = 0.5 ** (k / half); s += w * r[t] * r[t]; sw += w; n++; }
  return n >= 26 ? s / sw : NaN;
}
const recentSd = (r, end) => { const a = ewmaVar(r, end, 8), b = ewmaVar(r, end, 52); return SQ(0.4 * a + 0.6 * b); };
export const SPEEDS = [8, 52];
/** Bausteine der Vorhersage für alle Wochen auf einmal: [8 Wochen, 52 Wochen] je Woche t (Stand vor Woche t). */
export function varPaths(r) {
  const T = r.length, out = SPEEDS.map(() => new Float64Array(T + 1).fill(NaN));
  SPEEDS.forEach((half, j) => {
    const d = 0.5 ** (1 / half); let s = 0, sw = 0, n = 0;
    for (let t = 0; t <= T; t++) { if (n >= 26) out[j][t] = s / sw; if (t < T) { s *= d; sw *= d; if (r[t] === r[t]) { s += r[t] * r[t]; sw += 1; n++; } } }
  });
  return out;
}
/** Marktübliches: mittlere Varianz (Median) je Woche nach Art (Aktie, ETF) und über alle (all); unter fünf Werten einer Art zählen alle. */
export function usualPaths(kinds, vs) {
  const n = vs[0][1].length, med = l => quantile(l.sort((a, b) => a - b), 0.5), out = { all: new Float64Array(n).fill(NaN) };
  for (const k of new Set(kinds)) out[k] = new Float64Array(n).fill(NaN);
  for (let t = 0; t < n; t++) {
    const all = [], by = {};
    vs.forEach((v, i) => { const x = v[1][t]; if (x > 0) { all.push(x); (by[kinds[i]] ||= []).push(x); } });
    if (all.length < 5) continue;
    for (const k of new Set(kinds)) out[k][t] = by[k] && by[k].length >= 5 ? med(by[k]) : med([...all]);
    out.all[t] = med(all);
  }
  return out;
}
/**
 * Das Marktübliche m auf der eigenen Höhe: mal dem bisherigen Verhältnis „eigene ÷ übliche Schwankung“ (Stand vor Woche t). So steigt die
 * Vorhersage, wenn der ganze Markt unruhig wird, aber ein ruhiger Wert bleibt ruhig. Wenig Geschichte zählt zum Teil als typisch
 * (Verhältnis hoch n ÷ (n + Vorgabe), damit auch sehr ruhige Werte nicht nach oben gezogen werden).
 */
export function levelPath(r, m, { levelPrior: prior, levelCap: cap } = MODEL) {
  const T = r.length, out = new Float64Array(T + 1).fill(NaN); let own = 0, usual = 0, n = 0;
  for (let t = 0; t <= T; t++) {
    if (m[t] > 0) out[t] = m[t] * (n ? (own / usual) ** (n / (n + prior)) : 1);
    if (t < T && r[t] === r[t] && m[t] > 0) { own += Math.min(r[t] * r[t], cap * m[t]); usual += m[t]; n++; }
  }
  return out;
}
/** Beste Mischung je Horizont (Raster in Zehnteln, Maß QLIKE) auf den Wochen from…to. panels: [{ r, v: varPaths, m: levelPath }]. */
export function fitMix(panels, H, from, to, step = 2) {
  const grid = []; for (let a = 0; a <= 10; a++) for (let b = 0; a + b <= 10; b++) grid.push([a / 10, b / 10, (10 - a - b) / 10]);
  const loss = new Float64Array(grid.length); let n = 0;
  for (const p of panels) {
    for (let t = from; t + H <= to; t += step) {
      const x = p.v[0][t], y = p.v[1][t], m = p.m[t];
      if (!(x > 0 && y > 0 && m > 0)) continue;
      let s = 0, k = 0; for (let u = t; u < t + H; u++) if (p.r[u] === p.r[u]) { s += p.r[u] ** 2; k++; }
      if (k < H * 0.9) continue;
      const real = Math.max(s / k, 1e-7); n++;
      for (let g = 0; g < grid.length; g++) { const q = real / (grid[g][0] * x + grid[g][1] * y + grid[g][2] * m); loss[g] += q - Math.log(q) - 1; }
    }
  }
  if (!n) return { mix: [0.4, 0.4, 0.2], loss: NaN, n: 0 };
  let best = 0; for (let g = 1; g < grid.length; g++) if (loss[g] < loss[best]) best = g;
  const at = (a, b, c) => loss[grid.findIndex(g => g[0] === a && g[1] === b && g[2] === c)] / n;
  return { mix: grid[best], loss: loss[best] / n, n, only8: at(1, 0, 0), only52: at(0, 1, 0) };
}
const blend = (mix, x, y, m) => mix[0] * x + mix[1] * y + mix[2] * m;

// ---------- 3. Kursspannen ----------
/** Standardisierte Wege: (Rendite − Mitte) ÷ (Schwankung·√H); Mitte nach der festen Annahme, je Woche alle Werte: [Weg, Woche, Art]. */
export function standardized(panels, H, mix, from, to, step = 1) {
  const out = [], muA = Math.log(1 + MODEL.drift) * H / W;
  for (const p of panels) for (let t = from; t + H <= to; t += step) {
    const x = p.v[0][t], y = p.v[1][t], m = p.m[t];
    if (!(x > 0 && y > 0 && m > 0)) continue;
    let s = 0, ok = true; for (let u = t; u < t + H; u++) { if (p.r[u] !== p.r[u]) { ok = false; break; } s += p.r[u]; }
    if (!ok) continue;
    const v = blend(mix, x, y, m) * H;
    out.push([(s - (muA - v / 2)) / SQ(v), t, p.kind]);
  }
  return out;
}
/** Quantile der Form; die Lage wird so verschoben, dass der Mittelwert der Rendite der Annahme entspricht (keine Vergangenheits-Rendite). */
export function shapeOf(z, typicalVar) {
  const s = Float64Array.from(z, x => x[0]).sort(), sd = SQ(typicalVar);
  // Verschiebung c: Mittel von exp(sd·(z−c) − sd²/2) = 1
  let a = 0; for (const x of s) a += Math.exp(sd * Math.max(-8, Math.min(8, x)) - sd * sd / 2);
  const c = Math.log(a / s.length) / sd;
  return { q: MODEL.quants.map(q => quantile(s, q) - c), shift: c, n: s.length };
}
/** Trefferquote der Spannen (50, 80, 90 %) in Jahren, die nicht zur Eichung gehörten; dazu je Jahr die 80-%-Quote. */
export function coverage(z, shape, yearOf) {
  const pairs = [[2, 4], [1, 5], [0, 6]], hit = [0, 0, 0], years = new Map(); let below = 0;
  for (const [x, t] of z) {
    pairs.forEach(([a, b], i) => { if (x >= shape.q[a] && x <= shape.q[b]) hit[i]++; });
    if (x < shape.q[1]) below++;
    const y = yearOf(t), r = years.get(y) || [0, 0]; r[1]++; if (x >= shape.q[1] && x <= shape.q[5]) r[0]++; years.set(y, r);
  }
  const by = [...years].filter(([, r]) => r[1] >= 200).map(([y, r]) => [y, r[0] / r[1] * 100]).sort((a, b) => a[1] - b[1]);
  return { n: z.length, h50: hit[0] / z.length * 100, h80: hit[1] / z.length * 100, h90: hit[2] / z.length * 100, below10: below / z.length * 100, worst: by[0] || null, best: by[by.length - 1] || null };
}

// ---------- 4. Regel-Test ----------
/** Tageskennzahlen wie in den Aktien-Daten (stockStats), für jeden Tag aus den Kerzen bis zu diesem Tag. */
export function dayStats(c) {
  const n = c.length, P = new Float64Array(n + 1); for (let i = 0; i < n; i++) P[i + 1] = P[i] + c[i].c;
  const TR = new Float64Array(n + 1); for (let i = 0; i < n; i++) TR[i + 1] = TR[i] + (i ? Math.max(c[i].h - c[i].l, Math.abs(c[i].h - c[i - 1].c), Math.abs(c[i].l - c[i - 1].c)) : c[i].h - c[i].l);
  return (i, D = DAILY) => {
    if (i < D.year) return null;
    const last = c[i].c, s50 = (P[i + 1] - P[i + 1 - D.fast]) / D.fast, s200 = (P[i + 1] - P[i + 1 - D.slow]) / D.slow;
    let hi = 0; for (let k = i + 1 - D.year; k <= i; k++) if (c[k].h > hi) hi = c[k].h;
    return { last, d50: (last / s50 - 1) * 100, d200: (last / s200 - 1) * 100, atr: (TR[i + 1] - TR[i - 13]) / 14 / D.range, mom: (c[i - D.month].c / c[i - D.year].c - 1) * 100, hi52: hi, dHi52: (last / hi - 1) * 100 };
  };
}
// Dieselben Regeln auf Tages- und auf Wochenkerzen: Durchschnitte über 50/200 Tage bzw. 10/40 Wochen. Die Spanne einer Woche ist rund
// 2,2-mal so groß wie die eines Tages (Wurzel aus 5) – so bleibt der Stop gleich weit entfernt.
export const DAILY = { fast: 50, slow: 200, year: 252, month: 21, range: 1, perYear: 252, pause: 10 };
export const WEEKLY = { fast: 10, slow: 40, year: 52, month: 4, range: 2.2, perYear: 52, pause: 2 };
// Verkaufsregeln im Vergleich (vorab festgelegt): eng nachgezogener Stop mit Teilverkauf, fester Stop bis zum Trendbruch, nur Trendbruch
export const EXITS = {
  trail: { stop: true, trail: true, half: true },
  half: { stop: true, trail: false, half: true },
  fix: { stop: true, trail: false, half: false },
  trend: { stop: false, trail: false, half: false },
};
/** Einstiegsplan für jeden Tag (Stand Handelsschluss) – für alle Verkaufsregeln gleich. */
export function plansOf(c, D = DAILY) {
  const S = dayStats(c), st = c.map((_, i) => S(i, D));
  return { st, plan: st.map((s, i) => (s ? setupFor(s, c[i].d) : null)) };
}
/**
 * Signal am Abend, Kauf frühestens in der nächsten Kerze: in der Kaufzone zum Eröffnungskurs, beim Limit, wenn der Kurs die Marke
 * erreicht, beim Alarm, wenn er sie überschreitet. Stop 3 ATR unter dem Kauf; Verkauf, wenn der Kurs unter dem 200-Tage-Schnitt
 * schließt, spätestens nach einem Jahr. Kurslücken zählen voll (Eröffnung unter dem Stop = Verkauf zur Eröffnung). Trifft eine
 * Kerze Stop und Ziel, gilt der Stop. Kosten RULES.cost hin und zurück. market(d): Rendite aller Aktien an diesem Tag.
 */
export function ruleTest(c, { st, plan }, X = EXITS.fix, D = DAILY, market = () => 0, R = RULES) {
  const n = c.length, trades = [], path = [];
  let t = null, block = -1, eq = 1, pk = 1, dd = 0, hp = 1, hdd = 0;
  for (let i = D.year + 1; i < n; i++) {
    const x = c[i], prev = c[i - 1], p = plan[i - 1];
    let mark = prev.c;
    if (!t && i > block && p && p.entry > 0) {
      let price = null;
      if (p.state === "buy") price = x.o;
      else if (p.state === "wait" && x.l <= p.entry) price = Math.min(x.o, p.entry);
      else if (p.state === "alert" && x.h >= p.entry) price = Math.max(x.o, p.entry);
      if (price > 0) { const risk = R.stopAtr * st[i - 1].atr; t = { i, d: x.d, entry: price, risk, stop: X.stop ? price - risk : 0, target: price + R.targetR * risk, hi: price, half: null, state: p.state, m: 0 }; mark = price; }
    }
    if (t) {
      const first = i === t.i, before = t.half ? 0.5 : 1;
      let out = null, why = null, got = 0;
      // Kauf-Kerze: Beim Alarm lag das Tief oft vor dem Kauf, beim Limit das Hoch – dann zählt nur der Schlusskurs
      if (t.stop && (first && t.state === "alert" ? x.c : x.l) <= t.stop) { out = first ? Math.min(t.stop, t.state === "alert" ? x.c : t.stop) : Math.min(x.o, t.stop); why = "stop"; }
      if (out === null && X.half && !t.half && (first && t.state !== "buy" ? x.c : x.h) >= t.target) { t.half = first ? t.target : Math.max(t.target, x.o); got = 0.5 * (t.half / mark - 1); }
      if (out === null) {
        const s = st[i];
        if (s && s.d200 < 0) { out = x.c; why = "trend"; }
        else if (i - t.i >= D.perYear) { out = x.c; why = "time"; }
        else if (i === n - 1) { out = x.c; why = "open"; }
        else { t.hi = Math.max(t.hi, first && t.state !== "buy" ? x.c : x.h); if (X.trail) t.stop = Math.max(t.stop, t.hi - t.risk); }
      }
      const keep = got ? 0.5 : before, end = out !== null ? out : x.c, day = got + keep * (end / mark - 1);
      if (!first) t.m += market(x.d);
      eq *= 1 + day; path.push([x.d, day]);
      if (out !== null) {
        const full = t.half ? 0.5 * (t.half / t.entry - 1) + 0.5 * (out / t.entry - 1) : out / t.entry - 1;
        eq *= 1 - R.cost / 100;
        trades.push({ d: t.d, to: x.d, days: i - t.i + 1, ret: full * 100 - R.cost, mkt: t.m * 100, why, half: !!t.half, state: t.state });
        block = i + D.pause; t = null;
      }
    }
    pk = Math.max(pk, eq); dd = Math.max(dd, 1 - eq / pk);
    const h = x.c / c[D.year].c; hp = Math.max(hp, h); hdd = Math.max(hdd, 1 - h / hp);
  }
  return n > D.year + 1 ? { trades, path, rule: (eq - 1) * 100, hold: (c[n - 1].c / c[D.year].c - 1) * 100, dd: dd * 100, hdd: hdd * 100, bars: n - D.year - 1 } : null;
}
/** Mittlere Rendite aller Aktien je Kerze (gleich gewichtet) – der faire Vergleich für dieselben Tage. */
export function marketOf(series) {
  const m = new Map();
  for (const c of series) for (let i = 1; i < c.length; i++) { const r = c[i].c / c[i - 1].c - 1; if (Math.abs(r) < 0.8) { const x = m.get(c[i].d) || [0, 0]; x[0] += r; x[1]++; m.set(c[i].d, x); } }
  return d => { const x = m.get(d); return x && x[1] >= 5 ? x[0] / x[1] : 0; };
}
/**
 * Alle Verkaufsregeln über alle Aktien; je Regel Kennzahlen je Trade, pro Jahr im Markt (year) und die Durchschnittsaktie an denselben Tagen
 * (mkt). cap: dasselbe wie year, aber kein Trade zählt mit mehr als +100 % – so sieht man, was an wenigen Glückstreffern hängt.
 */
export function ruleStudy(series, D = DAILY) {
  const market = marketOf(series), prep = series.map(c => (c.length > D.year + 60 ? plansOf(c, D) : null)), out = {}, per = {};
  for (const [key, X] of Object.entries(EXITS)) {
    const res = series.map((c, i) => (prep[i] ? ruleTest(c, prep[i], X, D, market) : null)), T = res.flatMap(r => (r ? r.trades : []));
    per[key] = res;
    if (!T.length) { out[key] = null; continue; }
    const days = T.reduce((s, x) => s + x.days, 0), sum = f => T.reduce((s, x) => s + f(x), 0), wins = T.filter(x => x.ret > 0), loss = T.filter(x => x.ret <= 0), srt = T.map(x => x.ret).sort((a, b) => a - b);
    // Korb aus allen offenen Trades: Schwankung und größter Rückgang der Regel selbst
    const day = new Map(); for (const r of res) if (r) for (const [d, x] of r.path) { const m = day.get(d) || [0, 0]; m[0] += x; m[1]++; day.set(d, m); }
    let e = 1, pk = 1, dd = 0; for (const [, m] of [...day].sort((a, b) => (a[0] < b[0] ? -1 : 1))) { if (m[1] < 5) continue; e *= 1 + m[0] / m[1]; pk = Math.max(pk, e); dd = Math.max(dd, 1 - e / pk); }
    const years = {}; for (const x of T) { const y = x.d.slice(0, 4), a = years[y] || [0, 0]; a[0] += x.ret; a[1] += x.days; years[y] = a; }
    out[key] = {
      n: T.length, win: r0(wins.length / T.length * 100), avg: r2(sum(x => x.ret) / T.length), med: r1(quantile(srt, 0.5)), avgWin: r1(mean(wins.map(x => x.ret))), avgLoss: r1(mean(loss.map(x => x.ret))), days: r0(days / T.length),
      stop: r0(sum(x => (x.why === "stop" ? 1 : 0)) / T.length * 100), p5: r1(quantile(srt, 0.05)), worst: r0(srt[0]), best: r0(srt[srt.length - 1]),
      year: r1(sum(x => x.ret) / days * D.perYear), cap: r1(sum(x => Math.min(100, x.ret)) / days * D.perYear), mkt: r1(sum(x => x.mkt) / days * D.perYear), dd: r0(dd * 100),
      years: Object.fromEntries(Object.entries(years).filter(([, a]) => a[1] >= D.perYear * 20).map(([y, a]) => [y, r1(a[0] / a[1] * D.perYear)])),
    };
  }
  return { out, per };
}

// ---------- 5. Trend-Lage ----------
/** Wochenkerzen: 13 Wochen nach „über“ bzw. „unter dem 200-Tage-Schnitt“ (40 Wochen); gezählt alle 4 Wochen. */
export function trendState(series, H = 13) {
  const acc = { up: [], down: [] };
  for (const c of series) {
    let s = 0;
    for (let i = 0; i < c.length; i++) { s += c[i].c; if (i >= 40) s -= c[i - 40].c; if (i < 40 || i % 4 || i + H >= c.length) continue; (c[i].c > s / 40 ? acc.up : acc.down).push(c[i + H].c / c[i].c - 1); }
  }
  const sum = a => { const v = Float64Array.from(a).sort(), sh = f => v.filter(f).length / v.length * 100; return v.length ? { n: v.length, avg: r1(mean(v) * 100), med: r1(quantile(v, 0.5) * 100), pos: r0(sh(x => x > 0)), l10: r1(sh(x => x < -0.1)), l20: r1(sh(x => x < -0.2)), p5: r0(quantile(v, 0.05) * 100) } : null; };
  return { weeks: H, up: sum(acc.up), down: sum(acc.down) };
}

// ---------- Daten ----------
const FIXED = [];
async function ohlc(id, interval, count, sym = String(id)) {
  const d = await call(`/v1/market-data/instruments/${id}/history/candles/desc/${interval}/${count}`);
  const groups = Array.isArray(field(d, "candles")) ? field(d, "candles") : [];
  const list = (groups.find(g => num(field(g, "instrumentId")) === id) || groups[0] || {}).candles || [];
  return despike(clean(list.map(x => ({ d: String(field(x, "fromDate") || "").slice(0, 10), o: num(field(x, "open")), h: num(field(x, "high")), l: num(field(x, "low")), c: num(field(x, "close")) }))), d => FIXED.push(`${sym} ${d}`));
}
/**
 * Einzelne Fehlkerzen glätten (z. B. ein halb bereinigter Splittag): Der Schluss springt auf weniger als 40 % oder über 250 % und steht am
 * nächsten Tag wieder dort, wo er war – oder Eröffnung, Hoch oder Tief liegen um mehr als das Doppelte daneben, obwohl Vortag und Schluss
 * zusammenpassen. Echte Sprünge, die bleiben, werden nicht angefasst. onFix(Datum) meldet jede Korrektur.
 */
export function despike(c, onFix = () => {}) {
  const off = (a, b, k) => a / b > k || b / a > k;
  for (let i = 1; i < c.length; i++) {
    const p = c[i - 1], x = c[i], y = c[i + 1];
    if (y && off(x.c, p.c, 2.5) && !off(y.c, p.c, 1.25)) { Object.assign(x, { o: p.c, h: p.c, l: p.c, c: p.c }); onFix(x.d); continue; }
    if (off(x.c, p.c, 1.6)) continue;
    const lo = Math.min(x.c, p.c) / 2, hi = Math.max(x.c, p.c) * 2;
    if (x.o >= lo && x.o <= hi && x.l >= lo && x.h <= hi) continue;
    if (x.o < lo || x.o > hi) x.o = p.c;
    x.l = x.l < lo ? Math.min(x.o, x.c) : Math.min(x.l, x.o, x.c); x.h = x.h > hi ? Math.max(x.o, x.c) : Math.max(x.h, x.o, x.c);
    onFix(x.d);
  }
  return c;
}
/** Nur brauchbare Kerzen, aufsteigend, jeder Tag einmal; Eröffnung fehlt → Vortagesschluss; Hoch und Tief schließen Eröffnung und Schluss ein. */
export function clean(list) {
  const s = list.filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x.d) && [x.h, x.l, x.c].every(v => Number.isFinite(v) && v > 0)).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0)), out = [];
  for (const x of s) {
    const p = out[out.length - 1];
    if (p && p.d === x.d) continue;
    const o = Number.isFinite(x.o) && x.o > 0 ? x.o : p ? p.c : x.c;
    out.push({ d: x.d, o, h: Math.max(x.h, x.c, o), l: Math.min(x.l, x.c, o), c: x.c });
  }
  return out;
}
/** Montag der Woche – eToro datiert Wochenkerzen je nach Börse auf Sonntag oder Montag. */
export const weekOf = d => { const t = Date.parse(`${d}T12:00:00Z`), wd = new Date(t).getUTCDay(); return new Date(t + (wd === 0 ? 1 : 1 - wd) * 864e5).toISOString().slice(0, 10); };
/** Wochenrenditen (Logarithmus) auf einen gemeinsamen Kalender legen; Sprünge über 80 % in einer Woche gelten als Datenfehler. */
export function weeklyReturns(c, cal, conv = () => 1) {
  const r = new Float64Array(cal.length).fill(NaN), m = new Map(c.map(x => [weekOf(x.d), x.c]));
  for (let i = 1; i < cal.length; i++) {
    const a = m.get(cal[i - 1]), b = m.get(cal[i]); if (!(a > 0 && b > 0)) continue;
    const fa = conv(cal[i - 1]), fb = conv(cal[i]); if (!(fa > 0 && fb > 0)) continue;
    const x = Math.log(b / fb / (a / fa)); if (Math.abs(x) < 1.6) r[i] = x;
  }
  return r;
}
const CUR = { DE: "EUR", VI: "EUR", PA: "EUR", NV: "EUR", AS: "EUR", BR: "EUR", LSB: "EUR", LS: "EUR", MI: "EUR", MC: "EUR", HE: "EUR", IR: "EUR", ZU: "CHF", SW: "CHF", ST: "SEK", CO: "DKK", OL: "NOK", L: "GBP", HK: "HKD" };
export const currencyOf = sym => (suffixOf(sym) ? CUR[suffixOf(sym)] || null : "USD");

const firstDay = l => l.flatMap(r => r.trades).reduce((a, x) => (!a || x.d < a ? x.d : a), null);
/** Alles rechnen. list: [{ sym, type, daily, weekly }], fx: EZB-Datei. Ohne Netz, damit es sich prüfen lässt. */
export function build(list, fx, now = new Date()) {
  const thisWeek = weekOf(now.toISOString().slice(0, 10)), today = now.toISOString().slice(0, 10);
  const weekend = [0, 6].includes(now.getUTCDay());
  for (const x of list) {
    x.weekly = x.weekly.filter(c => weekend ? weekOf(c.d) <= thisWeek : weekOf(c.d) < thisWeek);   // laufende Woche erst, wenn sie fertig ist
    x.daily = x.daily.filter(c => c.d < today);
  }
  // gemeinsamer Kalender aller Wochen, in denen mindestens ein Fünftel der Werte einen Kurs hat
  const cnt = new Map(); for (const x of list) for (const c of x.weekly) { const k = weekOf(c.d); cnt.set(k, (cnt.get(k) || 0) + 1); }
  const need = Math.max(3, list.length * 0.05), cal = [...cnt].filter(([, n]) => n >= need).map(([k]) => k).sort();
  const T = cal.length, conv = sym => { const c = currencyOf(sym); return !c || c === "EUR" ? () => 1 : d => rateOn(fx, c, new Date(Date.parse(`${d}T12:00:00Z`) + 4 * 864e5).toISOString().slice(0, 10)); };
  const panels = list.map(x => { const r = weeklyReturns(x.weekly, cal); return { x, r, kind: x.type, v: varPaths(r) }; }), kinds = panels.map(p => p.kind), usual = usualPaths(kinds, panels.map(p => p.v));
  for (const p of panels) p.m = levelPath(p.r, usual[p.kind]);
  const yearOf = t => Number(cal[Math.min(T - 1, t)].slice(0, 4));

  // Schwankung und Kursspannen; Eichung für die Prüfung nur aus der ersten Hälfte, die veröffentlichte Eichung aus allem
  const mid = Math.floor(T / 2), hor = []; let mixA = null;
  for (const H of MODEL.horizons) {
    const first = fitMix(panels, H, 26, mid), all = fitMix(panels, H, 26, T);
    const typical = quantile(Float64Array.from(usual.all).filter(v => v > 0).sort(), 0.5) * H;
    const zA = standardized(panels, H, first.mix, 26, mid), zB = standardized(panels, H, first.mix, mid, T), zE = zB.filter(z => z[2] === "ETF"), shapeA = shapeOf(zA, typical);
    const test = zA.length > 500 && zB.length > 500 ? coverage(zB, shapeA, yearOf) : null, etf = test && zE.length > 500 ? coverage(zE, shapeA, yearOf) : null;
    if (H === MODEL.horizons[1]) mixA = first.mix;
    const zAll = standardized(panels, H, all.mix, 26, T);
    if (zAll.length < 500) return { error: `zu wenige Verläufe für ${H} Wochen (${zAll.length})` };
    const shape = shapeOf(zAll, typical);
    hor.push({ w: H, mix: all.mix, q: shape.q.map(r3), n: shape.n, test: test && { from: yearOf(mid), n: test.n, h50: r0(test.h50), h80: r0(test.h80), h90: r0(test.h90), worst: test.worst && [test.worst[0], r0(test.worst[1])], best: test.best && [test.best[0], r0(test.best[1])], ...(etf ? { etf: { n: etf.n, h50: r0(etf.h50), h80: r0(etf.h80), h90: r0(etf.h90) } } : {}) }, fit: [r3(all.loss), r3(all.only8), r3(all.only52)] });
  }

  // Zusammenhänge: Renditen in Euro
  const winE = panels.map(p => weeklyReturns(p.x.weekly, cal, conv(p.x.sym)));
  const cut = winE.map(r => r.subarray(Math.max(0, T - MODEL.weeks)));
  const M = factorModel(cut);
  // Schwankung in Euro; für die Prüfung mit der Mischung aus der ersten Hälfte, in der App mit der aus allen Jahren
  const vE = winE.map(varPaths), usualE = usualPaths(kinds, vE), mE = winE.map((r, i) => levelPath(r, usualE[kinds[i]])), sdE = (mix, i, t) => SQ(blend(mix, vE[i][0][t], vE[i][1][t], mE[i][t]));
  const chk = checkFactors(winE, { q05: hor[0].q[0], sdAt: (i, end) => sdE(mixA, i, end) });

  // Regel-Test: genau auf Tageskerzen (rund 3 Jahre), dieselben Regeln grob auf Wochenkerzen (seit etwa 2007)
  const stockIdx = list.map((x, i) => (x.type === "Aktie" ? i : -1)).filter(i => i >= 0);
  const study = ruleStudy(stockIdx.map(i => list[i].daily)), long = ruleStudy(stockIdx.map(i => clean(list[i].weekly.map(c => ({ ...c, d: weekOf(c.d) })))), WEEKLY);
  // Gegenprobe ohne „Lieblingsaktien“: dieselben Regeln nur auf ETFs (Indizes, Branchen, Länder) – dort gibt es kaum Auslese im Rückblick
  const etf = ruleStudy(list.filter(x => x.type === "ETF").map(x => clean(x.weekly.map(c => ({ ...c, d: weekOf(c.d) })))), WEEKLY);
  const res = new Array(list.length).fill(null); stockIdx.forEach((i, k) => { res[i] = study.per[USED] ? study.per[USED][k] : null; });
  const withT = res.filter(Boolean), md = k => quantile(withT.map(r => r[k]).sort((a, b) => a - b), 0.5);
  const rule = study.out[USED] ? {
    used: USED, stocks: withT.length, daily: study.out, weekly: long.out, etf: etf.out, from: firstDay(withT), hold: r1(md("hold")), own: r1(md("rule")), holdDd: r0(md("hdd")), ownDd: r0(md("dd")),
    byState: Object.fromEntries(["buy", "wait", "alert"].map(s => { const l = withT.flatMap(r => r.trades).filter(x => x.state === s); return [s, l.length ? [l.length, r0(l.filter(x => x.ret > 0).length / l.length * 100), r2(mean(l.map(x => x.ret)))] : null]; })),
  } : null;

  const items = {};
  list.forEach((x, i) => {
    const m = M.items[i], p = panels[i], v = hor.map(h => r1(SQ(blend(h.mix, p.v[0][T], p.v[1][T], p.m[T]) * W) * 100)), r = res[i];
    if (!m || !v.every(Number.isFinite)) return;
    const e = sdE(hor[1].mix, i, T) * SQ(W) * 100;
    // v: Schwankung pro Jahr in % je Horizont (Börsenwährung), e: in Euro, l: Ladungen in Hundertsteln, n: Wochen, r: Regel-Test
    items[x.sym] = { v, e: r1(e), l: m.l.map(y => Math.round(y * 100)), n: m.n, ...(r && r.trades.length ? { r: [r.trades.length, r.trades.filter(x => x.ret > 0).length, r1(mean(r.trades.map(x => x.ret))), r0(r.rule), r0(r.hold), r0(r.dd), r0(r.hdd)] } : {}) };
  });
  return {
    version: 1, updated: now.toISOString(), source: "eToro-Marktdaten (Tages- und Wochenkerzen), EZB-Kurse; nur abgeleitete Zahlen",
    asOf: cal[T - 1], from: cal[0], drift: MODEL.drift * 100, quants: MODEL.quants, horizons: hor,
    factors: { k: M.K, weeks: Math.min(T, MODEL.weeks), core: M.core, explained: M.explained.map(x => r1(x * 100)), test: chk.n ? { n: chk.n, med: r2(chk.med), lo: r2(chk.lo), hi: r2(chk.hi), naive: r2(chk.naive), links: chk.links.map(r2), month: r1(chk.month), dates: chk.byDate.map(d => [cal[d.end], r2(d.med)]) } : null },
    rule, trend: trendState(list.filter(x => x.type === "Aktie").map(x => x.weekly)), count: Object.keys(items).length, items,
  };
}

async function main() {
  if (!hasKeys) { warn("Keine eToro-Schlüssel – Rechenmodell übersprungen."); return; }
  const stocks = JSON.parse(await readFile(process.env.STOCKS_IN || "stocks.json", "utf8")), fx = parseFx(await readFile(process.env.FX_CSV || "eurofxref-hist.csv", "utf8"), { start: "2005-01-01" });
  if (!Array.isArray(stocks.items) || !fx.rates || !fx.rates.USD) throw new Error("Aktien-Daten oder Wechselkurse fehlen.");
  const types = await instrumentTypes(), index = await typeIndex([types.stock, types.etf].filter(Number.isInteger));
  const ids = new Map();
  for (const it of await allInstruments()) { const id = num(field(it, "instrumentId")), s = String(field(it, "internalSymbolFull") || "").toUpperCase(); if (s && !ids.has(s) && index.has(id)) ids.set(s, id); }
  const want = stocks.items.slice(0, Number(process.env.MODEL_COUNT || 5000)), list = [], errors = [];
  for (const x of want) {
    try {
      let id = ids.get(x.sym);
      if (!Number.isInteger(id)) {   // in der Suche nicht enthalten: über das Kürzel nachschlagen
        const hit = findArray(await call("/v2/market-data/instruments", { symbols: x.sym })).find(h => String(field(h, "symbol", "internalSymbolFull") || "").toUpperCase() === x.sym);
        id = hit ? num(field(hit, "instrumentId", "instrumentID")) : null;
        if (!index.has(id)) { errors.push(`${x.sym}: nicht gefunden`); continue; }
      }
      const weekly = await ohlc(id, "OneWeek", MODEL.weekly, x.sym), daily = x.type === "Aktie" ? await ohlc(id, "OneDay", MODEL.daily, x.sym) : [];
      if (weekly.length < 30) { errors.push(`${x.sym}: nur ${weekly.length} Wochen`); continue; }
      list.push({ sym: x.sym, type: x.type, weekly, daily });
    } catch (e) { errors.push(`${x.sym}: ${e.message}`); }
  }
  log(`${list.length} Werte mit Kursen, ${errors.length} ohne: ${errors.slice(0, 12).join(" · ")}`);
  log(`${FIXED.length} Fehlkerzen geglättet: ${FIXED.slice(0, 25).join(" · ")}`);
  const out = build(list, fx);
  if (out.error) throw new Error(out.error);
  log(`Wochen ${out.from} bis ${out.asOf}; Einflüsse ${out.factors.k} aus ${out.factors.core} Werten, erklärt ${out.factors.explained.join(" / ")} %`);
  log(`Depot-Schwankung im Test: ${JSON.stringify(out.factors.test)}`);
  for (const h of out.horizons) log(`${h.w} Wochen: Mischung ${h.mix.join("/")} (Güte ${h.fit.join(" / ")}), Quantile ${h.q.join(" ")}, Test ${JSON.stringify(h.test)}`);
  if (out.rule) for (const [k, D] of [["Tage", out.rule.daily], ["Wochen", out.rule.weekly], ["ETF-Wochen", out.rule.etf]]) for (const [name, r] of Object.entries(D)) log(`Regel-Test ${k} ${name}: ${JSON.stringify(r)}`);
  if (out.rule) log(`Regel-Test je Aktie: ${JSON.stringify({ ...out.rule, daily: undefined, weekly: undefined, etf: undefined })}`);
  log(`Trend-Lage: ${JSON.stringify(out.trend)}`);
  if (out.count < Math.min(50, want.length * 0.6)) throw new Error(`nur ${out.count} Werte gerechnet – nichts geschrieben`);
  await writeFile(process.env.MODEL_OUT || "model.json", JSON.stringify(out));
  log(`Rechenmodell: ${out.count} Werte geschrieben`);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch(e => fail(`Rechenmodell: ${e.message}`));
