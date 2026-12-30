// ---------- Tagesbriefing: die wichtigsten Punkte des Tages, nach Dringlichkeit ----------
// Ganz oben auf der Startseite: Stops und Kursalarme zuerst, dann Warnungen zu Depot-Aktien, Quartalszahlen heute und morgen,
// Zinsentscheid, Marktlage, Chancen auf der Watchlist, überschrittene Limits im Haushaltsbuch und die fällige Sicherung. Drei Punkte sind sofort zu sehen, weitere auf
// Tipp. Daneben Mia mit „Sprechen“ und „Mein Tag“. Alles wird im Browser aus den vorhandenen Daten berechnet; nichts wird hochgeladen.
(() => {
  const S = window.DTD.shared;
  const fin = Number.isFinite;
  const SYM = /^[A-Z0-9][A-Z0-9.\-_:]{0,24}$/;
  const price = v => (!fin(v) ? "–" : v >= 1000 ? fmt(v, 0) : v >= 1 ? fmt(v, 2) : fmt(v, 4));
  const F_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Vienna", year: "numeric", month: "2-digit", day: "2-digit" });   // einmal anlegen – läuft oft
  const viennaDay = (t = new Date()) => F_DAY.format(t);
  const addDays = (iso, n) => { const t = new Date(`${iso}T12:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const holdings = () => { const l = store.get("dtd-portfolio", []); return Array.isArray(l) ? l.filter(h => h && typeof h.sym === "string" && SYM.test(h.sym)) : []; };
  const alarms = () => { const l = store.get("dtd-alarms", []); return Array.isArray(l) ? l.filter(a => a && SYM.test(a.sym) && fin(a.price) && (a.dir === "up" || a.dir === "down")) : []; };
  const watched = () => (window.DTD.watch ? window.DTD.watch.list() : []);
  const LIGHT_TXT = { green: "Rückenwind", yellow: "gemischte Lage", red: "Gegenwind" };

  // Punkte mit Rang: 0 = sofort handeln, 1 = heute prüfen, 2 = gut zu wissen, 3 = Erinnerung
  function items() {
    const out = [], seen = new Set();
    const add = (rank, tone, line, extra = {}) => { const text = line.replace(/(\d) (?=[%€$])/g, "$1\u00a0"), k = `${extra.sym || ""}|${text}`; if (!seen.has(k)) { seen.add(k); out.push({ rank, tone, text, ...extra }); } };
    const today = viennaDay(), tomorrow = addDays(today, 1);
    const hs = holdings(), mine = new Set(hs.map(h => h.sym)), watch = new Set(watched().filter(s => !mine.has(s)));
    // Stops
    for (const h of hs) {
      const x = S.item(h.sym);
      if (!x || !fin(x.last) || !fin(h.stop) || !(h.stop > 0)) continue;
      const dist = (x.last / h.stop - 1) * 100;
      if (x.last <= h.stop || (fin(x.lo1d) && x.lo1d <= h.stop)) add(0, "down", `${nameOf(h.sym)} hat Ihren Stop ${price(h.stop)} erreicht (zuletzt ${price(x.last)}) – beim Broker prüfen, ob verkauft wurde.`, { sym: h.sym });
      else if (dist <= 3) add(1, "warn", `${nameOf(h.sym)} liegt nur ${fmt(dist, 1)} % über Ihrem Stop ${price(h.stop)}.`, { sym: h.sym });
    }
    // Eigene Erinnerungen (Mia oder „Erinnere mich …“)
    for (const r of window.DTD.reminders ? window.DTD.reminders.due() : []) add(1, "info", `${r.t}${r.d < today ? ` (${window.DTD.reminders.when(r)})` : r.h ? `, ${r.h} Uhr` : ""}`, { rem: r.id });
    // Kursalarme
    for (const a of alarms()) {
      const x = S.item(a.sym);
      if (!x || !fin(x.last)) continue;
      const hit = a.dir === "up" ? x.last >= a.price || (fin(x.hi1d) && x.hi1d >= a.price) : x.last <= a.price || (fin(x.lo1d) && x.lo1d <= a.price);
      if (hit) add(0, a.dir === "up" ? "up" : "down", `Kursalarm: ${nameOf(a.sym)} ${a.dir === "up" ? "über" : "unter"} ${price(a.price)} erreicht (zuletzt ${price(x.last)}).`, { sym: a.sym });
    }
    // Quartalszahlen heute und morgen
    for (const sym of [...mine, ...watch]) {
      const x = S.item(sym);
      if (!x || !x.earn || (x.earn.date !== today && x.earn.date !== tomorrow)) continue;
      const when = `${x.earn.date === today ? "heute" : "morgen"}${x.earn.hour === "bmo" ? " vor Börsenbeginn" : x.earn.hour === "amc" ? " nach Börsenschluss" : ""}`;
      add(mine.has(sym) ? 1 : 2, "info", `${nameOf(sym)} meldet ${when} Quartalszahlen${mine.has(sym) ? " – der Kurs kann stark springen, Stop prüfen" : ""}.`, { sym });
    }
    // Hinweise zu den Aktien: Warnungen im Depot, Chancen auf der Watchlist
    const smart = window.DTD.smartAlerts ? window.DTD.smartAlerts() : [];
    for (const a of smart) {
      if (a.type === "earn") continue;   // steht schon oben
      if (a.where === "Depot" && (a.level === "high" || a.level === "warn")) add(a.level === "high" ? 1 : 2, a.level === "high" ? "down" : "warn", window.DTD.smartLine(a), { sym: a.sym });
      if (a.where === "Watchlist" && a.level === "good" && (a.type === "swing" || a.type === "note")) add(2, "up", window.DTD.smartLine(a), { sym: a.sym });
    }
    // Gebrochene Trends im Depot: dieselbe Einschätzung wie im Depot („Verkauf prüfen“), in einer Zeile
    const told = new Set(smart.filter(a => a.where === "Depot" && a.level === "high").map(a => a.sym));
    const sells = (window.DTD.pfSnapshot ? window.DTD.pfSnapshot().rows : []).filter(r => r.x && r.verdict && r.verdict.key === "sell" && !told.has(r.sym));
    if (sells.length === 1) add(1, "down", `${nameOf(sells[0].sym)}: ${sells[0].verdict.short} – Verkauf prüfen.`, { sym: sells[0].sym });
    else if (sells.length) { const n = sells.map(r => nameOf(r.sym)), k = n.length > 3 ? 2 : n.length - 1; add(1, "down", `Verkauf prüfen: ${n.slice(0, k).join(", ")} und ${n.length > 3 ? `${n.length - 2} weitere` : n[k]}${sells.some(r => r.verdict.why) ? "" : " – unter der Verkaufslinie (200-Tage-Schnitt)"}.`, { href: "#portfolio" }); }
    // Zinsentscheid heute oder morgen
    for (const d of window.DTD.nextMarketDates ? window.DTD.nextMarketDates() : []) {
      const day = viennaDay(d.date);
      if (/Zinsentscheid/.test(d.title) && (day === today || day === tomorrow)) add(1, "info", `${day === today ? "Heute" : "Morgen"} ${d.date.toLocaleTimeString("de-DE", { timeZone: "Europe/Vienna", hour: "2-digit", minute: "2-digit" })} Uhr: ${d.title} – rund um die Bekanntgabe keine neuen Trades.`, { href: "#econ" });
    }
    // Marktlage
    const m = window.DTD.market, o = m && m.overall;
    if (o && LIGHT_TXT[o.light]) {
      const size = fin(o.sizeFactor) ? Math.round(o.sizeFactor * 100) : null;
      add(o.light === "red" ? 1 : 3, o.light === "red" ? "down" : o.light === "green" ? "up" : "warn",
        `Marktlage: ${LIGHT_TXT[o.light]}${size !== null && size < 100 ? ` – neue Positionen mit ${size} % der üblichen Größe` : o.light === "green" ? " – Trendfolge-Regeln erlauben volle Positionen" : ""}.`, { href: "#markt" });
    }
    // Haushaltsbuch: trotz Kündigung abgebucht, Konto vor dem Gehalt leer, große Zahlung morgen, selbst gesetztes Limit überschritten
    const B = window.DTD.budget, k0 = v => `${fmt(v, 0)}\u00a0€`;
    if (B) {
      const o = B.outlook(), E = B.checks().filter(x => x.kind === "ended"), miss = o.bal ? o.out - o.inc - o.bal.v : 0, next = B.plusDays(B.today(), 1), T = o.list.filter(f => f.t === "out" && f.d === next).sort((a, b) => b.a - a.a), t = T.reduce((a, f) => a + f.a, 0);
      if (E.length) add(1, "down", `${E[0].n} hat ${fmt(E[0].a, E[0].a % 1 ? 2 : 0)}\u00a0€ abgebucht, obwohl gekündigt ist.`, { href: "#bdFlags" });
      if (o.bal && !o.bal.old && (miss > 0 || o.short)) add(miss > 0 ? 1 : 2, "warn", miss > 0 ? `Am Konto fehlen ${k0(miss)} für alles, was bis zum Gehalt abgeht.` : `Beim üblichen Tempo ist das Konto am ${new Date(`${o.short}T12:00:00`).toLocaleDateString("de-AT", { day: "numeric", month: "long" })} leer.`, { href: "#bdFix" });
      if (t >= 100) add(3, "info", `Morgen geht ab: ${T[0].n || B.label("out", T[0].c)}${T.length > 1 ? ` und ${T.length - 1} mehr` : ""}, ${k0(t)}.`, { href: "#bdFix" });
    }
    const over = B && Object.keys(B.limits()).length ? B.analyze().cats.filter(c => c.limit && c.over) : [];
    if (over.length) add(2, "warn", `${over.length === 1 ? `${over[0].n}: ${fmt(over[0].sum, 0)}\u00a0€ von ${fmt(over[0].limit, 0)}\u00a0€ – Limit` : `${over.slice(0, 3).map(c => c.n).join(", ")}: Limits`} in diesem Monat überschritten.`, { href: "#budget" });
    // Sicherung
    if (window.DTD.backupDue && window.DTD.backupDue()) add(3, "info", `${window.DTD.backupAge() === null ? "Noch keine Sicherung" : `Letzte Sicherung vor ${fmt(window.DTD.backupAge(), 0)} Tagen`} – Ihre Daten liegen nur in diesem Browser. Als Datei sichern.`, { href: "#pfBackup" });
    return out.sort((a, b) => a.rank - b.rank);
  }
  const ICON = { down: ["▼", "down"], warn: ["!", "warn-t"], up: ["▲", "up"], info: ["i", "muted"] };
  function card() {
    if (!S.get("stocks")) return "";
    const all = items(), top = all.slice(0, 3), more = all.slice(3, 10);
    const urgent = all.filter(i => i.rank <= 1).length;
    const row = i => `<li class="brief-row${i.rank === 0 ? ` now ${i.tone}` : ""}"><span class="sa-icon ${ICON[i.tone][1]}" aria-hidden="true">${ICON[i.tone][0]}</span><span class="brief-t">${i.sym ? `<button type="button" class="name-link" data-open="${esc(i.sym)}">${esc(i.text)}</button>` : i.href ? `<a href="${i.href}">${esc(i.text)}</a>` : esc(i.text)}</span>${i.rem ? `<button type="button" class="link-btn" data-rem="done:${esc(i.rem)}">Erledigt</button>` : ""}</li>`;
    const mine = holdings().length + watched().length;
    const M = window.DTD.mia, name = M ? M.name() : "";   // assistant.js: Figur und Gespräch gehören zum Tagesüberblick
    const n = all.length, say = urgent ? `${urgent} ${urgent === 1 ? "Punkt" : "Punkte"} heute prüfen` : n ? `Nichts Dringendes, ${n} ${n === 1 ? "Hinweis" : "Hinweise"}` : mine ? "Alles ruhig bei Ihren Aktien" : "Nichts Dringendes";
    return `<article class="card brief" id="briefing" data-section="Heute">
      <div class="brief-top">${M ? `<button type="button" class="mia-strip-face" data-mia-open="talk" aria-label="Mit ${esc(name)} sprechen">${M.face()}</button>` : ""}
        <div><h2 class="card-title">Heute wichtig</h2><p class="muted small brief-sub">${say}</p></div></div>
      ${top.length ? `<ol class="brief-list">${top.map(row).join("")}</ol>` : ""}
      ${more.length ? `<details class="more brief-more" data-keep="briefMore"><summary>${more.length} ${more.length === 1 ? "weiterer Punkt" : "weitere Punkte"}</summary><ol class="brief-list">${more.map(row).join("")}</ol></details>` : ""}
      ${!mine ? `<p class="small"><a href="#portfolio">Depot eintragen</a>, dann stehen hier die wichtigsten Punkte zu Ihren Aktien.</p>` : ""}
      ${M ? `<div class="btn-row"><button type="button" class="btn mia-say" data-mia-open="talk">${M.mic}Mit ${esc(name)} sprechen</button><button type="button" class="btn ghost" data-mia-open="brief">Mein Tag</button></div>` : ""}
    </article>`;
  }
  window.DTD.briefingItems = items;
  window.DTD.briefingCard = card;
})();
