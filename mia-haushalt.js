// ---------- Mia im Haushalt: bis zum Gehalt, Abos kündigen, Rückblick, Monat planen, Absetzbares ----------
// Baut nur die Gedanken für die Bühne. Gerechnet wird in budget.js, budget-look.js und kuendigen.js, mit denselben Zahlen wie auf der Seite
// „Haushalt“. Alles bleibt im Browser. Mia kündigt nichts selbst: Sie zeigt den offiziellen Weg und merkt sich das Ende.
(() => {
  const MON = ["janner|januar|janer", "februar|feber", "marz", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "dezember"];
  const DEPOT = /\b(depots?|aktien?|borsen?|markte?|etfs?|kurse?|portfolio|watchlist)\b/;
  const LOHN = "(?:gehalt|gehaltstag|lohn|pension|zahltag|geldeingang)";
  // Wörter, die in „Wie kündige ich mein Abo bei …?“ nicht zum Namen gehören (klein, ohne Umlaute)
  const FUELL = new Set("wie wo was wann kann konnte muss soll will mochte wurde ich wir du mir mich uns bitte hilf helfen zeig sag am besten schnell einfach wieder endlich jetzt heute mein meine meinen meinem meiner unser unsere unseren das der die den dem ein eine einen einem abo abos abonnement abonnements vertrag vertrage mitgliedschaft bei beim von vom fur zu zum um aus raus mit und denn eigentlich geht gehts es man los loswerden werden werde gekundigt welche welches welchen weg oder behalten hab habe haben schon bereits ist gemacht".split(" "));

  // „letzten Monat“, „im Oktober“, „mein Jahr“ → { kind, k }; heute als JJJJ-MM-TT. Ohne Angabe der laufende Zeitraum, in dessen ersten Tagen der davor
  function parseSpan(low, today) {
    const y = +today.slice(0, 4), m = +today.slice(5, 7), d = +today.slice(8), last = /\b(letzt|vergangen|vorig)\w*\b|\bvor(monat|jahr)\w*\b/.test(low), now = /\b(dies|heurig|laufend|aktuell)\w*\b/.test(low);
    const mi = MON.findIndex(re => new RegExp(`\\b(?:${re})\\b`).test(low)), yr = /\b(20\d\d)\b/.exec(low);
    if (mi >= 0) { const k = (yr ? (+yr[1] - y) * 12 : mi + 1 > m ? -12 : 0) + mi + 1 - m; return k <= 0 ? { kind: "m", k } : null; }
    if (yr) return +yr[1] <= y ? { kind: "y", k: +yr[1] - y } : null;
    if (/jahr|\bheuer\b/.test(low)) return { kind: "y", k: last || (!now && m === 1 && !/\bheuer\b/.test(low)) ? -1 : 0 };
    if (/quartal/.test(low)) return { kind: "q", k: last ? -1 : 0 };
    return { kind: "m", k: last || (!now && d <= 5) ? -1 : 0 };
  }
  // Zwischen „wie war“ und dem Zeitraum stehen nur Füllwörter: „Wie war Apple im Dezember?“ meint die Aktie
  const WIE_WAR = new RegExp(`\\b(?:wie (?:war|lief|ist|lauft)|zeig\\w*(?: mir)?)(?: (?:der|den|die|das|mein\\w*|unser\\w*|dies\\w*|letzt\\w*|vergangen\\w*|vorig\\w*|laufend\\w*|im|in|mir|bisher|so|denn|eigentlich|es|bitte|mal|ganz\\w*))* (?:monat|jahr|quartal|20\\d\\d|${MON.join("|")})\\b`);
  const AHEAD = [new RegExp(`\\bbis (?:zum|zur) (?:nachsten )?${LOHN}\\b`), /\b(?:was|welche\w*|wie ?viel)\b.{0,24}\b(?:geht|gehen|kommt|kommen|wird|werden)\b.{0,20}\bnoch\b.{0,16}\b(?:ab|weg|abgebucht|fallig|herein)\b/, /\bwelche (?:zahlungen|abbuchungen|rechnungen)\b/, /\breicht (?:mein|das|unser)\w* (?:geld|konto|gehalt)\b/,
    /\bkomm\w* (?:ich|wir) (?:bis|uber den) monat/, /\b(?:nachste|kommende|anstehende|fallige)\w* (?:zahlung|abbuchung|rechnung|fixkosten)/, new RegExp(`\\bwann (?:kommt|ist|krieg\\w*|bekomm\\w*)\\b.{0,12}\\b${LOHN}\\b`)];
  // Aus „mein Netflix-Abo“ wird „Netflix“, aus „Handyvertrag“ „Handyvertrag“, solange sonst kein Name dasteht
  function nameIn(t) {
    const W = t.replace(/[?!.„“"',;:()]+/g, " ").split(/\s+/).filter(Boolean).map(w => ({ w: w.replace(/-(?:abo|vertrag|mitgliedschaft)s?$/i, ""), f: fold(w) })).filter(x => !FUELL.has(x.f) && !/^(kundig|abbestell|abmeld)/.test(x.f));
    const own = W.filter(x => !/[a-z](?:abo|abos|vertrag|vertrage|mitgliedschaft)$/.test(fold(x.w)));
    return (own.length ? own : W).map(x => x.w).join(" ").slice(0, 60);
  }
  // „Handyvertrag“, „Fitnessabo“, „Strom“: eine Art von Vertrag, noch kein Anbieter
  const ART = /^(handy|mobilfunk|internet|festnetz|strom|gas|energie|fitness|gym|versicherung)s?(vertrag|abo|tarif|anbieter|studio|center|rechnung|mitgliedschaft)?$/;
  /** Was gemeint ist → { a: "ahead"|"cancel"|"review"|"plan"|"deduct", … } oder null */
  function parse(t, low, today) {
    const num = /\d/.test(low.replace(/\b20\d\d\b/g, ""));
    if (/\b(kundig\w*|abbestell\w*|abmeld\w*)\b/.test(low) || (/\b(loswerden|los werden)\b/.test(low) && /\b(abos?|vertrag\w*|mitgliedschaft)\b/.test(low))) {
      return { a: "cancel", q: nameIn(t), ask: /\bsoll(?:te)? (?:ich|wir)\b/.test(low) };
    }
    if (/^(?:ich |wir )?(?:hab\w* )?.{2,40}\bgekundigt\b/.test(low) && !DEPOT.test(low) && !num) return { a: "cancel", q: nameIn(t), done: true };
    if (/\b(absetz\w*|absetzbar\w*|steuerausgleich|arbeitnehmerveranlagung|werbungskosten)\b|\bsteuer gemerkt\b/.test(low) && !DEPOT.test(low) && !/verlust/.test(low)) return { a: "deduct" };
    if (!num && !DEPOT.test(low) && !/\bwie lange\b/.test(low) && AHEAD.some(re => re.test(low))) return { a: "ahead" };
    if (!num && !DEPOT.test(low) && (/\b(monat|budget|haushalt|haushaltsbuch|haushaltsbudget|ausgaben)\b.{0,16}\b(planen|einrichten|erstellen|anlegen|aufstellen)\b|\bhaushaltsplan\b/.test(low) || /\b(plan|plane|erstell\w*|richte?)\b.{0,18}\b(monat|budget|haushalt)\b/.test(low))) return { a: "plan" };
    if (!num && !DEPOT.test(low) && !/\bwoche/.test(low) && (/\b(monats|jahres|quartals)?ruckblick\b/.test(low) || WIE_WAR.test(low))) { const s = parseSpan(low, today); return s && { a: "review", ...s }; }
    return null;
  }
  const fold = s => window.DTD.budget.fold(s);

  function make({ T, eur, reply, scene, fills, PR, zahl, cap }) {
    const B = window.DTD.budget, K = () => window.DTD.kuendigen, SRC = { k: "data", src: "Haushaltsbuch" }, e0 = v => eur(v, false, 0), name = f => f.n || B.label(f.t, f.c);
    const mal = n => { const w = zahl(n); return /\d/.test(w) ? `${w}-mal` : `${w}mal`; };
    const day = iso => { const n = B.gapDays(iso, B.today()); return n === 0 ? "heute" : n === 1 ? "morgen" : `am ${new Date(`${iso}T12:00:00`).toLocaleDateString("de-AT", { day: "numeric", month: "long" })}`; };
    const act = (attr, text, ghost) => `<button type="button" class="mia-act${ghost ? " ghost" : ""}" ${attr}>${text}</button>`, a = (u, t) => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${t}</a>`;

    // ---------- Was bis zum Gehalt noch kommt ----------
    function aheadView() {
      const o = B.outlook(), P = o.pay, L = o.list.filter(f => f.t === "out"), until = P ? `${window.DTD.budgetFix.till(P)} ${day(P.d)}` : "bis Monatsende", R = B.reserve(), later = R.later, soon = R.list.find(f => f.left === 1 && !L.some(x => x.id === f.id)), beats = [];
      if (!B.fixed().length && !o.bal) return reply(`Dafür brauche ich die festen Zahlungen: Gehalt, Miete, Abos. ${T("Sagen Sie", "Sag")} sie mir, oder ${T("planen Sie", "plan")} den Monat in drei Schritten.`, fills("Gehalt 2.300 jeden Monat am 28.", "Miete 750 jeden Monat am 1."), { btn: [act('data-bs="open"', "Monat planen")], m: "wink" });
      const rows = L.slice(0, 5).map(f => ({ name: `${name(f)}, ${day(f.d)}`, v: f.a, t: eur(f.a, false, f.a % 1 ? 2 : 0) }));
      beats.push(L.length ? { s: `${cap(until)} gehen noch ${e0(o.out)} ab${L.length > 1 ? `, in ${zahl(L.length)} Zahlungen` : ""}. Als Nächstes kommt ${name(L[0])}, ${day(L[0].d)}.`, p: PR.bars(rows), ...SRC }
        : { s: `${cap(until)} ist nichts mehr fällig.`, m: "happy", ...SRC });
      if (o.bal) {
        const low = o.free < 0, w = window.DTD.budgetLook.forecast(o);
        beats.push({ s: low ? `Am Konto fehlen dafür ${e0(-o.free)}.${o.buf ? ` Der Puffer von ${e0(o.buf)} ist dabei schon eingerechnet.` : ""}` : `Frei sind damit ${e0(o.free)}, das sind ${e0(o.perDay)} am Tag${o.days > 1 ? ` für ${zahl(o.days)} Tage` : ""}.${o.short ? ` Beim üblichen Tempo ist das Konto ${day(o.short)} leer.` : ""}`, p: w ? `<div class="mp">${w}</div>` : "",
          h: o.bal.old ? `<p class="small muted">Der Kontostand ist schon länger nicht erneuert.</p>` : "", ...SRC, m: low || o.short ? "strict" : "happy" });
      } else beats.push({ s: `Was davon wirklich frei ist, weiß ich erst mit dem Kontostand. ${T("Sagen Sie", "Sag")} ihn mir einmal, danach läuft er mit jedem Eintrag mit.`, h: fills("Auf dem Girokonto liegen 1.200 Euro"), m: "wink" });
      if (soon) beats.push({ s: `Kurz danach kommt noch ${name(soon)}, ${day(soon.next)}, mit ${e0(soon.a)}.`, m: "concern", ...SRC });
      if (later.length) beats.push({ s: `Für ${later.length === 1 ? name(later[0]) : "seltene Zahlungen"} gehören ab jetzt ${e0(Math.ceil(R.need))} im Monat zur Seite. ${later.length === 1 ? "Fällig" : `Zuerst ${name(later[0])}, fällig`} ${day(later[0].next)} mit ${e0(later[0].a)}.`, k: "rat" });
      return scene(beats, { ask: [["Was ist noch frei?", "free"], ["Fixkosten", "fix"], ["Zum Haushalt", "go:bdFix"]] });
    }

    // ---------- Kündigen ----------
    function cancelView(q = "", done = false, ask = false) {
      const words = ` ${fold(q).replace(/[^a-z0-9+]+/g, " ").trim()} `, F = B.fixed().filter(f => K().can(f)).sort((x, y) => y.monthly - x.monthly);
      let f = q.trim() ? F.find(x => { const k = fold(x.n).replace(/[^a-z0-9+]+/g, " ").trim(); return k && (words.includes(` ${k} `) || (k.length > 3 && words.includes(k)) || k.split(" ").some(w => w.length > 3 && words.includes(` ${w} `))); }) : null;
      const pick = S => reply(`Welches soll weg? Zusammen kosten sie ${e0(S.reduce((s, x) => s + x.monthly, 0) * 12)} im Jahr.`, "", { p: PR.bars(S.map(x => ({ name: name(x), v: x.monthly, t: `${e0(x.monthly * 12)} im Jahr` }))), btn: S.slice(0, 4).map(x => act(`data-kd="open:${esc(x.id)}"`, esc(name(x)), true)), ...SRC, m: "strict" });
      if (!q.trim()) {
        const open = F.filter(x => !x.to && !["kwh", "orf", "ins"].includes(K().find(name(x)).k)).slice(0, 5);
        return open.length ? pick(open) : reply("Welches Abo soll weg? Ich zeige den offiziellen Weg.", fills("Wie kündige ich Netflix?", "Wie kündige ich A1?"), { m: "wink" });
      }
      // Nur die Art genannt: Steht genau ein passender Vertrag in den Fixkosten, ist der gemeint
      if (!f && ART.test(fold(q).trim())) {
        const kind = K().find(q).k, S = F.filter(x => !x.to && K().find(name(x)).k === kind), W = kind === "tel" ? ["A1", "Magenta", "Drei", "spusu"] : kind === "fit" ? ["FITINN", "McFIT"] : [];
        if (S.length > 1) return pick(S.slice(0, 5));
        if (S.length) f = S[0];
        else if (W.length) return reply(kind === "tel" ? "Bei welchem Anbieter?" : "In welchem Studio?", "", { btn: W.map(n => act(`data-kd="name:${n}"`, n, true)), m: "wink" });
      }
      if (done && !f) return reply("Gut. In den Fixkosten steht es nicht, dort ist nichts weiter zu tun.", "", { m: "happy", end: [["Fixkosten", "fix"]] });
      if (done) return reply(f.to ? `${name(f)} ist schon vermerkt, es läuft bis ${day(f.to).replace(/^am /, "")}.` : `Gut gemacht, das spart ${e0(f.monthly * 12)} im Jahr. Bis wann läuft ${name(f)} noch?`, "", { btn: [act(`data-kd="open:${esc(f.id)}"`, f.to ? "Ansehen" : "Ende eintragen")], ...SRC, m: "happy", end: [["Fixkosten", "fix"]] });
      if (!f && !K().can({ t: "out", c: "", n: q })) return reply("Das ist kein Abo. Dafür gelten eigene Fristen, sie stehen im Vertrag.", `<p class="small">Im Zweifel hilft die ${a("https://wien.arbeiterkammer.at/service/musterbriefe/index.html", "Arbeiterkammer")}.</p>`, { m: "neutral" });
      const p = K().find(f ? f.n : q), known = f ? true : K().known(q), n = f ? name(f) : p.n, sw = p.k === "kwh", cost = f ? `${n} kostet ${e0(f.monthly * 12)} im Jahr. ` : "";
      const steps = `<ol class="steps">${p.how.map(s => `<li>${s}</li>`).join("")}</ol>${p.u ? `<p class="small">${a(p.u, p.k === "orf" ? "Voraussetzungen ansehen" : "Offizielle Seite öffnen")}. ${p.w ? `${p.w} ` : ""}Der Weg kann sich ändern, es gilt, was dort steht.</p>` : ""}`;
      return reply(known ? `${cost}${f && f.to ? `Gekündigt ist es schon, es läuft bis ${day(f.to).replace(/^am /, "")}.` : sw ? `Hier ${T("kündigen Sie", "kündigst du")} nicht selbst, das macht der neue Anbieter.` : ask && f ? `Der einfache Test: Im letzten Monat nicht benutzt? Dann weg damit.` : "So geht es."}` : `Zu „${n}“ habe ich keinen geprüften Weg. Meistens klappt es so.`, steps,
        { btn: [f ? act(`data-kd="open:${esc(f.id)}"`, sw ? "Tarife vergleichen" : "Brief und Vertragsende") : p.k === "orf" ? "" : act(`data-kd="name:${esc(n)}"`, sw ? "Tarife vergleichen" : "Brief zum Kopieren")], k: "rat", src: "Stand Dezember 2026", m: known ? "wink" : "neutral", end: [["Fixkosten", "fix"], ["Erinnern", `fill:Erinnere mich am Montag an ${n} kündigen`]] });
    }

    // ---------- Rückblick ----------
    function reviewView(kind = "m", k = 0) {
      const r = window.DTD.budgetLook.review(kind, k), y = kind === "y", mon = B.monthName(B.monthOf(r.from)).split(" ")[0], when = y ? r.from.slice(0, 4) : kind === "q" ? `im ${r.title}` : `im ${mon}${r.from.slice(0, 4) === B.today().slice(0, 4) || B.gapDays(B.today(), r.to) < 200 ? "" : ` ${r.from.slice(0, 4)}`}`;
      if (!r.n) return reply(`${cap(when)} steht nichts im Haushaltsbuch.`, "", { ...SRC, end: [["Auswertung", "budget"]] });
      const C = r.cats.filter(c => c.v > 0), d = r.was && r.was.out ? r.out - r.was.out : null, same = d !== null && Math.abs(d) < Math.max(5, r.was.out * .02), upTo = r.running ? " bis zum gleichen Tag" : "", rest = r.in - r.out, beats = [];
      beats.push({ s: `${cap(when)} sind ${r.running ? "bisher " : ""}${e0(r.out)} hinausgegangen${d === null ? "" : same ? `, etwa gleich viel wie ${r.before}${upTo}` : `, ${e0(Math.abs(d))} ${d < 0 ? "weniger" : "mehr"} als ${r.before}${upTo}`}.`, p: PR.bars(C.slice(0, 5).map(c => ({ name: c.n, v: c.v, t: e0(c.v) }))), ...SRC, m: d !== null && d < 0 && !same ? "happy" : "neutral" });
      const c = r.was && r.was.out ? r.cats.slice().sort((x, z) => Math.abs(z.v - z.was) - Math.abs(x.v - x.was))[0] : null, dv = c ? c.v - c.was : 0, S = r.shops.slice().sort((x, z) => z.n - x.n || z.v - x.v)[0];
      if (c && Math.abs(dv) >= Math.max(20, r.was.out * .03)) beats.push({ s: `Am stärksten verändert hat sich ${c.n}: ${e0(Math.abs(dv))} ${dv < 0 ? "weniger" : "mehr"}.${S && S.n > 2 ? ` Am öftesten ${T("waren Sie", "warst du")} bei ${S.name}, ${mal(S.n)} für zusammen ${e0(S.v)}.` : ""}`, ...SRC, m: dv < 0 ? "happy" : "concern" });
      else if (S && S.n > 2) beats.push({ s: `Am öftesten ${T("waren Sie", "warst du")} bei ${S.name}: ${mal(S.n)}, zusammen ${e0(S.v)}.`, ...SRC });
      if (r.in > 0) beats.push(rest >= 0 ? { s: `${r.running ? "Bisher sind" : "Am Ende sind"} ${e0(rest)} geblieben, das sind ${fmt(rest / r.in * 100, 0)} Prozent der Einnahmen.`, ...SRC, m: "happy" } : { s: `Es sind ${e0(-rest)} mehr hinausgegangen, als hereingekommen sind.`, ...SRC, m: "strict" });
      if (kind !== "q" && r.n >= 8) beats[beats.length - 1].btn = [act(`data-bk="story:${kind}:${k}"`, "Zum Durchblättern")];
      return scene(beats, { ask: [y ? ["Dieser Monat", "review"] : ["Das ganze Jahr", "year"], ["Auswertung", "budget"], ["Zum Haushalt", "go:bdMonate"]] });
    }

    // ---------- Monat planen, Absetzbares ----------
    const planView = () => reply(`Gern, in drei Schritten: Einkommen, feste Zahlungen, Limits. Was übrig bleibt, rechne ich laufend aus.`, "", { btn: [act('data-bs="open"', "Monat planen")], k: "rat", ev: ["budget"], m: "happy", end: [["Was ist noch frei?", "free"], ["Fixkosten", "fix"]] });
    function deductView() {
      const y = +B.today().slice(0, 4), of = n => B.list().filter(e => e.x && +e.d.slice(0, 4) === n), now = of(y), year = now.length || !of(y - 1).length ? y : y - 1, X = of(year), sum = X.reduce((s, e) => s + B.val(e), 0);
      return scene([
        X.length ? { s: `Für ${year} ${X.length === 1 ? "ist eine Ausgabe" : `sind ${zahl(X.length)} Ausgaben`} für die Steuer gemerkt, zusammen ${e0(sum)}.`, p: PR.bars(X.slice(0, 6).map(e => ({ name: e.n || B.label(e.t, e.c), v: B.val(e), t: e0(B.val(e)) }))), ...SRC, m: "happy" }
          : { s: `Gemerkt ist für ${year} noch nichts. ${T("Tippen Sie", "Tipp")} im Haushaltsbuch auf einen Eintrag und ${T("schalten Sie", "schalt")} „Für die Steuer merken“ ein.`, m: "wink" },
        { s: `132 Euro Werbungskosten im Jahr rechnet das Finanzamt Angestellten von selbst an. Erst was darüber liegt, bringt etwas.`, h: `<p class="small">Was zählt, steht im ${a("https://www.bmf.gv.at/dam/jcr:436f8c01-38e0-41bf-b904-c0e62a862bf1/251117_Steuerbuch2026_DE_BF.pdf", "Steuerbuch")}, Hilfe gibt die ${a("https://www.arbeiterkammer.at/10steuertipps", "Arbeiterkammer")}.</p>`},
      ], { ask: [["Auswertung", "budget"], ["Zum Haushalt", "go:bdListe"]] });
    }
    const VIEW = { ahead: aheadView, cancel: x => cancelView(x.q, x.done, x.ask), review: x => reviewView(x.kind, x.k), plan: planView, deduct: deductView };
    function intent(t, low) { const x = B ? parse(t, low, B.today()) : null; return x ? () => VIEW[x.a](x) : null; }
    return { intent, aheadView, cancelView, reviewView, planView, deductView };
  }
  window.DTD.miaHaushalt = { make, parse, parseSpan };
})();
