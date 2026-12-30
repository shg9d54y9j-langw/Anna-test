// ---------- Mias Wissen: geprüfte Belege, kurze Antworten und Schätzfragen ----------
// Fachaussagen macht Mia nur mit Beleg: Studie, Jahr, Beweisstärke, Link. Die meisten Belege stehen in data/wealth.json (jeden
// Monat neu geprüft), der Rest hier – jeweils mit Prüfdatum. Was keine Studie stützt, heißt offen „Einschätzung“ oder
// „Faustregel“; wo sich die Forschung nicht einig ist, sagt sie das dazu. Keine Anlageberatung.
(() => {
  const S = window.DTD.shared;
  const LEVEL = {
    stark: ["stark belegt", "Mehrfach bestätigt oder sehr große Datenmenge."],
    mittel: ["gute Hinweise", "Solide Studie, aber mit Einschränkungen oder noch wenig bestätigt."],
    umstritten: ["Forschung uneinig", "Studien kommen zu verschiedenen Ergebnissen."],
    praxis: ["Faustregel", "In der Praxis bewährt, aber nicht streng bewiesen."],
    amtlich: ["amtliche Zahlen", "Statistik oder Auswertung einer Behörde."],
    rechnung: ["reine Rechnung", "Ergibt sich aus der Mathematik, braucht keine Studie."],
    eigen: ["eigener Test", "Von dieser App an alten Kursen nachgerechnet, von niemandem unabhängig geprüft."],
  };
  const D = "2026-12-28", DOI = (id, t) => [t, `https://doi.org/${id}`];
  // Regel-Test aus model.json (jede Woche neu gerechnet); die Zahlen hier gelten, bis die Datei geladen ist
  const testNow = () => { const m = S.get("model"); return m && m.rule && m.rule.weekly && m.rule.weekly.fix && m.rule.weekly.trail ? m : null; };
  function testText() {
    const m = testNow(), w = m && m.rule.weekly, f = w ? w.fix : { n: 11691, year: 17.6, dd: 29, win: 29 }, t = w ? w.trail : { year: 9, dd: 19 }, from = w ? Math.min(...Object.keys(f.years || { 2009: 1 }).map(Number)) : 2009;
    return `${fmt(f.n, 0)} Käufe nach den Regeln dieser App, Wochenkurse seit ${from}, nach Kosten: Wer den Stop liegen ließ und erst unter dem 200-Tage-Schnitt verkaufte, kam auf ${fmt(f.year, 1)} % im Jahr. Mit eng nachgezogenem Stop waren es ${fmt(t.year, 1)} %. Der Preis: Zwischendurch ging es um bis zu ${fmt(f.dd, 0)} statt ${fmt(t.dd, 0)} % nach unten, und nur ${fmt(f.win, 0)} % der Käufe endeten mit Gewinn. Einschränkung: Getestet mit Aktien, die es heute noch gibt. Die meisten Pleiten fehlen, die Zahlen sind also zu schön.`;
  }
  // Eigene Belege: Titel, Stärke, Aussage, Quellen (erste Quelle = Kurzname im Knopf)
  const OWN = {
    regel: { t: "Stop liegen lassen oder nachziehen?", l: "eigen", n: "Regel-Test", get c() { return testText(); }, get d() { const m = testNow(); return m ? String(m.updated).slice(0, 10) : "2026-12-29"; }, s: [] },
    raten: { t: "Auf einmal oder in Raten?", l: "mittel", c: "Vanguard verglich Einmalanlage und Raten mit historischen und simulierten Kursen: In rund zwei Dritteln der Fälle brachte die Einmalanlage mehr, weil Aktien öfter steigen als fallen. Für sehr verlustscheue Anleger können Raten trotzdem passen. Einschränkung: Studie eines Fondsanbieters.",
      s: [["Finlay & Zorn (2023): Cost averaging – Invest now or temporarily hold your cash? Vanguard Research", "https://corporate.vanguard.com/content/dam/corp/research/pdf/cost_averaging_invest_now_or_temporarily_hold_your_cash.pdf"]] },
    stop: { t: "Wann hilft ein Stop-Loss?", l: "umstritten", c: "Sind Kurse nicht vorhersagbar, senken Stop-Regeln im Schnitt die Rendite. Haben Kurse Trends, können bestimmte Regeln die Rendite sogar erhöhen und die Schwankung deutlich senken.",
      s: [DOI("10.1016/j.finmar.2013.07.001", "Kaminski & Lo (2014): When do stop-loss rules stop losses? Journal of Financial Markets 18")] },
    dividende: { t: "Dividenden sind kein Geschenk", l: "stark", c: "Am Tag des Dividendenabschlags fällt der Kurs im Schnitt etwa um den Betrag der Dividende. Viele Anleger sehen Dividende und Kurs trotzdem getrennt. Ist die Nachfrage nach Dividendenaktien hoch, fallen deren spätere Renditen niedriger aus.",
      s: [DOI("10.1111/jofi.12785", "Hartzmark & Solomon (2019): The Dividend Disconnect. Journal of Finance 74(5)")] },
    kursziel: { t: "Wie gut sind Kursziele?", l: "mittel", c: "US-Aktien 2000–2009: Am Ende der zwölf Monate waren 38 % der Kursziele erreicht, irgendwann unterwegs 64 %. Die versprochene Rendite lag im Schnitt rund 15 Prozentpunkte über der tatsächlichen. Dauerhaft treffsichere Analysten fanden sich kaum.",
      s: [DOI("10.1007/s11142-012-9216-5", "Bradshaw, Brown & Huang (2013): Do sell-side analysts exhibit differential target price forecasting ability? Review of Accounting Studies 18(4)")] },
    anzahl: { t: "Wie viele Aktien braucht es?", l: "mittel", c: "Von 1962 bis 1997 schwankten einzelne US-Aktien immer stärker für sich allein; für dieselbe Streuung brauchte es dadurch mehr Aktien als die übliche Faustregel von 20 bis 30. Eine spätere Arbeit zeigt, dass das in Wellen kommt: Bis 2003 ging der Anstieg wieder zurück.",
      s: [["Campbell, Lettau, Malkiel & Xu (2001): Have Individual Stocks Become More Volatile? Journal of Finance 56(1)", "https://econpapers.repec.org/RePEc:bla:jfinan:v:56:y:2001:i:1:p:1-43"], DOI("10.1093/rfs/hhp087", "Brandt, Brav, Graham & Kumar (2010): The Idiosyncratic Volatility Puzzle – Time Trend or Speculative Episodes? Review of Financial Studies 23(2)")] },
    verlust: { t: "Verluste wiegen etwa doppelt", l: "stark", c: "Auswertung von 607 Messungen aus 150 Arbeiten: Ein Verlust wiegt im Schnitt 1,96-mal so schwer wie ein gleich großer Gewinn (Spanne 1,82 bis 2,10).",
      s: [DOI("10.1257/jel.20221698", "Brown, Imai, Vieider & Camerer (2024): Meta-analysis of Empirical Estimates of Loss Aversion. Journal of Economic Literature 62(2)"), DOI("10.2307/1914185", "Kahneman & Tversky (1979): Prospect Theory. Econometrica 47(2)")] },
    disposition: { t: "Gewinner zu früh, Verlierer zu spät", l: "stark", c: "10.000 Depots eines US-Brokers: Privatanleger verkaufen Gewinner deutlich lieber als Verlierer – außer im Dezember, wenn es um die Steuer geht.",
      s: [DOI("10.1111/0022-1082.00072", "Odean (1998): Are Investors Reluctant to Realize Their Losses? Journal of Finance 53(5)"), DOI("10.1111/j.1540-6261.1985.tb05002.x", "Shefrin & Statman (1985): The Disposition to Sell Winners Too Early and Ride Losers Too Long. Journal of Finance 40(3)")] },
    momentum: { t: "Trends halten oft noch etwas an", l: "stark", c: "Aktien, die 3 bis 12 Monate gut liefen, liefen im Schnitt noch einige Monate weiter; schwache blieben schwach. Der Effekt bricht aber selten und dann heftig ein, meist wenn der Markt nach einer Panik dreht.",
      s: [DOI("10.1111/j.1540-6261.1993.tb04702.x", "Jegadeesh & Titman (1993): Returns to Buying Winners and Selling Losers. Journal of Finance 48(1)"), DOI("10.1016/j.jfineco.2015.12.002", "Daniel & Moskowitz (2016): Momentum crashes. Journal of Financial Economics 122(2)")] },
    trend: { t: "Trendregel mit dem 200-Tage-Schnitt", l: "mittel", c: "In 58 Märkten (Aktienindizes, Anleihen, Währungen, Rohstoffe) hielten Trends im Schnitt 1 bis 12 Monate an und drehten danach teilweise. Für einzelne Aktien ist der 200-Tage-Schnitt eine Faustregel, kein Beweis.",
      s: [DOI("10.1016/j.jfineco.2011.11.003", "Moskowitz, Ooi & Pedersen (2012): Time Series Momentum. Journal of Financial Economics 104(2)")] },
    finfluencer: { t: "Börsentipps aus sozialen Medien", l: "mittel", c: "72 Millionen Beiträge von über 29.000 Börsen-Influencern: 28 % gaben Tipps mit Mehrwert, 55 % lagen systematisch daneben (im Schnitt −2,3 % im Monat). Die schwächeren hatten mehr Follower. Einschränkung: Arbeitspapier.",
      s: [["Kakhbod, Kazempour, Livdan & Schürhoff (2025): Finfluencers. CEPR Discussion Paper 20204", "https://ideas.repec.org/p/cpr/ceprdp/20204.html"]] },
    krypto: { t: "Was Kryptokurse bewegt", l: "mittel", c: "Kryptokurse folgen vor allem der Zahl der Nutzer, der Aufmerksamkeit und ihrem eigenen Trend – nicht den Kosten der Herstellung und kaum dem Aktienmarkt oder der Konjunktur.",
      s: [["Liu & Tsyvinski (2021): Risks and Returns of Cryptocurrency. Review of Financial Studies 34(6), hier die Fassung des NBER", "https://nber.org/papers/w24877"]] },
    cfd: { t: "Hebelprodukte: Wie viele verlieren?", l: "amtlich", c: "Finanzaufsichten mehrerer EU-Länder haben Konten ausgewertet: 74 bis 89 % der Privatanleger verlieren mit CFDs Geld, im Schnitt 1.600 bis 29.000 € je Kunde.",
      s: [["ESMA (2018): Verbot binärer Optionen und Grenzen für CFDs", "https://www.esma.europa.eu/node/84933"]] },
    aufmerksam: { t: "Gekauft wird, was auffällt", l: "stark", c: "Privatanleger kaufen vor allem Aktien, die gerade in den Schlagzeilen sind. Auf besonders starke Käufe bei Robinhood folgten im Schnitt −4,7 % in den nächsten 20 Tagen.",
      s: [DOI("10.1111/jofi.13183", "Barber, Huang, Odean & Schwarz (2022): Attention-Induced Trading and Returns. Journal of Finance 77(6)"), DOI("10.1093/rfs/hhm079", "Barber & Odean (2008): All That Glitters. Review of Financial Studies 21(2)")] },
    oft: { t: "Zu oft nachschauen", l: "mittel", c: "Wer sein Depot oft prüft, sieht öfter Verluste. Weil Verluste stärker wiegen als Gewinne, wirken Aktien dann riskanter, als sie auf lange Sicht sind.",
      s: [DOI("10.2307/2118511", "Benartzi & Thaler (1995): Myopic Loss Aversion and the Equity Premium Puzzle. Quarterly Journal of Economics 110(1)")] },
    ki: { t: "Kann KI Kurse vorhersagen?", l: "mittel", c: "Neuronale Netze sagen Renditen messbar besser voraus als ältere Verfahren. Der vorhersagbare Teil bleibt aber klein und schrumpft, je mehr Marktteilnehmer dieselben Werkzeuge nutzen.",
      s: [DOI("10.1093/rfs/hhaa009", "Gu, Kelly & Xiu (2020): Empirical Asset Pricing via Machine Learning. Review of Financial Studies 33(5)"), ["Lopez-Lira & Tang (2023): Can ChatGPT Forecast Stock Price Movements? arXiv 2304.07619", "https://arxiv.org/abs/2304.07619"]] },
    budget: { t: "Wirkt ein Haushaltsbudget?", l: "mittel", c: "App-Daten aus Großbritannien, ein Feldversuch in Kanada und Haushaltstagebücher aus den USA: Budgets sind meist zu optimistisch gesetzt – und senken die Ausgaben trotzdem, auch noch sechs Monate später.",
      s: [DOI("10.1093/jcr/ucac024", "Lukas & Howard (2023): The Influence of Budgets on Consumer Spending. Journal of Consumer Research 49(5)")] },
    karte: { t: "Bar oder mit Karte?", l: "stark", c: "Auswertung von 71 Arbeiten mit 392 Messungen: Bargeldlos gibt man im Schnitt etwas mehr aus. Der Effekt ist klein, am größten bei Statuskäufen, und wird über die Jahre schwächer.",
      s: [DOI("10.1016/j.jretai.2024.05.003", "Schomburgk, Belli & Hoffmann (2024): Less cash, more splash? Journal of Retailing 100(3)")] },
    autosparen: { t: "Automatisch sparen", l: "mittel", c: "In einer US-Firma banden Mitarbeiter einen Teil künftiger Gehaltserhöhungen ans Sparen: Ihre Sparquote stieg in 40 Monaten von 3,5 % auf 13,6 %. Einschränkung: Die Teilnehmer hatten sich freiwillig gemeldet.",
      s: [["Thaler & Benartzi (2004): Save More Tomorrow. Journal of Political Economy 112(S1)", "https://econpapers.repec.org/RePEc:ucp:jpolec:v:112:y:2004:i:s1:p:s164-s187"]] },
    konsum: { t: "So geben Haushalte in Österreich aus", l: "amtlich", c: "Befragung von 6.689 Haushalten von April 2024 bis Mai 2025: im Schnitt 4.170 € im Monat – 26,4 % für Wohnen und Energie, 13,6 % für Verkehr, 11,6 % für Ernährung, 11,4 % für Freizeit, 6,6 % für Gastronomie. Einpersonenhaushalte geben rund 2.700 € aus. Bei Eigentümern zählt eine geschätzte Miete mit.",
      s: [["Statistik Austria (2026): Konsumerhebung 2024/25", "https://www.statistik.at/fileadmin/announcement/2026/03/20260304Konsumerhebung202425.pdf"]] },
    wohnlast: { t: "Ab wann ist Wohnen zu teuer?", l: "amtlich", c: "Die EU spricht von Überbelastung, wenn Wohnen mehr als 40 % des verfügbaren Einkommens kostet. 2024 traf das 8,2 % der Menschen in der EU.",
      s: [["Eurostat (2025): Living conditions in Europe – housing", "https://ec.europa.eu/eurostat/statistics-explained/index.php/Living_conditions_in_Europe_-_housing"]] },
    aufholen: { t: "Warum große Verluste so wehtun", l: "rechnung", c: "100 € minus 50 % sind 50 €. Zurück auf 100 € braucht es dann +100 %. Bei −20 % genügen +25 %, bei −10 % etwa +11 %.", s: [] },
  };
  // Belege aus data/wealth.json: Reserve, falls die Datei gerade nicht lädt; „pick“ = Quelle für den Kurznamen
  const FALL = {
    streuen: ["Bessembinder (2018)", "stark", "https://doi.org/10.1016/j.jfineco.2018.06.004"], kosten: ["S&P SPIVA Europe (2025)", "stark", "https://www.spglobal.com/spdji/en/spiva/article/spiva-europe-year-end-2025/", 1],
    praemie: ["Dimson, Marsh & Staunton (2026)", "stark", "https://www.ubs.com/global/en/media/display-page-ndp/en-20260303-global-investment-returns-yearbook-2026.html"], langfrist: ["Anarkulova, Cederburg & O'Doherty (2022)", "stark", "https://doi.org/10.1016/j.jfineco.2021.06.040"],
    timing: ["Welch & Goyal (2008)", "stark", "https://doi.org/10.1093/rfs/hhm014"], handeln: ["Barber & Odean (2000)", "stark", "https://doi.org/10.1111/0022-1082.00226"],
    verhalten: ["Morningstar (2026)", "umstritten", "https://www.morningstar.com/en-us/business/insights/research/mind-the-gap"], heimat: ["French & Poterba (1991)", "stark", "https://www.jstor.org/stable/2006858"],
    waehrung: ["Campbell, Serfaty-de Medeiros & Viceira (2010)", "stark", "https://doi.org/10.1111/j.1540-6261.2009.01524.x"], faktoren: ["McLean & Pontiff (2016)", "mittel", "https://doi.org/10.1111/jofi.12365", 2],
    ausgleich: ["Vanguard: Rebalancing", "mittel", "https://aaii.com/journal/article/best-practices-for-portfolio-rebalancing"], reserve: ["Praxisregel", "praxis", "https://www.einlagensicherung.at/"], lebenszyklus: ["Cocco, Gomes & Maenhout (2005)", "umstritten", "https://doi.org/10.1093/rfs/hhi017"],
  };
  // Kurzname für den Knopf: „Bessembinder 2018“, bei vielen Namen „Campbell u. a. 2001“
  function shortOf(t) {
    const m = /^(.+?)\s*\((\d{4})\)/.exec(t), n = m ? m : /^([^:]+):.*?((?:19|20)\d{2})/.exec(t);
    if (!n) return String(t).split(/[:.]/)[0].slice(0, 34);
    if (/SPIVA/.test(t)) return `SPIVA ${n[2]}`;
    const who = n[1].split(/,|\s&\s/).map(x => x.trim()).filter(Boolean);
    return `${who.length > 2 ? `${who[0]} u. a.` : who.join(" & ")} ${n[2]}`.slice(0, 40);
  }
  function evidence(id) {
    const o = OWN[id];
    if (o) return { id, title: o.t, level: o.l, claim: o.c, sources: o.s.map(([t, url]) => ({ t, url })), short: o.n || (o.s.length ? shortOf(o.s[0][0]) : ""), checked: o.d || D };
    const w = S.get("wealth"), e = w && w.evidence.find(x => x.id === id), f = FALL[id];
    if (e) { const src = (e.sources || []).filter(x => x && /^https:\/\//.test(x.url)), k = (f && f[3]) || 0; return { id, title: e.title, level: LEVEL[e.level] ? e.level : "mittel", claim: e.claim, sources: src, short: src.length ? shortOf((src[k] || src[0]).t) : "", checked: w.reviewed }; }
    return f ? { id, title: "Beleg", level: f[1], claim: "", sources: [{ t: f[0], url: f[2] }], short: shortOf(f[0]), checked: "" } : null;
  }
  const dLong = iso => new Date(`${iso}T12:00:00Z`).toLocaleDateString("de-AT", { day: "numeric", month: "long", year: "numeric" });
  // Aufklappbarer Beleg: Stärke, Aussage, Quellen mit Link, Prüfdatum
  function chip(id) {
    const e = evidence(id);
    if (!e) return "";
    const [lvl, what] = LEVEL[e.level];
    return `<details class="mia-ev" data-ev="${esc(id)}" data-keep="ev-${esc(id)}"><summary><span class="mia-ev-dot ${e.level}" aria-hidden="true"></span>${e.short ? `<span class="mia-ev-p">Beleg:</span> ${esc(e.short)}` : "Rechnung"} <span class="mia-ev-l">${esc(lvl)}</span></summary>
      <div class="mia-ev-b"><b>${esc(e.title)}</b>${e.claim ? `<p>${esc(e.claim)}</p>` : ""}${e.sources.length ? `<ul>${e.sources.slice(0, 4).map(s => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.t)}</a></li>`).join("")}</ul>` : ""}<p class="mia-ev-m">${esc(lvl)}: ${esc(what)}${e.checked ? ` Geprüft am ${esc(dLong(e.checked))}.` : ""}</p></div></details>`;
  }

  // ---------- Kurze Antworten: je Thema höchstens drei Gedanken ----------
  // c = { T(sie, du), snap, eur, pct, props, spend } – props zeichnet Regler und Diagramme (mia-stage.js). k: "rat" = Einschätzung ohne Beleg
  const big = c => c.snap.rows.filter(r => Number.isFinite(r.weight)).sort((a, b) => b.weight - a.weight)[0];
  const TOPICS = [
    { id: "raten", q: "Auf einmal oder in Raten?", strong: true, re: /(auf einmal|einmalanlage|einmalbetrag|einmal investier|in raten|ratenweise|cost.?average|durchschnittskosten|gestaffelt einsteig)/,
      beats: c => [
        { s: "Rein rechnerisch gewinnt meist „auf einmal“: In rund zwei von drei Fällen lag die Einmalanlage vorn. Der Grund ist simpel – Aktien steigen öfter, als sie fallen.", ev: ["raten"] },
        { s: "Raten haben trotzdem ihren Platz. Verluste fühlen sich etwa doppelt so schwer an wie gleich große Gewinne – und wer nach zwei schlechten Wochen verkauft, hat von der besseren Statistik nichts.", ev: ["verlust"], m: "concern" },
        { s: `Mein Vorschlag: Wer 20 % Minus aussitzen kann, legt auf einmal an. Sonst drei bis sechs feste Raten – und den Plan durchziehen, egal was die Schlagzeilen sagen.`, k: "rat", m: "wink", p: c.depotDrop() },
      ] },
    { id: "stop", q: "Bringt ein Stop-Loss etwas?", no: /\b(welche|wo|wie hoch|meine)\b/, re: /(stop.?loss|stop.?kurs|\bstops?\b.{0,30}(sinn|bring|hilf|gut|notig)|(sinn|bring|hilf|brauch|soll ich).{0,30}\bstops?\b)/,
      beats: c => [
        { s: "Ein Stop ist eine Versicherung, kein Gewinnbringer: Er begrenzt den Schaden einer einzelnen Position – und kostet manchmal Rendite, wenn der Kurs danach wieder steigt.", k: "rat" },
        { s: "Die Forschung ist sich nicht einig. Laufen Kurse rein zufällig, senken Stops die Rendite. Laufen sie in Trends, können sie sogar helfen.", ev: ["stop"] },
        { s: "Darum setze ich ihn nicht zu eng: drei Tagesspannen unter den Kauf, damit normales Zappeln ihn nicht auslöst. Und dort bleibt er. Für den breiten ETF im Vermögensaufbau zählt Zeit mehr als ein Stop.", ev: ["regel"], k: "regel", m: "wink" },
      ] },
    { id: "verkaufen", q: "Wann soll ich verkaufen?", re: /(verkaufs?.?linie|verkaufs.?marke|wann (soll|sollte|muss) (ich|man) (eine aktie |aktien )?verkaufen|wann verkauf)/,
      beats: c => [
        { s: "Zwei Marken genügen. Die erste ist der Stop vom Kauf: drei Tagesspannen darunter, und dort bleibt er liegen.", ev: ["stop"], k: "regel" },
        { s: `Die zweite ist die Verkaufslinie, der 200-Tage-Schnitt. Solange der Kurs darüber liegt, halten. Schließt er darunter, verkaufen. Die Linie steigt mit der Aktie mit, nachziehen ${c.T("müssen Sie", "musst du")} nichts.`, ev: ["regel", "trend"], k: "regel", m: "wink" },
        { s: "Ehrlich dazu: Nur etwa drei von zehn Käufen enden so mit Gewinn. Wenige große Gewinner tragen das Ergebnis – darum darf man sie nicht zu früh verkaufen.", ev: ["regel", "disposition"], ask: [["Was soll ich tun?", "todo"]] },
      ] },
    { id: "etf", q: "ETF oder Einzelaktien?", strong: true, re: /(\betfs?\b.{0,40}(einzelaktie|einzelne aktie|\baktien\b|besser|oder)|einzelaktien?.{0,30}(etf|sinn|besser|oder)|index.?fonds)/,
      beats: c => [
        { s: "Eine Zahl, die viele überrascht: Rund vier Prozent der US-Aktien haben den gesamten Vermögenszuwachs seit 1926 gebracht. Die meisten einzelnen Aktien blieben hinter kurzfristigen Staatsanleihen zurück.", ev: ["streuen"], m: "surprise" },
        { s: "Ein Welt-ETF hat diese vier Prozent sicher dabei und kostet wenig. Von den aktiven Aktienfonds in Europa blieben über zehn Jahre mehr als 95 Prozent hinter ihrem Index.", ev: ["kosten"] },
        { s: `Mein Rat: ETF als Rumpf, Einzelaktien als Segel – ein kleiner, getrennter Teil, der Spaß macht und bei dem ein Fehler nicht wehtut.${c.snap.rows.length ? ` ${c.T("Ihr", "Dein")} Depot besteht gerade aus ${c.snap.rows.length} ${c.snap.rows.length === 1 ? "Aktie" : "Aktien"}.` : ""}`, k: "rat", m: "wink", go: [["Vermögen aufbauen", "vermoegen"]] },
      ] },
    { id: "timing", q: "Soll ich auf einen Rücksetzer warten?", strong: true, re: /(richtige[nr]? (zeitpunkt|moment)|market.?timing|(auf|bis).{0,24}(rucksetzer|crash|absturz|einbruch|korrektur).{0,20}(wart|komm)|(wart|abwart).{0,30}(rucksetzer|crash|absturz|einbruch|korrektur|gunstiger)|(kommt|gibt es).{0,20}(crash|absturz)|zu (teuer|hoch) (zum|um|gerade|momentan))/,
      beats: c => [
        { s: "Den richtigen Moment trifft niemand verlässlich. Bewertung, Zinsen, Dividendenrendite – als Einstiegssignal haben sie in Echtzeit fast alle versagt.", ev: ["timing"] },
        { s: "Hohe Bewertungen deuten auf magerere zehn Jahre, aber nicht auf fallende Kurse nächste Woche. Wer wartet, verpasst oft den Anstieg davor.", ev: ["timing", "raten"] },
        { s: `Besser als raten: eine feste Aufteilung und ein fester Rhythmus. Für einzelne Aktien schaue ich zusätzlich auf den Trend – dafür gibt es ${c.T("Ihre", "deine")} Watchlist mit Einstiegsplan.`, k: "rat", ask: [["Watchlist", "watch"]] },
      ] },
    { id: "crash", q: "Was tun, wenn die Börse fällt?", strong: true, re: /((borse|markt|markte|kurse|alles).{0,24}(fallt|fallen|absturz|absturzt|einbricht|crasht|crash)|was.{0,20}(crash|absturz)|(crash|absturz|kurssturz|barenmarkt).{0,30}(tun|machen|verkauf)|panik)/,
      beats: c => [
        { s: "Rückschläge gehören dazu: Zwischen 2007 und 2009 fielen Welt-Aktien um rund die Hälfte – und erholten sich. Planen heißt, das vorher einzurechnen.", ev: ["praemie"], m: "concern", p: c.depotDrop(30) },
        { s: "Im Sturz zu verkaufen schadet. Wie viel schlechtes Timing Anleger im Schnitt kostet, ist umstritten: Die Schätzungen reichen von 0,1 bis 1,2 Prozentpunkten im Jahr.", ev: ["verhalten"] },
        { s: "Mein Kurs für schlechtes Wetter: Notgroschen getrennt halten, keine Aktie über 10 bis 20 Prozent, und die Regeln festlegen, solange die Sonne scheint.", k: "rat", m: "wink", ask: [["Mein Risiko", "risk"]] },
      ] },
    { id: "nachkaufen", q: "Im Minus nachkaufen?", re: /(verbillig|nachkauf|nach kaufen|im minus.{0,20}(kauf|halten)|verlierer|noch halten|aussitzen)/,
      beats: c => [
        { s: "Vorsicht, das ist die beliebteste Falle überhaupt: Menschen halten Verlierer zu lange und verkaufen Gewinner zu früh.", ev: ["disposition"], m: "strict" },
        { s: "Und schwache Aktien bleiben im Schnitt noch einige Monate schwach. „Billiger“ heißt also nicht „bald wieder oben“.", ev: ["momentum"], p: c.catchUp() },
        { s: `Stell${c.T("en Sie sich", " dir")} eine Frage: Würde${c.T("n Sie", "st du")} die Aktie heute kaufen, wenn ${c.T("Sie", "du")} den alten Kaufpreis nicht kenn${c.T("en würden", "en würdest")}? Nur dann nachkaufen – und nie über 10 Prozent des Depots.`, k: "rat" },
      ] },
    { id: "gewinne", q: "Gewinne mitnehmen?", re: /(gewinne? (mitnehm|sicher|realisier|laufen)|(aktie|position).{0,20}verkaufen\?|teilverkauf)/,
      beats: c => [
        { s: "Anleger verkaufen Gewinner meist zu früh – das gute Gefühl drängt. Dabei laufen starke Aktien im Schnitt noch einige Monate weiter.", ev: ["disposition", "momentum"] },
        { s: "Darum nehme ich keine Gewinne mit, nur weil sie schön aussehen. Die Aktie bleibt an Bord, bis der Kurs unter dem 200-Tage-Schnitt schließt.", ev: ["regel"], k: "regel", m: "wink" },
        { s: "Wem das zu wild ist: Die Hälfte zu verkaufen machte die Rückschläge im Test kleiner, kostete aber Rendite. Ruhiger schlafen hat eben seinen Preis.", ev: ["regel"], k: "rat", ask: [["Was soll ich tun?", "todo"], ["Wann verkaufen?", "t:verkaufen"]] },
      ] },
    { id: "dividenden", q: "Lohnen sich Dividenden?", strong: true, re: /(dividenden?(aktien|strategie|rendite|depot)?\b.{0,40}(gut|lohn|sinn|besser|leben|strategie|\?)|lohn.{0,20}dividende|passives einkommen)/,
      beats: c => [
        { s: "Eine Dividende ist kein Geschenk: Am Tag des Abschlags fällt der Kurs im Schnitt etwa um diesen Betrag. Das Geld wandert nur aus der Aktie aufs Konto.", ev: ["dividende"] },
        { s: "In Österreich gehen davon sofort 27,5 Prozent KESt weg. Kursgewinne einer Aktie versteuern Sie dagegen erst beim Verkauf.".replace("versteuern Sie", c.T("versteuern Sie", "versteuerst du")), k: "steuer" },
        { s: "Dividenden sind also gut, wenn man das Geld braucht. Wer Vermögen aufbaut, schaut besser auf die Gesamtrendite – Kurs plus Dividende.", k: "rat" },
      ] },
    { id: "kursziele", q: "Wie gut sind Kursziele?", strong: true, re: /(kursziel|analysten?.{0,30}(recht|gut|zuverlassig|vertrau|glaub|stimm|treffen)|(vertrau|glaub|recht).{0,20}analyst)/,
      beats: c => [
        { s: "Durchwachsen. Nur 38 Prozent der Kursziele waren nach zwölf Monaten erreicht, irgendwann unterwegs immerhin 64 Prozent.", ev: ["kursziel"] },
        { s: "Im Schnitt versprachen sie rund 15 Prozentpunkte zu viel. Ich nutze Analysten deshalb als Stimmungsbild, nie als Fahrplan.", ev: ["kursziel"], m: "wink" },
      ] },
    { id: "handeln", q: "Lohnt sich Daytrading?", strong: true, re: /(day.?trad|(viel|oft|haufig|mehr|taglich) (handeln|traden)|vom trading leben|scalping)/,
      beats: c => [
        { s: "Hier werde ich streng: In Brasilien verloren 97 von 100 Daytradern Geld, die länger als 300 Tage durchhielten. In Taiwan war weniger als einer von 100 verlässlich im Plus.", ev: ["handeln"], m: "strict" },
        { s: "Auch ohne Daytrading gilt: Die Haushalte, die am meisten handelten, kamen auf 11,4 Prozent im Jahr, der Markt auf 17,9.", ev: ["handeln"] },
        { s: "Wer es trotzdem mag: kleines, getrenntes Spielgeld, feste Regeln und ein ehrliches Journal. Das haben wir hier an Bord.", k: "rat", go: [["Zum Journal", "journal"]] },
      ] },
    { id: "hebel", q: "Hebel, CFDs und Zertifikate?", strong: true, re: /(\bcfds?\b|hebel|knock.?out|optionsschein|turbo|binare option|0dte)/,
      beats: c => [
        { s: "Finger weg, wenn das Geld gebraucht wird: 74 bis 89 Prozent der Privatkonten verlieren mit CFDs Geld.", ev: ["cfd"], m: "strict" },
        { s: "Der Grund ist Mathematik: Mit fünffachem Hebel ist bei einem Kursrutsch von 20 Prozent alles weg – und Kosten laufen jeden Tag mit.", k: "rechnung", m: "concern" },
      ] },
    { id: "anzahl", q: "Wie viele Aktien brauche ich?", strong: true, re: /(wie ?viele aktien|genug gestreut|streu(e|en|ung)|diversifi|klumpen)/,
      beats: c => { const b = big(c), n = c.snap.rows.length; return [
        { s: "Als Faustregel gelten 20 bis 30 Aktien aus verschiedenen Branchen – lieber mehr als weniger, denn in unruhigen Zeiten schwanken einzelne Aktien stark für sich allein.", ev: ["anzahl"] },
        n ? { s: `${c.T("Sie haben", "Du hast")} ${n} ${n === 1 ? "Aktie" : "Aktien"}${b ? `, die größte ist ${c.nm(b)} mit ${c.fmt(b.weight, 0)} Prozent` : ""}.`, k: "data", m: b && b.weight >= 25 ? "concern" : "neutral", p: c.mix() } : null,
        { s: "Der bequeme Weg zu echter Streuung ist ein Welt-ETF: über tausend Firmen mit einem Kauf.", k: "rat", go: [["Vermögen aufbauen", "vermoegen"]] },
      ]; } },
    { id: "notgroschen", q: "Wie viel Notgroschen?", strong: true, re: /(notgroschen|notfall.?(geld|fonds)|rucklage|reserve|wie ?viel.{0,20}(tagesgeld|am konto))/,
      beats: c => [
        { s: "Zuerst die Reserve, dann die Börse: drei bis sechs Monatsausgaben aufs Tagesgeld, bei unsicherem Einkommen mehr. So muss in einem Kurssturz nichts verkauft werden.", ev: ["reserve"] },
        c.spend ? { s: `Bei ${c.T("Ihren", "deinen")} Ausgaben von rund ${c.eur0(c.spend.v)} im ${c.spend.m} wären das ${c.eur0(c.spend.v * 3)} bis ${c.eur0(c.spend.v * 6)}.`, k: "data" }
          : { s: `Sag${c.T("en Sie", "")} mir ein paar Ausgaben, dann rechne ich ${c.T("Ihre", "deine")} Reserve genau aus.`, ask: [["Ausgaben eintragen", "budget"]] },
      ] },
    { id: "haushaltsbuch", q: "Bringt ein Haushaltsbuch etwas?", strong: true, re: /((haushaltsbuch|budget).{0,30}(bring|sinn|hilf|lohn|wirk)|(bring|hilf|wirk|sinn).{0,30}(haushaltsbuch|budget))/,
      beats: () => [
        { s: "Ja – und zwar selbst dann, wenn man das Budget überzieht: Die Ausgaben sinken trotzdem, auch noch ein halbes Jahr später.", ev: ["budget"], m: "happy" },
        { s: "Der häufigste Fehler ist Übermut: Budgets werden zu knapp angesetzt. Lieber realistisch starten und jeden Monat ein Stück enger schnallen.", ev: ["budget"], go: [["Haushaltsbuch", "budget"]] },
      ] },
    { id: "karte", q: "Bar oder mit Karte zahlen?", strong: true, re: /(bargeld|bar (be)?zahl|mit karte|kartenzahl|kontaktlos|apple pay|google pay)/,
      beats: c => [
        { s: "Mit Karte gibt man im Schnitt etwas mehr aus – vor allem bei Dingen, die man herzeigt. Der Effekt ist aber klein und wird schwächer.", ev: ["karte"] },
        { s: `Wichtiger als bar oder Karte ist, dass ${c.T("Sie", "du")} mitschreib${c.T("en", "st")}. Ein Satz an mich genügt: „12 Euro Mittagessen“.`, k: "rat", m: "wink" },
      ] },
    { id: "sparen", q: "Wie spare ich leichter?", strong: true, no: /was wird aus|wie ?viel|\bin \d+ jahren/, re: /(wie.{0,24}(mehr|leichter|besser) spar|(leichter|besser|mehr) spar|wie spare ich|automatisch spar|dauerauftrag|sparquote.{0,20}(erhoh|steiger|besser)|spar.?(plan|trick|tipps?))/,
      beats: c => [
        { s: "Der beste Trick ist, nicht jedes Mal zu entscheiden. In einer US-Firma ließen Mitarbeiter einen Teil jeder Gehaltserhöhung automatisch sparen – ihre Sparquote stieg in 40 Monaten von 3,5 auf 13,6 Prozent.", ev: ["autosparen"], m: "happy" },
        { s: `Also: Dauerauftrag am Gehaltstag, und bei der nächsten Erhöhung die Hälfte gleich mitnehmen. Schieb${c.T("en Sie", "")} mal, was daraus wird.`, k: "rat", p: c.props.save({}) },
      ] },
    { id: "zinseszins", q: "Was wird aus meinem Sparplan?", strong: true, re: /(zinseszins|was wird aus|wie ?viel (habe|hatte|hab) ich (in|nach)|(spar|anleg|investier|euro|€|monat).{0,60}\bin \d+ jahren|\bin \d+ jahren.{0,40}(spar|anleg|investier|€|euro)|(euro|€) (im|pro) monat.{0,30}(spar|anleg|investier))/,
      beats: c => [
        { s: `Schieb${c.T("en Sie", "")} selbst: Betrag und Jahre. Die Linie ist nur, was eingezahlt wird – die Fläche zeigt, was mit Welt-Aktien im langjährigen Schnitt daraus würde.`, ev: ["praemie"], p: c.props.save({ m: c.amount || 200, y: c.years || 25 }) },
        { s: "Der Schnitt ist kein Versprechen: Selbst über 30 Jahre lag das Risiko, nach Inflation im Minus zu landen, bei rund 12 Prozent.", ev: ["langfrist"], m: "concern" },
      ] },
    { id: "inflation", q: "Was macht die Inflation mit meinem Geld?", strong: true, re: /(inflation|kaufkraft|teuerung|geld.{0,20}(konto|sparbuch|girokonto).{0,20}(liegen|lassen|wert))/,
      beats: c => [
        { s: `Geld, das liegen bleibt, wird leise weniger.${c.infl ? ` Die Teuerung in Österreich lag zuletzt bei ${c.fmt(c.infl.v, 1)} Prozent.` : ""} Schieb${c.T("en Sie", "")} die Jahre und schau${c.T("en Sie", "")}, was von 1.000 Euro übrig bleibt.`, k: c.infl ? "data" : "", src: c.infl ? `Eurostat über EZB, Stand ${c.infl.d}` : "", p: c.props.inflation({ p: c.infl ? c.infl.v : 2 }), m: "concern" },
        { s: "Aktien brachten seit 1900 nach Inflation rund 5 Prozent im Jahr, kurzfristige Geldanlagen knapp 1. Dafür schwanken Aktien heftig – darum erst die Reserve, dann investieren.", ev: ["praemie", "reserve"] },
      ] },
    { id: "finfluencer", q: "Kann ich Börsentipps aus TikTok trauen?", strong: true, re: /(tik ?tok|instagram|youtube|telegram|influencer|finfluencer|reddit|signalgruppe|social media)/,
      beats: c => [
        { s: "Lieber nicht blind. Von über 29.000 Börsen-Influencern gaben 28 Prozent Tipps mit Mehrwert – 55 Prozent lagen systematisch daneben. Und gerade die hatten mehr Follower.", ev: ["finfluencer"], m: "strict" },
        { s: "Was gerade überall gezeigt wird, ist oft schon zu weit gelaufen: Nach besonders starken Käufen bei Robinhood ging es im Schnitt um 4,7 Prozent abwärts.", ev: ["aufmerksam"] },
        { s: `Nenn${c.T("en Sie", "")} mir die Aktie aus dem Video – ich schaue nüchtern auf Trend, Zahlen und Risiko.`, k: "rat", m: "wink" },
      ] },
    { id: "ki", q: "Kann KI Kurse vorhersagen?", strong: true, re: /((\bki\b|kunstliche intelligenz|chatgpt|algorithm|\bbot\b).{0,40}(vorhersag|kurse|prognos|borse|trad|reich)|kurse? vorhersag)/,
      beats: c => [
        { s: "Ein bisschen. Lernende Modelle sagen Renditen messbar besser voraus als alte Verfahren – aber der vorhersagbare Teil bleibt klein und schrumpft, je mehr dasselbe Werkzeug nutzen.", ev: ["ki"] },
        { s: "Auch ich sehe nicht in die Zukunft. Ich halte den Überblick, rechne nach und erinnere an die Regeln – das ist mehr wert, als es klingt.", k: "rat", m: "wink" },
      ] },
    { id: "krypto", q: "Was ist mit Bitcoin?", strong: true, re: /(bitcoin|krypto|ethereum|\bbtc\b|\beth\b|coins?\b)/,
      beats: c => [
        { s: "Kryptokurse folgen vor allem der Zahl der Nutzer, der Aufmerksamkeit und ihrem eigenen Trend. Es gibt keine Gewinne oder Zinsen, an denen sich ein fairer Wert festmachen ließe.", ev: ["krypto"] },
        { s: `Mein Rat: nur Geld, dessen Totalverlust ${c.T("Sie", "du")} verkraft${c.T("en", "est")} – und nur einen kleinen Teil. Wie viel genau richtig ist, kann die Forschung nicht sagen.`, k: "rat", m: "concern" },
      ] },
    { id: "oft", q: "Wie oft ins Depot schauen?", strong: true, no: /rebalanc|ausgleich|umschicht/, re: /(wie oft.{0,30}(schau|depot|prufen|kontroll)|(standig|jeden tag|taglich).{0,24}(schau|depot|kurse))/,
      beats: c => [
        { s: "Seltener ist oft besser: Wer ständig nachschaut, sieht öfter Verluste – und die wiegen doppelt. Dann wirken Aktien riskanter, als sie auf lange Sicht sind.", ev: ["oft", "verlust"] },
        { s: "Lass mich das tägliche Hinschauen übernehmen. Ich melde mich, wenn ein Kursalarm, ein Stop oder ein Termin ansteht.".replace("Lass", c.T("Lassen Sie", "Lass")), k: "rat", m: "wink", ask: [["Alarme", "alarms"]] },
      ] },
    { id: "heimat", q: "Nur österreichische Aktien?", strong: true, re: /(nur.{0,20}(osterreich|\batx\b|deutsch|dax)|heimat|\bhome bias\b)/,
      beats: c => [{ s: "Anleger lieben ihr eigenes Land mehr, als es dessen Größe hergibt – belohnt wird das nicht. Österreich ist nur ein Bruchteil des Weltmarkts.", ev: ["heimat"] },
        { s: "Ein, zwei Lieblinge aus der Heimat sind völlig in Ordnung. Der Kern gehört in die ganze Welt.", k: "rat", m: "wink" }] },
    { id: "waehrung", q: "Was macht der Dollar mit meinem Depot?", strong: true, re: /(\bwahrung|fremdwahrung|dollar.{0,24}(risiko|schwach|fallt|stark|absicher|depot|portfolio|aktien)|gehedgt|hedged|wechselkurs)/,
      beats: c => { const us = c.snap.rows.filter(r => r.cur === "USD" && Number.isFinite(r.weight)).reduce((a, r) => a + r.weight, 0); return [
        us >= 1 ? { s: `Rund ${c.fmt(us, 0)} Prozent ${c.T("Ihres", "deines")} Depots laufen in Dollar. Fällt der Dollar gegen den Euro, sinkt der Euro-Wert mit.`, k: "data" } : null,
        { s: "Bei Aktien lohnt eine Absicherung meist wenig: Der Dollar steigt in Krisen oft und dämpft dann sogar Verluste. Bei Anleihen ist es umgekehrt – die besser in Euro.", ev: ["waehrung"] },
      ]; } },
    { id: "kosten", q: "Wie wichtig sind Gebühren?", strong: true, re: /(gebuhr|\bter\b|fonds.{0,20}kosten|kosten.{0,20}(fonds|etf)|aktive fonds|bankberater)/,
      beats: c => [
        { s: "Sehr. Vor Kosten verdienen alle Anleger zusammen genau den Markt – nach Kosten weniger. Mehr als 95 Prozent der aktiven Aktienfonds in Europa blieben über zehn Jahre hinter ihrem Index.", ev: ["kosten"] },
        { s: "1,5 Prozent im Jahr klingt nach nichts – über 30 Jahre ist damit rund ein Drittel des Endvermögens weg. Ein breiter ETF kostet meist 0,1 bis 0,2 Prozent.", k: "rechnung", m: "strict" },
      ] },
    { id: "ausgleich", q: "Wie oft das Depot ausgleichen?", strong: true, re: /(rebalanc|ausgleichen|umschicht|aufteilung.{0,20}anpass)/,
      beats: c => [{ s: "Einmal im Jahr reicht. Monatlich, vierteljährlich oder jährlich macht kaum Unterschied – öfter kostet nur mehr. Und es senkt das Risiko, nicht erhöht es die Rendite.", ev: ["ausgleich"] },
        { s: "Am günstigsten geht es mit der nächsten Einzahlung: dorthin, wo gerade am meisten fehlt.", k: "rat", go: [["Rebalancing-Helfer", "wRebal"]] }] },
    { id: "langfrist", q: "Gewinnen Aktien auf Dauer immer?", strong: true, re: /(aktien.{0,30}(immer|langfristig|auf dauer|auf lange sicht)|langfristig.{0,30}(aktien|gewinn|verlust)|wie ?viel rendite|rendite.{0,20}(realistisch|erwart|normal))/,
      beats: c => [
        { s: "Meistens, aber nicht immer. Weltweit brachten Aktien seit 1900 rund 5 Prozent im Jahr nach Inflation – deutlich mehr als Anleihen oder Tagesgeld.", ev: ["praemie"], m: "happy" },
        { s: "In 39 Industrieländern lag die Wahrscheinlichkeit, nach 30 Jahren real im Minus zu sein, trotzdem bei rund 12 Prozent. Weltweit streuen hilft dagegen am meisten.", ev: ["langfrist"], m: "concern" },
      ] },
    { id: "momentum", q: "Kaufen, was schon gestiegen ist?", strong: true, re: /(momentum|trendfolge|schon.{0,16}gestiegen|zu spat.{0,20}(einsteig|kauf)|schon (zu )?(weit|stark) gelaufen|steigt.{0,20}weiter)/,
      beats: c => [
        { s: "Was drei bis zwölf Monate gut lief, lief im Schnitt noch einige Monate weiter. Das ist eines der am besten belegten Muster der Börse.", ev: ["momentum"] },
        { s: "Aber es bricht manchmal brutal ein. Darum kaufe ich nicht mitten im Höhenflug, sondern nahe am 50-Tage-Schnitt – und immer mit Stop.", k: "rat", ask: [["Watchlist", "watch"]] },
      ] },
  ];
  const match = low => TOPICS.find(t => t.re.test(low) && !(t.no && t.no.test(low))) || null;
  /** Genau eine der eigenen Beispielfragen getippt oder gesprochen? Dann gilt immer dieses Thema, noch vor allen anderen Deutungen. */
  const bare = s => String(s || "").toLowerCase().replace(/[^a-zäöüß0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  const exact = text => { const b = bare(text); return TOPICS.find(t => bare(t.q) === b) || null; };

  // ---------- Schätzfragen: erst raten, dann der Beleg ----------
  const QUIZ = [
    { q: "Von 100 Daytradern in Brasilien, die länger als 300 Tage durchhielten: Wie viele verloren Geld?", a: ["etwa 50", "etwa 75", "97"], r: 2, x: "97 von 100 – nur 3 blieben im Plus.", ev: "handeln" },
    { q: "Welcher Anteil der US-Aktien brachte seit 1926 den gesamten Vermögenszuwachs?", a: ["rund 4 %", "rund 25 %", "rund 60 %"], r: 0, x: "Nur rund 4 Prozent. Wer breit streut, hat sie sicher dabei.", ev: "streuen" },
    { q: "Wie viele aktive Aktienfonds in Europa blieben über zehn Jahre hinter ihrem Index?", a: ["gut die Hälfte", "drei Viertel", "über 95 %"], r: 2, x: "Mehr als 95 Prozent – vor allem wegen der Kosten.", ev: "kosten" },
    { q: "Kursziele von Analysten: Wie viele waren nach zwölf Monaten erreicht?", a: ["38 %", "62 %", "85 %"], r: 0, x: "38 Prozent am Stichtag, 64 Prozent irgendwann unterwegs.", ev: "kursziel" },
    { q: "Eine Aktie fällt um 50 %. Wie viel muss sie steigen, um wieder bei null zu sein?", a: ["50 %", "75 %", "100 %"], r: 2, x: "100 Prozent. Darum ist Verluste begrenzen so wichtig.", ev: "aufholen" },
    { q: "Wie schwer wiegt ein Verlust gegenüber einem gleich großen Gewinn?", a: ["gleich", "etwa doppelt", "etwa zehnfach"], r: 1, x: "Etwa doppelt – darum fühlt sich ein rotes Depot so schlimm an.", ev: "verlust" },
    { q: "Einmalanlage oder Raten – was brachte öfter mehr?", a: ["Einmalanlage", "beides gleich", "Raten"], r: 0, x: "Die Einmalanlage in rund zwei von drei Fällen. Raten beruhigen dafür die Nerven.", ev: "raten" },
    { q: "Die Haushalte, die am meisten handelten, kamen auf 11,4 % im Jahr. Und der Markt?", a: ["9,1 %", "11,4 %", "17,9 %"], r: 2, x: "17,9 Prozent. Jeder Trade kostet – Nichtstun war besser.", ev: "handeln" },
    { q: "Wie viel gibt ein Haushalt in Österreich im Schnitt pro Monat aus?", a: ["2.700 €", "4.170 €", "5.900 €"], r: 1, x: "4.170 Euro. Einpersonenhaushalte liegen bei rund 2.700.", ev: "konsum" },
    { q: "Welcher Posten ist nach Wohnen der größte in Österreichs Haushalten?", a: ["Verkehr", "Ernährung", "Freizeit"], r: 0, x: "Verkehr mit 13,6 Prozent, knapp vor Ernährung mit 11,6.", ev: "konsum" },
    { q: "30 Jahre breit gestreute Aktien: Wie oft blieb nach Inflation ein Verlust?", a: ["nie", "rund 12 %", "rund 40 %"], r: 1, x: "In rund 12 Prozent der Fälle – „immer“ stimmt also nicht.", ev: "langfrist" },
    { q: "Börsen-Influencer: Wie viele gaben Tipps mit echtem Mehrwert?", a: ["28 %", "55 %", "80 %"], r: 0, x: "28 Prozent. Und die schlechteren hatten mehr Follower.", ev: "finfluencer" },
    { q: "Hilft ein Haushaltsbudget auch, wenn man es überzieht?", a: ["ja, trotzdem", "nein", "nur im ersten Monat"], r: 0, x: "Ja. Die Ausgaben sinken trotzdem, auch noch nach sechs Monaten.", ev: "budget" },
    { q: "Wie viele Privatkonten verlieren mit CFDs Geld?", a: ["etwa 40 %", "etwa 60 %", "74 bis 89 %"], r: 2, x: "74 bis 89 Prozent, sagen die Aufsichtsbehörden der EU.", ev: "cfd" },
  ];
  // Verstehen der Frage des Tages: je Tag eine, nach Datum gewählt; der Stand (richtig/gesamt) bleibt im Browser
  const QKEY = "dtd-mia-quiz";
  const quizState = () => { const s = store.get(QKEY, null); return s && Number.isInteger(s.n) && Number.isInteger(s.ok) ? { n: s.n, ok: s.ok, d: String(s.d || ""), i: Number.isInteger(s.i) ? s.i : -1 } : { n: 0, ok: 0, d: "", i: -1 }; };
  function quizNext() { const s = quizState(); return (s.i + 1 + QUIZ.length) % QUIZ.length; }
  function quizDone(i, ok, day) { const s = quizState(); store.set(QKEY, { n: s.n + 1, ok: s.ok + (ok ? 1 : 0), d: day, i }); }

  // Liste der Belege für die KI: Kennung, Aussage, Quelle – sie darf nur diese Kennungen als [[Kennung]] anhängen
  function forAI() {
    const w = S.get("wealth"), ids = [...Object.keys(OWN), ...(w ? w.evidence.map(e => e.id) : Object.keys(FALL))];
    return ids.map(evidence).filter(e => e && e.claim).map(e => `- [[${e.id}]] (${LEVEL[e.level][0]}${e.short ? `, ${e.short}` : ""}): ${e.claim}`).join("\n");
  }
  window.DTD.miaWissen = { TOPICS, QUIZ, LEVEL, match, exact, evidence, chip, forAI, quizState, quizNext, quizDone, load: () => S.load("wealth") };
})();
