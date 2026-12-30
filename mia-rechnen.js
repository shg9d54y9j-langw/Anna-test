// ---------- Mia rechnet: Vermögen, Währung, Kredit, Verkauf, Dividenden, Arbeitszeit, Zeitmaschine und Depot-Risiko ----------
// Baut nur die Gedanken für die Bühne. Gerechnet wird in rechner.js, modell.js und zeitmaschine.js, mit denselben Zahlen wie auf den
// Seiten. Alles bleibt im Browser, nichts wird gesendet. Sätze ohne Studie heißen offen „Rechnung“ oder „Einschätzung“.
(() => {
  const S = window.DTD.shared, fin = Number.isFinite;
  // Währungen, wie man sie sagt; Genaueres zuerst („kanadische Dollar“ vor „Dollar“). Texte kommen schon ohne Umlaute und klein an.
  const CUR = [["kanadische[nr]? dollars?|cad", "CAD", "kanadische Dollar"], ["australische[nr]? dollars?|aud", "AUD", "australische Dollar"], ["hongkong-?\\s?dollars?|hkd", "HKD", "Hongkong-Dollar"], ["singapur-?\\s?dollars?|sgd", "SGD", "Singapur-Dollar"],
    ["(?:us-?\\s?)?dollars?|usd|\\$", "USD", "Dollar"], ["euros?|eur|€", "EUR", "Euro"], ["(?:britische )?pfund|gbp|£", "GBP", "Pfund"], ["(?:schweizer )?franken|chf|sfr", "CHF", "Franken"], ["yen|jpy|¥", "JPY", "Yen"], ["zloty|pln", "PLN", "Zloty"],
    ["danische[nr]? kronen?|dkk", "DKK", "dänische Kronen"], ["schwedische[nr]? kronen?|sek", "SEK", "schwedische Kronen"], ["norwegische[nr]? kronen?|nok", "NOK", "norwegische Kronen"], ["tschechische[nr]? kronen?|czk", "CZK", "tschechische Kronen"], ["won|krw", "KRW", "Won"]];
  const ANY = CUR.map(c => c[0]).join("|"), NUM = "\\d{1,3}(?:[.\\s]\\d{3})+(?:,\\d+)?|\\d+(?:[.,]\\d+)?";
  const RE_FROM = new RegExp(`(?:^|[^\\w.,])(${NUM})\\s*(${ANY})(?![a-z])`), RE_TO = new RegExp(`\\b(?:in|nach|zu)\\s+(${ANY})(?![a-z])`);
  const curOf = w => { const c = CUR.find(([re]) => new RegExp(`^(?:${re})$`).test(w)); return c ? { id: c[1], n: c[2] } : null; };
  /** „Wie viel sind 100 Dollar in Euro?“ → { v, from, to } */
  function parseConvert(low) {
    const m = RE_FROM.exec(low), t = RE_TO.exec(low);
    if (!m || (!t && !/(umrechn|umgerechnet|wie ?viel (sind|ist|waren)|was sind|wechselkurs)/.test(low))) return null;
    const v = parseNum(m[1]), from = curOf(m[2]), to = t ? curOf(t[1]) : curOf(from && from.id === "EUR" ? "dollar" : "euro");
    return fin(v) && v > 0 && from && to && from.id !== to.id ? { v, from, to } : null;
  }
  // Kontostände ansagen: „Auf dem Girokonto liegen 1.200 Euro“. Nur mit einem Wort, das einen Stand beschreibt – sonst ist es eine Buchung.
  const KONTO = [["giro ?konto|kontostand|bankkonto", "konto", "Girokonto"], ["tagesgeld(?:konto)?", "spar", "Tagesgeld"], ["sparbuch|sparkonto", "spar", "Sparbuch"], ["notgroschen|reserve", "spar", "Notgroschen"], ["festgeld", "spar", "Festgeld"],
    ["bitcoins?", "etf", "Bitcoin"], ["kryptos?|kryptowahrungen", "etf", "Krypto"], ["bausparer|bausparvertrag", "vorsorge", "Bausparer"], ["lebensversicherung", "vorsorge", "Lebensversicherung"], ["pensionsvorsorge|vorsorge", "vorsorge", "Vorsorge"],
    ["wohnung", "immo", "Wohnung"], ["haus|immobilie", "immo", "Haus"], ["grundstuck", "immo", "Grundstück"], ["auto", "sache", "Auto"], ["motorrad", "sache", "Motorrad"], ["schmuck|wertsachen|gold", "sache", "Wertsachen"],
    ["kredit|darlehen|schulden", "kredit", "Kredit"]];
  const STAND = /\b(liegen|liegt|sind|steht|stehen|betragt|habe|hab|haben|hat|drauf|kontostand|stand)\b/, WERT = /\bwert\b/, OFFEN = /\b(offen|offene[nr]?|schulde|schulden|rest|restschuld|noch)\b/;
  const BUCHUNG = /(gelegt|uberw|einzahl|eingezahlt|ubertrag|gespart|zuruckgelegt|genommen|abgebucht|abgehob|abheb|gezahlt|bezahlt|ausgegeben|gekauft|verkauf|bekommen|erhalten|monatlich|\b(jeden|pro|im) monat|\brate|\bfur\b)/;
  /** Ein Kontostand oder Vermögenswert mit genau einem Betrag → { k, n, a } */
  function parseAccount(t, low, amounts) {
    if (/\?\s*$/.test(t) || BUCHUNG.test(low)) return null;
    const c = KONTO.find(([re]) => new RegExp(`\\b(?:${re})\\b`).test(low)), am = amounts(t);
    if (!c || am.length !== 1) return null;
    const ok = c[1] === "kredit" ? OFFEN.test(low) : c[1] === "immo" || c[1] === "sache" ? WERT.test(low) : STAND.test(low) || WERT.test(low);
    return ok ? { k: c[1], n: c[2], a: am[0].v } : null;
  }
  // Jahre auch als Wort: „vor zehn Jahren“, „auf fünf Jahre“
  const WORT = { ein: 1, eine: 1, einem: 1, einen: 1, zwei: 2, drei: 3, vier: 4, funf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, zwolf: 12, funfzehn: 15, zwanzig: 20, funfundzwanzig: 25, dreissig: 30, vierzig: 40, funfzig: 50 };
  const JAHRE = `(\\d{1,2}|${Object.keys(WORT).sort((a, b) => b.length - a.length).join("|")})\\s*jahr(?:en?)?\\b`, zahlwort = w => WORT[w] || Number(w);
  /** „Kredit 10.000 Euro, 5 Jahre, 6 Prozent“ → { a, z, y, guess } */
  function parseLoan(t, low, amounts) {
    if (!/\b(kredit|darlehen|hypothek|finanzier\w*)\b/.test(low)) return null;
    const z = /(\d+(?:[.,]\d+)?)\s*(?:%|prozent)/.exec(low), y = new RegExp(`\\b${JAHRE}`).exec(low), mo = /\b(\d{1,3})\s*monate?n?\b/.exec(low);
    const a = amounts(t.replace(/\d+(?:[.,]\d+)?\s*(?:%|Prozent)/gi, " ").replace(/\d{1,3}\s*(?:Jahre?n?|Monate?n?)\b/gi, " ")).map(x => x.v).sort((p, q) => q - p)[0];
    if (!(a >= 100) || !(z || y || mo || /\b(kostet|rate|zinsen|rechne|aufnehm|nehm)/.test(low))) return null;
    const rate = z ? parseNum(z[1]) : 6, years = y ? zahlwort(y[1]) : mo ? Number(mo[1]) / 12 : 5;
    return rate >= 0 && rate <= 40 && years > 0 && years <= 50 ? { a, z: rate, y: years, guess: [z ? "" : "6 Prozent Zinsen", y || mo ? "" : "5 Jahre"].filter(Boolean) } : null;
  }
  /** „Was wäre, wenn ich vor 20 Jahren begonnen hätte?“ → Jahre */
  function parseTime(low) {
    const m = new RegExp(`\\b(?:vor|seit)\\s+${JAHRE}`).exec(low), n = m ? zahlwort(m[1]) : null, ok = n >= 1 && n <= 60;
    if (/zeitmaschine/.test(low)) return ok ? n : 20;
    return ok && /(begonnen|angefangen|gestartet|investiert|gespart|eingestiegen|angelegt)/.test(low) ? n : null;
  }

  function make({ T, eur, reply, scene, fills, PR, ready, findHolding, nm }) {
    const R = () => window.DTD.rechner, e0 = v => eur(v, false, 0);
    const wait = (p, ms = 4000) => Promise.race([Promise.resolve(p).catch(() => null), new Promise(r => setTimeout(r, ms))]);

    // ---------- Vermögen ----------
    function netBeats(first = "") {
      const n = R().net(), g = n.groups, beats = [];
      const rows = [["Verfügbar", g.cash], ["Angelegt", g.invest], ["Gebunden", g.fixed], ["Schulden", g.debt]].filter(x => x[1] > 0);
      beats.push({ s: `${first}${T("Ihnen", "Dir")} gehören ${n.wait ? "ohne das Depot" : "zusammen"} ${e0(n.sum)}${g.debt > 0 ? `, die ${e0(g.debt)} Schulden sind schon abgezogen` : ""}.`, h: n.wait ? '<p class="small muted">Die Kurse laden noch.</p>' : "", p: PR.bars(rows.map(([name, v]) => ({ name, v, t: e0(v), over: name === "Schulden" }))), k: "rechnung", src: "Nettovermögen", m: n.sum < 0 ? "strict" : "happy" });
      if (n.spend) {
        const need = n.spend.v * 3 - g.cash;
        beats.push(n.months === null ? { s: `Eine Reserve sehe ich noch nicht. Drei Monatsausgaben wären ${e0(n.spend.v * 3)}. Die kommen vor jeder neuen Aktie.`, ev: ["reserve"], k: "rat", m: "strict" }
          : need > 0 ? { s: `Die Reserve reicht ${fmt(n.months, 1)} Monate. Bis zu drei Monaten fehlen ${e0(need)}. Erst auffüllen, dann wieder Aktien.`, ev: ["reserve"], k: "rat", m: "strict" }
            : n.months > 8 ? { s: `Die Reserve reicht ${fmt(n.months, 0)} Monate. Sicher ist das, aber die Inflation nagt mit. Der Teil über sechs Monaten dürfte ruhig arbeiten.`, ev: ["reserve"], k: "rat", m: "wink" }
              : { s: `Die Reserve reicht ${fmt(n.months, 1)} Monate. So schläft man gut.`, ev: ["reserve"], k: "rat", m: "happy" });
      }
      beats[beats.length - 1].go = [["Alles ansehen", "netto"]];
      return beats;
    }
    async function netView() {
      await ready();
      if (R().net().empty) return reply(`${T("Ihr", "Dein")} Vermögen kenne ich noch nicht. ${T("Sagen Sie", "Sag")} mir, was wo liegt, dann zähle ich zusammen und merke mir jeden Monat den Stand.`, fills("Auf dem Girokonto liegen 1.200 Euro", "Am Sparbuch liegen 5.000 Euro", "Beim Kredit sind noch 8.000 Euro offen"), { m: "wink", go: [["Selbst eintragen", "netto"]] });
      return scene(netBeats(), { ask: [["Noch frei diesen Monat?", "free"], ["Mein Risiko", "risk"]] });
    }
    async function netAdd(e) {
      await ready();
      const r = R(), key = s => s.toLowerCase(), old = r.net().items.find(i => i.k === e.k && (key(i.n) === key(e.n) || key(i.n) === key(r.KINDS[e.k].n)));
      if (old) r.setItem(old.id, e.a); else if (!r.addItem(e, true)) return reply("Mehr Posten passen nicht in die Liste.", "", { m: "concern", go: [["Nettovermögen", "netto"]] });
      // Der Stand vom Girokonto gilt auch im Haushaltsbuch: Von dort rechnet „Was kommt“ bis zum Gehalt weiter
      const B = window.DTD.budget, home = e.k === "konto" && B && (B.list().length || B.fixed().length) && !!B.setBalance(e.a);
      return scene(netBeats(`${e.n} ${old ? "ist jetzt auf" : "notiert mit"} ${eur(e.a)}. `), { ask: [home ? ["Was kommt bis zum Gehalt?", "ahead"] : ["Noch frei diesen Monat?", "free"]] });
    }

    // ---------- Währung, Kredit, Verkauf, Dividenden ----------
    async function convertView({ v, from, to }) {
      await wait(S.get("fx") ? null : S.load("fx"));
      const x = R().convert(v, from.id, to.id), fx = S.get("fx");
      if (x === null) return reply("Dafür fehlt mir gerade der Wechselkurs. Gleich noch einmal versuchen.", "", { m: "concern" });
      R().prefill("kurs", { a: v, from: from.id, to: to.id });
      const day = fx && fx.last ? new Date(`${fx.last}T12:00:00Z`).toLocaleDateString("de-AT", { day: "numeric", month: "long" }) : "";
      return reply(`${fmt(v, v % 1 ? 2 : 0)} ${from.n} sind rund ${fmt(x, x >= 1000 ? 0 : 2)} ${to.n}.`, "", { more: `Das ist der Kurs der EZB${day ? ` vom ${day}` : ""}. Bank und Broker schlagen etwas auf.`, k: "rechnung", src: "Kurs der EZB", m: "happy", end: [["Währungsrechner", "go:rc-kurs"]] });
    }
    function loanView({ a, z, y, guess }) {
      const x = R().loan(a, z, y), extra = Math.max(10, Math.round(x.pay * 0.2 / 10) * 10), e = R().loan(a, z, y, extra).extra;
      R().prefill("kredit", { a, z, y, e: 0 });
      const dauer = y % 1 ? `${Math.round(y * 12)} Monate` : `${fmt(y, 0)} ${y === 1 ? "Jahr" : "Jahre"}`;
      return scene([
        { s: `${e0(a)} auf ${dauer} zu ${fmt(z, z % 1 ? 1 : 0)} Prozent: Das sind ${eur(x.pay, false, 2)} im Monat und zusammen ${e0(x.interest)} Zinsen.`, h: guess.length ? `<p class="small muted">Angenommen: ${guess.join(" und ")}.</p>` : "", k: "rechnung", src: "gleichbleibende Raten", m: "neutral" },
        { s: `${T("Zahlen Sie", "Zahlst du")} ${e0(extra)} im Monat mehr, ist er ${e.sooner === 1 ? "einen Monat" : `${e.sooner} Monate`} früher weg und spart ${e0(e.saved)} Zinsen.`, more: "Für Urlaub oder Handy würde ich nie einen Kredit nehmen. Erst sparen, dann kaufen.", k: "rat", m: "strict" },
      ], { ask: [["Kreditrechner", "go:rc-kredit"], ["Was ist noch frei?", "free"]] });
    }
    async function sellView(sym) {
      const snap = await ready(), r = snap.rows.find(x => x.sym === sym);
      if (!r || !r.eur || !(r.qty > 0)) return reply("Dafür brauche ich Stückzahl und Kaufpreis im Depot.", "", { m: "concern", go: [["Depot", "portfolio"]] });
      const Y = window.DTD.pfYear ? window.DTD.pfYear() : null, s = R().sell(r.qty, r.eur.value / r.qty, r.eur.cost / r.qty, 1, Y ? Y.net : null), loss = s.gain < 0, year = new Date().getFullYear();
      R().prefill("verkauf", { sym, for: null, q1: null, p1: null });
      return scene([
        { s: `${T("Verkaufen Sie", "Verkaufst du")} ${nm(r)} ganz, bleiben rund ${e0(s.net)}.`, h: `<p class="small muted">${loss ? "Verlust" : "Gewinn"} <b class="${loss ? "down" : "up"}">${eur(s.gain, true, 0)}</b>${s.tax > 0 ? ` · KESt ${e0(s.tax)}` : s.tax < 0 ? ` · KESt zurück ${e0(-s.tax)}` : ""} · Gebühr ${eur(s.fee)}</p>`, k: "rechnung", src: "KESt 27,5 %, Schätzung", m: loss ? "concern" : "happy" },
        { s: loss ? `Der Verlust zählt nur gegen Gewinne und Dividenden aus ${year}. Ins nächste Jahr mitnehmen geht nicht.` : s.tax > 0 ? `Gab es heuer schon Verluste, sinkt die Steuer von ${e0(s.tax)}.` : `Steuer fällt keine an, weil Verluste aus ${year} den Gewinn schon decken.`, k: "steuer", m: "neutral" },
      ], { ask: [["Teilverkauf rechnen", "go:rc-verkauf"], [`Was sagst du zu ${nm(r)}?`, `say:Was sagst du zu ${nm(r)}?`]] });
    }
    // „Wie viele Steuern zahle ich?“ – der Satz, der Stand laut Journal und wer die Steuer abführt
    async function taxView() {
      const snap = await ready();
      await wait(S.get("wealth") ? null : S.load("wealth"));
      const Y = window.DTD.pfYear ? window.DTD.pfYear() : null, year = new Date().getFullYear(), tax = Y ? Math.max(0, Y.net) * 0.275 : 0;
      const top = snap.rows.filter(r => r.eur && r.qty > 0 && r.eur.gain > 0).sort((a, b) => b.eur.gain - a.eur.gain)[0];
      return scene([
        { s: "Vom Gewinn gehen 27,5 Prozent an das Finanzamt, bei Aktien, ETFs und Dividenden. Der Einsatz selbst wird nicht besteuert.", k: "steuer", m: "neutral" },
        Y ? { s: Y.net > 0 ? `Laut Journal ${T("haben Sie", "hast du")} ${year} bisher ${e0(Y.net)} Gewinn gemacht. Das sind rund ${e0(tax)} Steuer.` : Y.net < 0 ? `Laut Journal ${T("steht für Sie", "steht für dich")} ${year} bisher ein Verlust von ${e0(-Y.net)}. Steuer fällt damit noch keine an.` : `Laut Journal stehen Gewinne und Verluste ${year} genau bei null.`,
          h: `<p class="small muted">Gewinne ${eur(Y.gain, true, 0)} · Verluste ${eur(Y.loss, true, 0)}</p>`, k: "rechnung", src: "Schätzung", m: Y.net > 0 ? "happy" : "neutral" } : null,
        { s: `Trade Republic und neue Konten bei Scalable Capital ziehen die Steuer selbst ab. Verluste zählen nur bis Jahresende: Am 1. Jänner fängt die Rechnung neu an.`, k: "steuer", m: "wink" },
      ].filter(Boolean), { ask: [["Steuer-Schätzer", "go:pfTax"], ...(top ? [[`Was bleibt von ${nm(top)}?`, `say:Was bleibt nach Steuer, wenn ich ${nm(top)} verkaufe?`]] : [["Was heißt steuereinfach?", "say:Was heißt steuereinfach?"]])] });
    }
    async function dividendView() {
      const snap = await ready();
      await wait(S.get("fund") ? null : S.load("fund"));
      if (!snap.rows.some(r => r.eur)) return reply(`Dafür brauche ich ${T("Ihr", "dein")} Depot mit Stückzahlen.`, "", { m: "wink", go: [["Depot", "portfolio"]] });
      const d = R().dividends(R().yields()), pay = d.rows.filter(r => r.gross > 0), c = v => (v < 100 ? 2 : 0);
      if (!pay.length) return reply(`Soweit ich sehe, zahlt ${T("Ihr", "dein")} Depot derzeit keine Dividende.`, d.missing ? `<p class="small muted">Für ${d.missing} ${d.missing === 1 ? "Wert" : "Werte"} fehlt die Rendite. Sie lässt sich im Rechner eintragen.</p>` : "", { more: "Das ist kein Nachteil: Am Tag der Ausschüttung fällt der Kurs um etwa denselben Betrag.", ev: ["dividende"], m: "wink", end: [["Dividenden-Rechner", "go:rc-dividende"]] });
      return scene([
        { s: `${T("Ihr", "Dein")} Depot schüttet voraussichtlich ${eur(d.gross, false, c(d.gross))} im Jahr aus${d.sure ? `, nach Steuer bleiben etwa ${eur(d.net, false, c(d.net))}` : ""}.`, h: d.missing ? `<p class="small muted">Für ${d.missing} ${d.missing === 1 ? "Wert" : "Werte"} fehlt die Rendite, sie zählen nicht mit.</p>` : "", p: PR.bars(pay.slice(0, 5).map(r => ({ sym: r.sym, name: nm(r), v: r.gross, t: eur(r.gross, false, c(r.gross)) }))), k: "data", src: "Rendite der letzten 12 Monate", m: "happy" },
        { s: "Geschenkt ist das nicht: Am Tag der Ausschüttung fällt der Kurs um etwa denselben Betrag.", ev: ["dividende"], m: "wink" },
      ], { ask: [["Dividenden-Rechner", "go:rc-dividende"], ["Lohnen sich Dividenden?", "t:dividenden"]] });
    }

    // ---------- Zeitmaschine ----------
    async function timeView(years) {
      await wait(S.get("history") ? null : S.load("history"));
      const H = S.get("history"), Z = window.DTD.zeit, p0 = window.DTD.sparplanGet ? window.DTD.sparplanGet() : {};
      if (!H || !Z) return reply("Die Börsengeschichte lädt gerade nicht. Gleich noch einmal versuchen.", "", { m: "concern" });
      const p = { start: fin(p0.start) ? p0.start : 0, rate: fin(p0.rate) && p0.rate > 0 ? p0.rate : 200, years }, F = Z.runs(H.x, p), paid = p.start + p.rate * 12 * years, s = Z.summary(F, paid), dd = Z.path(H.x, p, s.late).dd;
      return scene([
        { s: `Vor ${years === 1 ? "einem Jahr" : `${years} Jahren`} begonnen, mit ${e0(p.rate)} im Monat: Aus ${e0(paid)} wären ${e0(F[s.late])} geworden, in heutiger Kaufkraft.`, h: `<p class="small muted">US-Aktien samt Dividenden, vor Kosten und Steuer${p.start > 0 ? `, mit ${e0(p.start)} zu Beginn` : ""}</p>`, k: "rechnung", src: "Daten von Robert Shiller", m: F[s.late] >= paid ? "happy" : "concern" },
        { s: `Unterwegs fielen die Kurse einmal um ${fmt(dd, 0)} Prozent. Wer da verkauft hat, war raus.`, p: PR.bars([{ name: "Schlechtester Start", v: F[s.worst], t: e0(F[s.worst]), ref: paid }, { name: "Mittlerer Start", v: F[s.median], t: e0(F[s.median]), ref: paid }, { name: "Bester Start", v: F[s.best], t: e0(F[s.best]), ref: paid }], { refText: "Strich = eingezahlt" }), k: "rechnung", src: `${fmt(s.n, 0)} mögliche Starts seit 1871`, m: "neutral" },
        { s: "Die USA waren allerdings ein Glücksfall. In vielen anderen Ländern lief es über Jahrzehnte schlechter. Darum weltweit streuen.", ev: ["langfrist", "heimat"], m: "wink" },
      ], { ask: [["Zeitmaschine öffnen", "go:zeitmaschine"], ["Was wird aus meinem Sparplan?", "t:zinseszins"]] });
    }

    // ---------- Depot-Risiko (modell.js) ----------
    async function riskBeats(snap) {
      const M = window.DTD.model;
      if (!M) return null;
      await wait(M.get() ? null : M.load());
      if (!M.get()) return null;
      const D = M.depot(), b = M.basket(D.list), w = M.world();
      if (!b || !b.rows.length) return null;
      const bad = M.low(b.vol), base = w ? M.item(w).e : null, top = b.rows[0], name = sym => { const r = snap.rows.find(x => x.sym === sym); return r ? nm(r) : sym; };
      const beats = [{ s: `${T("Ihr", "Dein")} Depot schwankt um rund ${fmt(b.vol, 0)} Prozent im Jahr${base ? `, ein Welt-ETF um ${fmt(base, 0)}` : ""}. In etwa einem von zwanzig Monaten ${D.known ? `sind ${e0(-bad / 100 * b.value)} oder mehr weg` : `geht es um ${fmt(-bad, 0)} Prozent oder mehr hinunter`}.`,
        h: b.left >= 0.5 ? `<p class="small muted">${fmt(b.left, 0)} % des Geldes stecken in Werten ohne Daten und zählen nicht mit.</p>` : "", k: "rechnung", src: "Kurse der letzten 4 Jahre", m: base && b.vol > base * 1.7 ? "strict" : "neutral" }];
      if (b.rows.length > 1) beats.push({ s: `Am meisten Unruhe bringt ${name(top.sym)}: ${fmt(top.money, 0)} Prozent vom Geld${top.risk > top.money * 1.1 ? ", aber" : " und"} ${fmt(top.risk, 0)} Prozent vom Risiko. Zusammen streut das Depot nur wie ${fmt(b.bets, b.bets < 9.95 ? 1 : 0)} unabhängige Werte.`,
        p: PR.bars(b.rows.slice(0, 6).map(r => ({ sym: r.sym, name: name(r.sym), v: r.risk, t: `${fmt(r.risk, 0)} %`, ref: r.money })), { refText: "Balken = Anteil am Risiko, Strich = Anteil am Geld" }), ev: ["streuen", "anzahl"], k: "rechnung", m: top.risk >= 35 ? "strict" : "neutral" });
      return beats;
    }
    /** Preis in Arbeitszeit: „Das sind rund 8 Stunden Arbeit.“ */
    function hoursSay(a, netto) {
      const std = R() ? R().hours() : 38.5, h = netto > 0 && std > 0 ? a / (netto / (std * 52 / 12)) : null;
      return h !== null && h >= 1 ? `Dafür ${T("arbeiten Sie", "arbeitest du")} rund ${h < 1.5 ? "eine Stunde" : `${fmt(h, 0)} Stunden`}.` : "";
    }

    function intent(t, low) {
      if (!R()) return null;
      const B = window.DTD.budget, amounts = B ? B.amounts : () => [], num = /\d/.test(low);
      const c = num ? parseConvert(low) : null, y = parseTime(low);
      if (c) return () => convertView(c);
      if (y && window.DTD.zeit) return () => timeView(y);
      if (/verkauf/.test(low) && /(\bbleib|steuer|\bkest\b|\bnetto\b|auszahl|bekomm|\bkrieg)/.test(low)) { const h = findHolding(t); if (h) return () => sellView(h.sym); }
      if (!num && /(steuern?\b|\bkest\b|finanzamt)/.test(low) && !/(einkommen|lohn|umsatz|mehrwert|kfz|auto|grund|erb|kirchen)\w*.?steuer|steuerberat|ausgleich/.test(low) && /^(wie|was|wann|muss|zahl|welche|wer|wo|gibt|fall)/.test(low)) return () => taxView();
      if (/\bdividenden?\b/.test(low) && /(wie ?viel|wieviel|bekomm|krieg|erwart|meine dividende)/.test(low) && !num) return () => dividendView();
      const a = num ? parseAccount(t, low, amounts) : null, l = num ? parseLoan(t, low, amounts) : null;
      if (a) return () => netAdd(a);
      if (l) return () => loanView(l);
      if (!num && /(nettovermogen|gesamtvermogen|\bmein(em|es)? (gesamtes |ganzes )?vermogen\b|wie ?viel (besitze|habe) ich (insgesamt|gesamt|zusammen|wirklich)|wie ?viel besitze ich|was gehort mir|was besitze ich|wie reich bin ich|wie lange reicht|kontostand|wie ?viel ist (auf|am) )/.test(low)) return () => netView();
      return null;
    }
    return { intent, netView, taxView, riskBeats, hoursSay };
  }
  window.DTD.miaRechnen = { make, parseConvert, parseAccount, parseLoan, parseTime };
})();
