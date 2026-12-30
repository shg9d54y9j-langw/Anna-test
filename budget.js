// ---------- Haushaltsbuch: Daten, Sätze verstehen, Auswertung ----------
// Einträge, Limits, Sparziele und Fixkosten bleiben nur in diesem Browser (localStorage dtd-budget; in der Sicherungsdatei
// enthalten, nie hochgeladen). Eingetragen wird auf der Seite (budget-page.js), bei Mia per Sprache oder Chat (assistant.js) oder
// aus einem Kontoauszug oder Mitteilungen (budget-import.js, budget-auto.js): „45 Euro bei Billa“, „gestern 60 getankt“, „Miete 750
// jeden Monat“, „200 Euro für den Urlaub zurückgelegt“ – Kategorie, Datum und Rhythmus werden aus Wörtern und bekannten Geschäften
// erkannt; was der Nutzer selbst zuordnet, merkt sich die App (rules). Fixkosten bucht runFixed() am Fälligkeitstag. Die Auswertung vergleicht den Monat mit den
// eigenen Limits, mit Faustregeln (50/30/20: höchstens rund 50 % für den Grundbedarf, 30 % für Wünsche, mindestens 20 % sparen;
// Wohnen höchstens rund 30 % des Nettoeinkommens) und mit den Vormonaten. Faustregeln, keine Beratung.
// Dazu: was bis zum nächsten Gehalt noch abgeht (outlook, mit Kontostand und Puffer), das Tempo im Monat (tempo), Umschichten zwischen
// Limits für einen Monat (move), gekündigte Verträge (to), eigene Kategorien, gemerkte Namen und Rückblicke (budget-look.js).
(() => {
  const KEY = "dtd-budget", MAX = 8000;
  // Ausgaben-Kategorien: Art (need = Grundbedarf, want = Wünsche, save = Sparen), Richtwert und Warnschwelle in % des Einkommens,
  // exp = Anteil an allen Ausgaben im Schnitt der Haushalte in Österreich (Statistik Austria, Konsumerhebung 2024/25; Lebensmittel mit
  // Alkohol und Tabak, Shopping mit Einrichtung, Gesundheit mit Versicherungen) – Vergleich, solange keine Einnahmen eingetragen sind;
  // dazu Stichwörter (ohne Umlaute; bis drei Buchstaben nur als ganzes Wort) und ein Tipp
  const CATS = {
    wohnen: { n: "Wohnen & Energie", k: "need", ref: 30, warn: 35, exp: 26, kw: ["miete", "betriebskosten", "strom", "gas", "heizung", "fernwarme", "wien energie", "verbund", "evn", "kelag", "energie ag", "wasser", "internet", "wlan", "haushaltsversicherung", "orf", "gis", "wohnung", "hausverwaltung", "rundfunk", "e-control", "immobilien", "genossenschaft", "kredit wohn", "wiener wohnen", "wiener netze", "salzburg ag", "linz ag", "tiwag", "energie steiermark", "kabelplus", "liwest"],
      tip: "Wohnen ist der größte Brocken: Strom- und Gastarife jährlich vergleichen (Tarifkalkulator der E-Control), Heizung ein Grad kühler spart rund 6 %, Betriebskosten-Abrechnung prüfen." },
    food: { n: "Lebensmittel & Drogerie", k: "need", ref: 12, warn: 15, exp: 14, kw: ["billa", "spar", "eurospar", "spar dankt", "interspar", "hofer", "lidl", "penny", "merkur", "mpreis", "unimarkt", "nah&frisch", "dm", "bipa", "muller", "supermarkt", "lebensmittel", "einkauf", "eingekauft", "backer", "backerei", "metzger", "fleischhauer", "drogerie", "gemuse", "obst", "markt", "etsan", "denn's", "denns biomarkt", "adeg", "tabak", "trafik", "zigaretten", "edeka", "rewe", "aldi", "kaufland", "maximarkt", "gurkerl", "strock", "anker brot", "too good to go", "tesco", "migros", "coop"],
      tip: "Mit Wochenplan und Einkaufsliste einkaufen, Eigenmarken nehmen (oft 30–50 % günstiger), nicht hungrig einkaufen; Rabatt-Aktionen nur für Dinge, die ohnehin auf der Liste stehen." },
    out: { n: "Auswärts essen", k: "want", ref: 5, warn: 8, exp: 7, kw: ["restaurant", "lokal", "gasthaus", "beisl", "wirtshaus", "cafe", "kaffee", "starbucks", "bar", "pub", "lieferando", "mjam", "foodora", "wolt", "mcdonald", "burger", "kebab", "kebap", "pizza", "sushi", "mittagessen", "abendessen", "essen gehen", "essen bestellt", "imbiss", "heurige", "doner", "falafel", "asia", "bistro", "konditorei", "schnitzel", "wurstelstand", "snack", "eis", "lunch", "fruhstuck", "bier", "getranke", "takeaway", "kantine", "mensa", "subway", "vapiano", "uber eats", "pizzeria", "kfc", "osteria", "trattoria", "ristorante", "gasthof", "brauhaus", "coffee", "espresso", "steakhouse", "ramen", "wok", "nordsee", "domino's", "five guys"],
      tip: "Essen auswärts summiert sich: Mittagessen zwei- bis dreimal pro Woche mitnehmen spart schnell 80–150 € im Monat; Lieferdienste nur bewusst, nicht aus Bequemlichkeit." },
    mobil: { n: "Mobilität", k: "need", ref: 12, warn: 15, exp: 14, kw: ["tanken", "getankt", "benzin", "diesel", "sprit", "omv", "bp", "shell", "eni", "jet", "auto", "kfz", "werkstatt", "pickerl", "reifen", "parken", "parkschein", "garage", "maut", "vignette", "asfinag", "offis", "wiener linien", "obb", "westbahn", "zug", "bahn", "bus", "ticket", "klimaticket", "jahreskarte", "taxi", "uber", "bolt", "scooter", "fahrrad", "tankstelle", "easypark", "handyparken", "avanti", "turmol", "leasing", "carsharing", "flughafen", "oebb", "flixbus", "oamtc", "oeamtc", "arbo", "apcoa", "wipark", "contipark", "ionity", "smatrics", "share now", "sbb", "trenitalia", "deutsche bahn"],
      tip: "Spritpreise vergleichen (Spritpreisrechner der E-Control), Kurzstrecken zu Fuß oder mit dem Rad; wer viel pendelt, rechnet Klimaticket oder Jahreskarte gegen die Autokosten." },
    abo: { n: "Abos & Handy", k: "want", ref: 3, warn: 5, exp: 3, kw: ["netflix", "spotify", "disney", "prime", "youtube", "apple music", "icloud", "google one", "dazn", "sky", "handy", "magenta", "a1", "drei", "spusu", "yesss", "abo", "abonnement", "streaming", "zeitung", "chatgpt", "claude.ai", "software", "app store", "apple.com", "google play", "audible", "hot mobil", "hofer telekom", "canva", "microsoft", "adobe", "patreon", "openai", "crunchyroll", "paramount", "t-mobile", "hutchison", "lidl connect", "dropbox"],
      tip: "Abos einmal im Quartal durchgehen: Was im letzten Monat nicht genutzt wurde, kündigen; Familien-Abos teilen, Jahresabo statt Monatsabo, Handytarif mit dem tatsächlichen Verbrauch vergleichen." },
    shop: { n: "Shopping & Kleidung", k: "want", ref: 6, warn: 10, exp: 10, kw: ["kleidung", "schuhe", "zara", "h&m", "primark", "zalando", "about you", "amazon", "mediamarkt", "saturn", "ikea", "lutz", "elektronik", "kosmetik", "parfum", "douglas", "thalia", "shein", "temu", "online bestellt", "jacke", "hose", "amzn", "ebay", "otto versand", "xxxlutz", "momax", "kika", "leiner", "bauhaus", "obi", "hornbach", "action", "tedi", "deichmann", "humanic", "peek", "mango", "asos", "vinted", "handyhulle", "mobel", "media markt", "libro", "pagro", "c&a", "new yorker", "hervis", "intersport", "decathlon", "gigasport", "uniqlo", "bershka", "snipes", "nike", "adidas", "marionnaud", "rituals", "aliexpress", "etsy", "tk maxx", "kik", "pepco", "takko", "jysk", "cyberport", "conrad", "apple store", "hartlauer", "bellaflora", "swarovski"],
      tip: "48-Stunden-Regel: Was nicht dringend ist, erst auf eine Wunschliste – nach zwei Tagen ist der Kaufwunsch oft weg. Newsletter abbestellen, gespeicherte Karten aus Online-Shops löschen." },
    fun: { n: "Freizeit & Urlaub", k: "want", ref: 6, warn: 10, exp: 11, kw: ["kino", "konzert", "theater", "museum", "urlaub", "reise", "hotel", "airbnb", "flug", "ryanair", "wizz", "ausflug", "freizeit", "hobby", "sport", "fitness", "fitnessstudio", "mcfit", "schwimmbad", "therme", "skipass", "ski", "spiele", "playstation", "steam", "nintendo", "party", "club", "festival", "lotto", "booking.com", "oeticket", "ticketmaster", "casino", "wette", "admiral", "tipp3", "bwin", "win2day", "nightlife", "disco", "camping", "zoo", "buch", "bucher", "buchhandlung", "kinokarte", "cineplexx", "megaplex", "epic games", "xbox", "john harris", "fitinn", "clever fit", "holmes place", "austrian airlines", "lufthansa", "easyjet", "eurowings", "expedia", "tui", "ruefa", "bowling", "tiergarten"],
      tip: "Für Freizeit und Urlaub einen festen Monatsbetrag zurücklegen (eigenes Unterkonto) – dann ist der Urlaub bezahlt, bevor er beginnt, statt danach das Konto zu belasten." },
    health: { n: "Gesundheit & Versicherung", k: "need", ref: 5, warn: 8, exp: 10, kw: ["apotheke", "arzt", "zahnarzt", "wahlarzt", "optiker", "brille", "kontaktlinsen", "therapie", "physio", "versicherung", "krankenversicherung", "unfallversicherung", "lebensversicherung", "medikament", "uniqa", "generali", "allianz", "wiener stadtische", "sozialversicherung", "ogk", "svs", "labor", "krankenhaus", "massage", "gesundheitskasse", "ordination", "fielmann", "pearle", "neuroth", "helvetia", "grawe"],
      tip: "Versicherungen einmal im Jahr prüfen: doppelte Verträge (z. B. Unfall über Kreditkarte) kündigen, Selbstbehalt erhöhen; Arztkosten gehören in die Arbeitnehmerveranlagung." },
    other: { n: "Sonstiges", k: "want", ref: 5, warn: 8, exp: 5, kw: ["geschenk", "spende", "gebuhr", "bank", "kontofuhrung", "strafe", "sonstiges", "friseur", "reinigung", "post", "haustier", "tierarzt", "futter", "kinder", "kindergarten", "schule", "bankomat", "behebung", "bargeld", "sparkasse", "kreditzinsen", "zinsen", "finanzamt", "steuer", "gemeinde", "hundesteuer", "fressnapf", "barber", "magistrat", "dhl", "dpd", "gls", "rotes kreuz", "caritas", "notar"],
      tip: "Bei „Sonstiges“ lohnt ein genauer Blick: Viele kleine Beträge ohne Kategorie sind oft die heimlichen Geldfresser – beim Eintragen eine Notiz dazuschreiben." },
    save: { n: "Sparen & Investieren", k: "save", ref: 20, warn: null, exp: null, kw: ["sparen", "gespart", "sparplan", "etf", "depot", "bausparer", "sparbuch", "notgroschen", "investiert", "anlage", "vorsorge", "zur seite gelegt", "sparkonto", "trade republic", "scalable", "flatex", "dadat", "easybank depot", "etoro", "tagesgeld", "bitpanda", "fonds"],
      tip: "Zuerst sich selbst bezahlen: Am Gehaltstag per Dauerauftrag einen festen Betrag aufs Spar- oder Depotkonto, bevor das Geld ausgegeben ist." },
  };
  const INC = {
    gehalt: { n: "Gehalt & Lohn", kw: ["gehalt", "lohn", "pension", "rente", "arbeitslosengeld", "ams", "karenz", "kinderbetreuungsgeld", "familienbeihilfe", "weihnachtsgeld", "urlaubsgeld", "bonus", "pramie", "bezug", "bezuge", "stipendium", "taschengeld", "studienbeihilfe"] },
    neben: { n: "Nebenjob & Verkäufe", kw: ["nebenjob", "minijob", "geringfugig", "honorar", "freelance", "trinkgeld", "verkauft", "willhaben", "ebay"] },
    kapital: { n: "Dividenden & Zinsen", kw: ["dividende", "zinsen", "ausschuttung", "kursgewinn"] },
    sonst: { n: "Sonstige Einnahmen", kw: ["ruckzahlung", "ruckerstattung", "steuerausgleich", "arbeitnehmerveranlagung", "geschenkt bekommen", "gutschrift", "erstattet", "zuruck bekommen", "zuruckbekommen", "zuruckgezahlt", "refund", "geschenk", "klimabonus"] },
  };
  // Eigene Kategorien (Kennung u…) stehen vor „Sonstiges“ und „Sparen“. Für sie gibt es keine Faustregel; verglichen wird mit dem eigenen
  // Limit und den Vormonaten. Ihr Name ist auch ihr Stichwort: „Haustier 30“.
  const OWN_TIP = "Für eigene Kategorien gibt es keine Faustregel. Ein Limit zeigt früh, wenn es mehr wird als gewollt.";
  function mount(own) {
    const { other, save } = CATS;
    for (const k of Object.keys(CATS)) if (k === "other" || k === "save" || CATS[k].own) delete CATS[k];
    for (const o of own) CATS[o.id] = { n: o.n, k: o.k, ref: null, warn: null, exp: null, own: 1, tip: OWN_TIP, kw: ruleKey(o.n).split(" ").filter(w => w.length > 3) };
    Object.assign(CATS, { other, save });
  }
  const OUT_VERB = /\b(ausgegeben|bezahlt|gezahlt|gekauft|gekostet|kostet|kostete|getankt|eingekauft|abgebucht|ausgabe|rechnung|verbraucht|verprasst|raus)\b/;
  const IN_VERB = /\b(bekommen|verdient|eingenommen|erhalten|gutgeschrieben|einnahme|einnahmen|reinbekommen|ausbezahlt|zuruckbekommen|zuruckgezahlt|uberwiesen bekommen)\b/;
  const BACK = /\b(zuruck(?!gelegt| gelegt)[a-z]*|(?:ruck)?erstatt[a-z]*|ruckzahlung|storniert|stornierung|storno|retour[a-z]*|refund)\b/;   // Geld zurück: mindert die Kategorie
  const SAVE_VERB = /\b(gespart|zuruckgelegt|zuruck gelegt|weggelegt|beiseite gelegt|zur seite gelegt|auf die seite gelegt|auf die seite|eingezahlt|angespart|investiert|angelegt)\b/;
  const EVERY = { 1: "jeden Monat", 3: "alle 3 Monate", 6: "alle 6 Monate", 12: "jedes Jahr" };
  const MON_N = "(?:janner|januar|feber|februar|marz|april|mai|juni|juli|august|september|oktober|november|dezember)";
  const EVERY_RE = [[3, /\b(vierteljahrlich|pro quartal|jedes quartal|alle drei monate|alle 3 monate|quartalsweise)\b/], [6, /\b(halbjahrlich|alle sechs monate|alle 6 monate|jedes halbe jahr)\b/],
    [12, /\b(jahrlich|jedes jahr|pro jahr|einmal im jahr)\b/], [1, new RegExp(`\\b(jeden monat|jedes monat|monatlich|pro monat|allmonatlich|im monat(?!\\s*(?:${MON_N}|\\d)))\\b`)]];

  const fold = s => String(s || "").toLowerCase().replace(/ä/g, "a").replace(/ö/g, "o").replace(/ü/g, "u").replace(/ß/g, "ss").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const pad = n => String(n).padStart(2, "0");
  const isoOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const todayIso = () => isoOf(new Date());
  const thisMonth = () => todayIso().slice(0, 7);
  const monthOf = iso => String(iso).slice(0, 7);
  function shift(month, k) { const [y, m] = month.split("-").map(Number); const d = new Date(y, m - 1 + k, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; }
  const lastDay = month => new Date(+month.slice(0, 4), +month.slice(5, 7), 0).getDate();
  const monthDiff = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));
  const dueIn = (month, day) => `${month}-${pad(Math.min(day, lastDay(month)))}`;
  const plusDays = (iso, n) => { const d = new Date(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) + n); return isoOf(d); };
  const DAY_RE = /^\d{4}-\d{2}-\d{2}$/, MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
  const idRe = p => new RegExp(`^${p}[a-z0-9]{4,20}$`), B_ID = idRe("b"), G_ID = idRe("g"), F_ID = idRe("f"), U_ID = idRe("u");
  const e0 = v => `${fmt(v, 0)} €`;

  // ---------- Speicher ----------
  let seq = Math.floor(Math.random() * 46656);   // nicht bei null anfangen: Nach dem Neuladen oder auf einem zweiten Gerät soll keine Kennung doppelt vorkommen
  const newId = p => `${p}${Date.now().toString(36)}${(seq++ % 46656).toString(36).padStart(3, "0")}${Math.floor(Math.random() * 1296).toString(36).padStart(2, "0")}`;
  const cents = v => Math.round(Number(v) * 100) / 100;
  const okAmount = a => a > 0 && a < 1e7;
  const cat = (t, c) => (t === "in" ? (INC[c] ? c : "sonst") : CATS[c] ? c : "other");
  const text = (s, n = 60) => String(s || "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, n);
  // Eintrag: g = Sparziel, f = Fixkosten, h = Prüfwert der Bankbuchung, r = Erstattung (mindert die Kategorie), q = Kategorie noch offen,
  // o = ursprünglicher Betrag (aufgeteilt oder geändert, für den Abgleich mit der Bank), s = abgeteilter Betrag, y = „passt so“,
  // x = absetzbar (für die Arbeitnehmerveranlagung gemerkt)
  function clean(e) {
    if (!e || typeof e !== "object") return null;
    const t = e.t === "in" ? "in" : "out", a = cents(e.a);
    if (!okAmount(a) || !DAY_RE.test(e.d)) return null;
    const o = { id: B_ID.test(e.id) ? e.id : newId("b"), d: e.d, t, a, c: cat(t, e.c), n: text(e.n) };
    if (o.c === "save" && G_ID.test(e.g)) o.g = e.g;
    if (F_ID.test(e.f)) o.f = e.f;
    if (/^[a-z0-9]{6,20}$/.test(e.h)) o.h = e.h;
    if (e.r && t === "out" && o.c !== "save") o.r = 1;
    for (const k of ["q", "s", "y", "x"]) if (e[k]) o[k] = 1;
    const full = cents(e.o);
    if (okAmount(full) && full !== a) o.o = full;
    return o;
  }
  const val = e => (e.r ? -e.a : e.a), plus = e => e.t === "in" || !!e.r;   // eine Erstattung mindert die Ausgaben; plus = Geld kam herein
  // Fixkosten: to = gekündigt, der Vertrag läuft bis zu diesem Tag (ab dann wird nichts mehr gebucht)
  function cleanFix(e) {
    if (!e || typeof e !== "object") return null;
    const t = e.t === "in" ? "in" : "out", a = cents(e.a), day = Math.round(Number(e.day)), every = Number(e.every);
    if (!okAmount(a) || !(day >= 1 && day <= 31) || !EVERY[every] || !MONTH_RE.test(e.from)) return null;
    return { id: F_ID.test(e.id) ? e.id : newId("f"), t, a, c: cat(t, e.c), n: text(e.n), day, every, from: e.from, last: MONTH_RE.test(e.last) ? e.last : "", ...(G_ID.test(e.g) ? { g: e.g } : {}), ...(t === "out" && DAY_RE.test(e.to) ? { to: e.to } : {}) };
  }
  function cleanGoal(e) {
    if (!e || typeof e !== "object") return null;
    const goal = cents(e.goal), n = text(e.n, 40), start = cents(e.start || 0);
    if (!okAmount(goal) || !n) return null;
    return { id: G_ID.test(e.id) ? e.id : newId("g"), n, goal, by: MONTH_RE.test(e.by) ? e.by : null, start: start > 0 && start < 1e7 ? start : 0, at: DAY_RE.test(e.at) ? e.at : todayIso() };
  }
  // Einstellungen: Kontostand mit Zeitpunkt, Puffer („bleibt unberührt“), Einrichten erledigt
  function cleanSet(s) {
    const o = {}, b = s && s.bal, buf = s ? Math.round(Number(s.buf)) : 0;
    if (b && Number.isFinite(Number(b.v)) && Math.abs(Number(b.v)) < 1e7 && Number(b.at) > 0) o.bal = { v: cents(b.v), at: Math.round(Number(b.at)) };
    if (buf > 0 && buf < 1e6) o.buf = buf;
    if (s && s.done) o.done = 1;
    return o;
  }
  const cleanOwn = o => { const n = o && text(o.n, 28); return n && U_ID.test(o.id) ? { id: o.id, n, k: o.k === "need" ? "need" : "want" } : null; };
  const cleanMove = m => (m && MONTH_RE.test(m.m) && CATS[m.from] && CATS[m.to] && m.from !== m.to && okAmount(Math.round(Number(m.v))) ? { m: m.m, from: m.from, to: m.to, v: Math.round(Number(m.v)) } : null);
  const arr = x => (Array.isArray(x) ? x : []);
  const ruleKey = s => fold(s).replace(/[^a-z&' ]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
  const byDay = l => l.sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0));   // Neuestes zuerst
  let cache = { raw: null, db: null };
  function read() {
    let raw = null, o = null;
    try { raw = localStorage.getItem(KEY); } catch { /* ohne Speicher: leer */ }
    if (cache.db && raw === cache.raw) return cache.db;
    try { o = raw ? JSON.parse(raw) : null; } catch { /* unlesbar: leer */ }
    if (!o || typeof o !== "object" || Array.isArray(o)) o = {};
    const limits = {}, rules = {}, names = {}, own = arr(o.own).map(cleanOwn).filter(Boolean).slice(0, 12);
    mount(own);   // zuerst: Einträge, Limits und Zuordnungen prüfen, ob es die Kategorie gibt
    for (const [k, v] of Object.entries(o.names || {}).slice(-200)) if (k.length >= 2 && text(v)) names[k.slice(0, 40)] = text(v);
    for (const [c, v] of Object.entries(o.limits || {})) if (CATS[c] && c !== "save" && okAmount(Number(v))) limits[c] = Math.round(Number(v));
    for (const [k, v] of Object.entries(o.rules || {}).slice(-400)) { const [t, c] = String(v).split(":"); if (k.length >= 2 && (t === "in" ? INC[c] || c === "-" : t === "out" && (CATS[c] || c === "-"))) rules[k.slice(0, 40)] = `${t}:${c}`; }   // „-“ = zählt nicht mit
    cache = { raw, db: { items: byDay(arr(o.items).map(clean).filter(Boolean)), limits, rules, goals: arr(o.goals).map(cleanGoal).filter(Boolean).slice(0, 20), fix: arr(o.fix).map(cleanFix).filter(Boolean).slice(0, 100), nofix: arr(o.nofix).filter(k => typeof k === "string").slice(0, 100),
      own, names, set: cleanSet(o.set), moves: arr(o.moves).map(cleanMove).filter(Boolean).slice(-100) } };
    return cache.db;
  }
  function write(db, detail = null) {
    const items = byDay(db.items.map(clean).filter(Boolean)).slice(0, MAX);
    store.set(KEY, { v: 2, items, limits: db.limits, goals: db.goals, fix: db.fix, rules: db.rules, nofix: db.nofix, own: db.own, names: db.names, set: db.set, moves: db.moves });
    window.dispatchEvent(new CustomEvent("dtd:budget", { detail }));
    return read();
  }
  const list = () => read().items.slice();
  // Neuer Eintrag; mit every (1, 3, 6, 12) wird er zu Fixkosten und kommt künftig von selbst
  function add(e) {
    const db = read();
    if (EVERY[e.every]) {
      const day = Math.round(Number(e.day)) || +String(e.d).slice(8, 10), r = addFix({ ...e, day, from: DAY_RE.test(e.d) ? monthOf(e.d) : thisMonth() });
      return r ? { ...(r.booked || { ...r.fix, id: "", d: r.next }), fix: r.fix, next: r.next, planned: !r.booked } : null;
    }
    const c = clean({ ...e, id: newId("b") });
    if (!c) return null;
    write({ ...db, items: [c, ...db.items], rules: learned(db.rules, e.learn ? c : null) }, { added: c });
    return c;
  }
  function addMany(entries) {
    const db = read(), l = entries.map(e => clean({ ...e, id: newId("b") })).filter(Boolean);
    if (l.length) write({ ...db, items: [...l, ...db.items] }, { many: l.length });
    return read().items.filter(e => l.some(x => x.id === e.id)).length;   // tatsächlich gespeichert
  }
  const removeMany = ids => { const db = read(), S = new Set(ids), n = db.items.filter(e => !S.has(e.id)); if (n.length !== db.items.length) write({ ...db, items: n }); return db.items.length - n.length; };
  const learn = l => { const db = read(); write({ ...db, rules: l.reduce((r, e) => learned(r, e), db.rules) }); };
  function remove(id) { const db = read(), n = db.items.filter(e => e.id !== id); if (n.length === db.items.length) return false; write({ ...db, items: n }); return true; }
  function update(id, patch, learn = false) {
    const db = read(), old = db.items.find(e => e.id === id), next = old && clean({ ...old, ...(patch.a && old.h && !old.o ? { o: old.a } : {}), ...patch, ...(patch.c ? { q: 0 } : {}), id });
    if (!next) return null;
    write({ ...db, items: db.items.map(e => (e.id === id ? next : e)), rules: learned(db.rules, learn ? next : null) });
    return next;
  }
  // Zuordnung merken: „Trafik Huber“ → Lebensmittel, wenn der Nutzer sie selbst gewählt hat
  function learned(rules, e) {
    const k = e && e.n ? ruleKey(e.n) : "";
    if (k.length < 2 || LABELS.has(k)) return rules;   // „Sonstiges“ ist kein Name
    const { [k]: old, ...rest } = rules;
    return { ...rest, [k]: `${e.r ? "out" : e.t}:${e.c}` };   // Neuestes ans Ende: über 400 fällt das Älteste weg
  }
  const NONAME = "Ohne Namen", LABELS = new Set([NONAME, ...[...Object.values(CATS), ...Object.values(INC)].map(c => c.n)].map(ruleKey));
  const ruleOf = (name, t = "out") => { const v = read().rules[ruleKey(name)]; return v && v.startsWith(`${t}:`) ? v.slice(t.length + 1) : null; };   // nur selbst Zugeordnetes
  // Umbenennen: „BILLA DANKT 1234“ heißt überall „Billa“, auch beim nächsten Einlesen. Gibt den vorigen Stand zurück (für put)
  const generic = n => LABELS.has(ruleKey(n));   // „Ohne Namen“, „Lebensmittel“: steht für viele verschiedene Zahlungen
  const nameFor = n => read().names[ruleKey(n)] || n;
  function rename(from, to) {
    const db = read(), k = ruleKey(from), n = text(to), hit = db.items.filter(e => ruleKey(e.n) === k), rule = db.rules[k], k2 = ruleKey(n);
    if (k.length < 2 || !n || n === from || generic(from)) return [];
    const names = Object.fromEntries(Object.entries(db.names).map(([a, v]) => [a, ruleKey(v) === k ? n : v]));   // schon umbenannt und jetzt noch einmal
    write({ ...db, names: { ...names, [k]: n }, rules: rule && k2.length > 1 && !db.rules[k2] ? { ...db.rules, [k2]: rule } : db.rules, items: db.items.map(e => (ruleKey(e.n) === k ? { ...e, n } : e)) });
    return Object.assign(hit, { was: { names: db.names, rules: db.rules } });
  }
  // Eigene Kategorie anlegen (gibt es den Namen schon, kommt die vorhandene zurück), umbenennen, löschen (ihre Einträge zählen dann zu „Sonstiges“)
  const sameCat = (n, not = "") => Object.keys(CATS).find(id => id !== not && fold(CATS[id].n) === fold(n)) || null;
  function addOwn(n, k = "want") {
    const db = read(), o = cleanOwn({ id: newId("u"), n, k }), had = o && sameCat(o.n);
    if (!o || had) return had;
    if (db.own.length >= 12) return null;
    write({ ...db, own: [...db.own, o] }, { own: o.id });
    return o.id;
  }
  function updateOwn(id, patch) {
    const db = read(), o = cleanOwn({ ...db.own.find(x => x.id === id), ...patch, id });
    if (!o || !db.own.some(x => x.id === id) || sameCat(o.n, id)) return false;
    write({ ...db, own: db.own.map(x => (x.id === id ? o : x)) });
    return true;
  }
  function removeOwn(id) {
    const db = read(), move = e => (e.c === id ? { ...e, c: "other" } : e), { [id]: off, ...limits } = db.limits;
    if (!db.own.some(o => o.id === id)) return false;
    write({ ...db, own: db.own.filter(o => o.id !== id), limits, items: db.items.map(move), fix: db.fix.map(move), moves: db.moves.filter(m => m.from !== id && m.to !== id), rules: Object.fromEntries(Object.entries(db.rules).filter(([, v]) => v !== `out:${id}`)) });
    return true;
  }
  // Kategorie für Einträge wählen und merken: „food“, „gehalt“, „r:shop“ (Erstattung) oder „-“ (zählt nicht mit: Eintrag weg, das nächste
  // Mal auch). Gibt den vorigen Stand zurück – put() stellt ihn wieder her.
  function setCat(ids, v) {
    const db = read(), S = new Set(ids), hit = db.items.filter(e => S.has(e.id)), back = /^r:/.test(v), c = String(v).replace(/^r:/, "");
    if (!hit.length || !hit.every(e => c === "-" || (plus(e) && !back ? INC[c] : CATS[c]))) return [];
    write({ ...db, rules: hit.reduce((r, e) => learned(r, { n: e.n, t: plus(e) ? "in" : "out", c, r: back }), db.rules), items: c === "-" ? db.items.filter(e => !S.has(e.id)) : db.items.map(e => (S.has(e.id) ? clean(withCat(e, v)) : e)),
      fix: c === "-" || back ? db.fix : db.fix.map(f => (hit.some(e => e.f === f.id && e.c === f.c) ? { ...f, c } : f)) });   // Fixkosten: gilt auch für die nächsten Male
    return Object.assign(hit, { was: { rules: db.rules, fix: db.fix } });
  }
  // Frühere Fassung zurückholen (Rückgängig); drop = inzwischen neu entstandene Einträge
  function put(olds, drop = []) { const db = read(), D = new Set([...drop, ...olds.map(e => e.id)]); write({ ...db, ...(olds.was || {}), items: [...olds, ...db.items.filter(e => !D.has(e.id))] }); }
  // Einen Teil abspalten: „davon 20 € für Shopping“ oder „zahlt jemand anders“ (c = „-“)
  function split(id, a, c) {
    const db = read(), e = db.items.find(x => x.id === id), part = cents(a);
    if (!e || e.t !== "out" || !(part > 0) || part >= e.a || (c !== "-" && !CATS[c])) return null;
    const rest = clean({ ...e, a: e.a - part, o: e.o || e.a }), neu = c === "-" ? null : clean({ d: e.d, t: "out", a: part, c, n: e.n, r: e.r, s: 1 });
    write({ ...db, items: [...db.items.map(x => (x.id === id ? rest : x)), ...(neu ? [neu] : [])] });
    return { old: e, rest, neu };
  }
  const label = (t, c) => (t === "in" ? (INC[c] || INC.sonst).n : (CATS[c] || CATS.other).n);
  // Auswahl einer Kategorie. Geld herein ist eine Einnahme oder eine Erstattung („r:shop“), Geld hinaus eine Ausgabe; „-“ zählt nicht mit
  const valOf = e => (e.c && !e.q ? `${e.r ? "r:" : ""}${e.c}` : "");
  function withCat(e, v) {
    const { q, r, ...x } = e, back = /^r:/.test(v), c = String(v || "").replace(/^r:/, "");
    if (!c) return { ...x, ...(r ? { r } : {}), c: e.c || (e.t === "in" ? "sonst" : "other"), q: 1 };
    return !plus(e) ? { ...x, c } : back ? { ...x, t: "out", c, r: 1 } : { ...x, t: "in", c };
  }
  function options(isPlus, on = "", none = false) {
    const list = (O, pre = "") => Object.entries(O).filter(([id]) => !pre || id !== "save").map(([id, c]) => `<option value="${pre}${id}"${on === pre + id ? " selected" : ""}>${esc(c.n)}</option>`).join("");
    return `${on ? "" : '<option value="" selected>Kategorie?</option>'}${isPlus ? `<optgroup label="Einnahme">${list(INC)}</optgroup><optgroup label="Geld zurück für">${list(CATS, "r:")}</optgroup>` : list(CATS)}${none ? '<option value="-">Nicht mitzählen</option>' : ""}`;
  }

  // ---------- Fixkosten: Miete, Abos, Gehalt … am Fälligkeitstag gebucht ----------
  function addFix(e) {
    const f = cleanFix({ ...e, id: newId("f"), last: "" });
    if (!f) return null;
    const db = read();
    // Ist der erste Termin schon vorbei oder heute, wird er gleich gebucht; ältere Monate werden nicht nachgetragen
    write({ ...db, fix: [...db.fix, f], rules: learned(db.rules, e.learn ? f : null) }, { fix: f });
    const booked = runFixed().filter(x => x.f === f.id).pop() || null, now = read().fix.find(x => x.id === f.id) || f;
    return { fix: now, booked, next: nextDue(now) };
  }
  function updateFix(id, patch) { const db = read(), old = db.fix.find(f => f.id === id), n = old && cleanFix({ ...old, ...patch, id }); if (!n) return null; write({ ...db, fix: db.fix.map(f => (f.id === id ? n : f)) }); runFixed(); return n; }
  function removeFix(id) { const db = read(), n = db.fix.filter(f => f.id !== id); if (n.length === db.fix.length) return false; write({ ...db, fix: n }); return true; }
  const nextMonthOf = f => (f.last ? shift(f.last, f.every) : f.from);
  function nextDue(f) { return dueIn(nextMonthOf(f), f.day); }
  // Gekündigt: Läuft der Vertrag bis zum 9., wird an diesem Tag nicht mehr abgebucht
  const ends = (f, d) => !!f.to && d >= f.to, over = f => ends(f, nextDue(f));
  // Dieselbe laufende Zahlung mit neuem Preis: gleicher Name und nicht mehr als rund die Hälfte teurer oder ein Drittel billiger
  const sameName = (x, y) => { const a = ruleKey(x), b = ruleKey(y); return a.length > 2 && b.length > 2 && (a === b || a.startsWith(`${b} `) || b.startsWith(`${a} `)); };
  const near = (a, b) => a / b > .65 && a / b < 1.55, gapDays = (a, b) => Math.abs(Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 864e5));
  // Fällige Termine buchen. Steht dieselbe Zahlung in dem Monat schon im Buch (von Hand oder aus dem Kontoauszug), wird sie verknüpft.
  function runFixed() {
    const db = read(), now = todayIso(), items = [...db.items], added = [];
    let changed = false;
    const fix = db.fix.map(f => {
      let m = nextMonthOf(f), last = f.last, guard = 0, a = f.a;
      while (guard++ < 36 && dueIn(m, f.day) <= now && !ends(f, dueIn(m, f.day))) {
        const mine = e => !e.f && !e.r && !e.s && e.t === f.t && monthOf(e.d) === m, i0 = items.findIndex(e => mine(e) && e.c === f.c && Math.abs(e.a - f.a) <= Math.max(f.a * .02, .01));
        const i = i0 >= 0 ? i0 : items.findIndex(e => mine(e) && sameName(e.n, f.n) && near(e.a, f.a) && gapDays(e.d, dueIn(m, f.day)) <= 10);
        if (i >= 0) { items[i] = { ...items[i], f: f.id }; if (i0 < 0) a = items[i].a; }
        else { const it = clean({ d: dueIn(m, f.day), t: f.t, a: f.a, c: f.c, n: f.n, f: f.id, g: f.g }); items.push(it); added.push(it); }
        last = m; changed = true; m = shift(m, f.every);
      }
      return last === f.last ? f : { ...f, last, a };
    });
    if (changed) write({ ...db, items, fix }, { fixed: added });
    return changed ? read().items.filter(e => e.f && (added.some(a => a.id === e.id) || !db.items.some(o => o.id === e.id && o.f))) : [];
  }
  // Alles, was bis zu einem Tag noch fällig wird, der Reihe nach, auch über den Monatswechsel
  function ahead(until) {
    const now = todayIso(), out = [];
    for (const f of read().fix) for (let m = nextMonthOf(f), k = 0; k < 60; m = shift(m, f.every), k++) {
      const d = dueIn(m, f.day);
      if (d > until || ends(f, d)) break;
      if (d > now) out.push({ ...f, d });
    }
    return out.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
  }
  // Was in diesem Monat noch kommt (nur der laufende Monat hat offene Termine)
  const upcoming = (month = thisMonth()) => (month === thisMonth() ? ahead(dueIn(month, 31)) : []);
  // Gehört eine eingelesene Zahlung zu Fixkosten? → { f, e } (e = schon gebuchter Eintrag, null = erst in den nächsten Tagen fällig).
  // Ein Gehalt heißt am Konto meist wie der Arbeitgeber: Dort zählen Betrag und Tag.
  function fixFor(x) {
    const db = read();
    for (const f of x.r ? [] : db.fix) {
      if (f.t !== x.t || !(sameName(f.n, x.n) ? near(x.a, f.a) : x.t === "in" && x.a >= 300 && Math.abs(x.a / f.a - 1) < .1)) continue;
      const e = db.items.find(i => i.f === f.id && gapDays(i.d, x.d) <= 6);
      if (e || (!over(f) && gapDays(nextDue(f), x.d) <= 6)) return { f, e: e || null };
    }
    return null;
  }
  // … dann gilt der echte Betrag, für den Eintrag und ab jetzt für die Fixkosten. Gibt den vorigen Stand zurück (untakeFix)
  function takeFix({ f, e }, x) {
    const db = read(), neu = e ? clean({ ...e, a: x.a, d: x.d, h: x.h }) : clean({ ...x, c: f.c, f: f.id, g: f.g, q: 0 });
    write({ ...db, items: e ? db.items.map(i => (i.id === e.id ? neu : i)) : [neu, ...db.items], fix: db.fix.map(o => (o.id === f.id ? { ...o, a: x.a, last: e ? o.last : monthOf(nextDue(o)) } : o)) });
    return { f, e, id: neu.id };
  }
  function untakeFix({ f, e, id }) { const db = read(); write({ ...db, items: [...(e ? [e] : []), ...db.items.filter(i => i.id !== id)], fix: db.fix.map(o => (o.id === f.id ? f : o)) }); }
  const perMonth = f => f.a / f.every;
  // Regelmäßige Zahlungen erkennen: gleicher Name, ein Mal im Monat, ähnlicher Betrag, mindestens drei Monate – noch nicht als Fixkosten erfasst
  function findRecurring() {
    const db = read(), G = new Map(), from = shift(thisMonth(), -13), known = new Set(db.fix.map(f => `${f.t}|${ruleKey(f.n)}`));
    for (const e of db.items) {
      const k = `${e.t}|${ruleKey(e.n)}`;
      if (e.f || e.r || e.s || e.c === "food" || e.c === "out" || monthOf(e.d) < from || k.length < 5 || known.has(k) || db.nofix.includes(k)) continue;
      if (!G.has(k)) G.set(k, []);
      G.get(k).push(e);
    }
    const out = [];
    for (const [k, l] of G) {
      const months = [...new Set(l.map(e => monthOf(e.d)))].sort(), recent = monthDiff(months[months.length - 1], thisMonth()) <= 1;
      if (months.length < 3 || l.length > months.length * 1.2 || !recent) continue;
      const gaps = months.slice(1).map((m, i) => monthDiff(months[i], m)), every = gaps.every(g => g === 1) || gaps.filter(g => g === 1).length >= gaps.length * .75 ? 1 : gaps.every(g => g === 3) ? 3 : 0;
      if (!every) continue;
      const as = l.map(e => e.a).sort((a, b) => a - b), med = as[Math.floor(as.length / 2)];
      if (as.filter(a => Math.abs(a - med) <= Math.max(med * (l[0].t === "in" ? .1 : .03), .5)).length < as.length * .7) continue;
      // immer etwa am gleichen Tag (auch über den Monatswechsel)
      const dd = l.map(e => +e.d.slice(8, 10)), mid = dd.slice().sort((a, b) => a - b)[Math.floor(dd.length / 2)], off = x => { const d = Math.abs(x - mid); return Math.min(d, 30.5 - d); };
      if (dd.filter(x => off(x) <= 5).length < dd.length * .7) continue;
      const newest = l.slice().sort((a, b) => (a.d < b.d ? 1 : -1))[0], days = l.map(e => +e.d.slice(8, 10)).sort((a, b) => a - b);
      out.push({ key: k, t: newest.t, c: newest.c, n: newest.n, a: newest.a, day: days[Math.floor(days.length / 2)], every, months: months.length, last: monthOf(newest.d), g: newest.g });
    }
    return out.sort((a, b) => b.a - a.a).slice(0, 8);
  }
  function takeRecurring(key, yes) {
    const r = findRecurring().find(x => x.key === key), db = read();
    if (!r) return false;
    if (!yes) { write({ ...db, nofix: [...db.nofix, key] }); return true; }
    const f = cleanFix({ ...r, id: newId("f"), from: r.last });
    write({ ...db, fix: [...db.fix, f], items: db.items.map(e => (`${e.t}|${ruleKey(e.n)}` === key && !e.f ? { ...e, f: f.id } : e)) }, { fix: f });
    runFixed();
    return true;
  }

  // ---------- Bis zum nächsten Gehalt ----------
  // Der nächste Gehaltstag: aus den Fixkosten (kleine Nebeneinkünfte zählen nicht), sonst aus den letzten Monaten erkannt
  function payday() {
    const F = read().fix.filter(f => f.t === "in" && f.every === 1), big = Math.max(0, ...F.map(f => f.a)), now = todayIso();
    const I = F.filter(f => f.a >= big * .4).map(f => ({ d: nextDue(f), a: f.a, n: f.n, day: f.day, id: f.id }));
    if (!I.length) for (const r of findRecurring()) if (r.t === "in" && r.every === 1 && r.a >= 300) { let m = shift(r.last, 1); while (dueIn(m, r.day) <= now) m = shift(m, 1); I.push({ d: dueIn(m, r.day), a: r.a, n: r.n, day: r.day, id: "" }); }
    return I.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : b.a - a.a))[0] || null;
  }
  // Kontostand: der eingegebene Betrag und alles, was seither dazukam. Gleicher Tag: nur, was danach getippt wurde (die Zeit steckt in der Kennung)
  const madeAt = id => (/^b[0-9a-z]{13}$/.test(id) ? parseInt(id.slice(1, 9), 36) : 0);
  function balance() {
    const b = read().set.bal;
    if (!b) return null;
    const day = isoOf(new Date(b.at)), late = read().items.filter(e => e.d > day || (e.d === day && !e.h && madeAt(e.id) > b.at));
    return { v: cents(late.reduce((a, e) => a + (e.t === "in" ? e.a : -val(e)), b.v)), at: b.at, day, n: late.length, old: gapDays(todayIso(), day) > 35 };
  }
  const setOpt = patch => { const db = read(); write({ ...db, set: cleanSet({ ...db.set, ...patch }) }); return read().set; };
  const setBalance = v => setOpt({ bal: v === null ? null : { v, at: Date.now() } });
  // Alltag: was sonst am Tag ausgegeben wird, aus höchstens drei Monaten, ohne Fixkosten, Wohnen und einzelne große Anschaffungen
  const BIG = 250, daily = e => e.t === "out" && !e.f && e.c !== "save" && e.c !== "wohnen";
  function usual() {
    const items = read().items, first = items.length ? items[items.length - 1].d : "", now = todayIso(), from = [first, plusDays(now, -91)].sort()[1], n = first ? gapDays(now, from) : 0;
    return n < 14 ? null : items.reduce((a, e) => (daily(e) && e.a < BIG && e.d >= from && e.d < now ? a + val(e) : a), 0) / n;
  }
  // Was bis zum Gehalt (ohne Gehalt: bis Monatsende) noch abgeht, was dann vom Konto frei ist und wie lange es beim üblichen Tempo reicht
  function outlook() {
    const now = todayIso(), P = payday(), m = thisMonth(), eom = dueIn(m, 31), end = P ? P.d : gapDays(eom, now) < 5 ? dueIn(shift(m, 1), 31) : eom;
    const L = ahead(end).filter(f => !P || f.d < end), sum = t => L.filter(f => f.t === t).reduce((a, f) => a + f.a, 0), out = sum("out"), inc = sum("in"), days = Math.max(1, gapDays(end, now) + (P ? 0 : 1)), buf = read().set.buf || 0, bal = balance(), use = usual();
    const free = bal ? bal.v + inc - out - buf : null, line = [];
    let v = bal ? bal.v : 0, short = null;
    if (bal) for (let k = 0; k < days; k++) {
      const d = plusDays(now, k);
      if (k) v -= use || 0;
      for (const f of L) if (f.d === d) v += f.t === "in" ? f.a : -f.a;
      line.push({ d, v });
      if (v < 0 && !short) short = d;
    }
    return { pay: P, end, days, list: L, out, inc, buf, bal, use, free, perDay: free === null ? null : free / days, line, short };
  }
  // Jahres-, Halbjahres- und Quartalsbeträge: was dafür im Monat zur Seite gehört
  // Seltene Zahlungen: v = im Schnitt je Monat; later = noch Zeit zum Ansparen (left = Raten ab heute bis zur Fälligkeit, need = Rate dafür)
  function reserve() {
    const now = todayIso(), l = read().fix.filter(f => f.t === "out" && f.every > 1 && !over(f)).map(f => { const next = nextDue(f), left = Math.min(f.every, Math.floor(gapDays(next, now) / 30.4) + 1); return { ...f, next, monthly: perMonth(f), left, need: f.a / left }; }).sort((a, b) => (a.next < b.next ? -1 : 1));
    const later = l.filter(f => f.left > 1), sum = (L, k) => L.reduce((a, f) => a + f[k], 0);
    return { list: l, v: sum(l, "monthly"), later, need: sum(later, "need") };
  }

  // ---------- Limits je Kategorie ----------
  // Umschichten gilt nur für einen Monat: „45 € von Shopping“. Das eigentliche Limit bleibt, wie es ist
  const moved = (db, c, month) => db.moves.reduce((a, m) => (m.m !== month ? a : m.to === c ? a + m.v : m.from === c ? a - m.v : a), 0);
  const limitOf = (db, c, month) => (db.limits[c] ? Math.max(1, db.limits[c] + moved(db, c, month)) : null);
  // Woher ein Ausgleich kommen kann: Kategorien mit Limit, in denen auch nach den Fixkosten noch etwas übrig ist
  const spare = an => an.cats.filter(c => c.limit && !c.over).map(c => ({ id: c.id, n: c.n, v: Math.floor(c.limit - c.sum - c.soon) })).filter(c => c.v >= 5).sort((a, b) => b.v - a.v);
  function move(from, to, v) {
    const db = read(), m = cleanMove({ m: thisMonth(), from, to, v });
    if (!m || !db.limits[from] || !db.limits[to] || limitOf(db, from, m.m) - m.v < 1) return false;
    write({ ...db, moves: [...db.moves, m] }, { move: m });
    return true;
  }
  const movesOf = (c, month = thisMonth()) => read().moves.filter(m => m.m === month && (m.from === c || m.to === c));
  const unmove = (c, month = thisMonth()) => { const db = read(); write({ ...db, moves: db.moves.filter(m => m.m !== month || (m.from !== c && m.to !== c)) }); };
  function setLimit(c, v) {
    if (!CATS[c] || c === "save") return false;
    const db = read(), limits = { ...db.limits }, n = Math.round(Number(v));
    if (n > 0 && n < 1e6) limits[c] = n; else delete limits[c];
    write({ ...db, limits, moves: limits[c] ? db.moves : db.moves.filter(m => m.from !== c && m.to !== c) }, { limit: c });
    return true;
  }
  const setLimits = L => { const db = read(), limits = { ...db.limits }; for (const [c, v] of Object.entries(L)) { const n = Math.round(Number(v)); if (!CATS[c] || c === "save") continue; if (n > 0 && n < 1e6) limits[c] = n; else delete limits[c]; } write({ ...db, limits, moves: db.moves.filter(m => limits[m.from] && limits[m.to]) }); };   // alle auf einmal (budget-setup.js)
  // Vorschlag: etwas unter dem eigenen Schnitt, sonst der Richtwert vom Einkommen
  function suggestLimit(c, an = analyze()) {
    const x = an.cats.find(k => k.id === c), avg = x && x.avg > 0 ? x.avg : null, ref = an.base ? an.base * CATS[c].ref / 100 : null, r10 = v => Math.max(10, Math.round(v / 10) * 10);
    if (avg) return { v: r10(ref && avg > ref * 1.15 ? Math.max(avg * .85, ref) : avg), why: ref && avg > ref * 1.15 ? "15 % unter dem eigenen Schnitt" : "wie im Schnitt der Vormonate" };
    if (ref) return { v: r10(ref), why: `Faustregel ${CATS[c].ref} % vom Einkommen` };
    return x && x.sum > 0 ? { v: r10(x.fore || x.sum), why: "wie zuletzt" } : null;
  }

  // ---------- Sparziele ----------
  function addGoal(e) { const g = cleanGoal({ ...e, id: newId("g") }), db = read(); if (!g || db.goals.length >= 20) return null; write({ ...db, goals: [...db.goals, g] }, { goal: g }); return goals().find(x => x.id === g.id); }
  function updateGoal(id, patch) { const db = read(), old = db.goals.find(g => g.id === id), n = old && cleanGoal({ ...old, ...patch, id }); if (!n) return null; write({ ...db, goals: db.goals.map(g => (g.id === id ? n : g)) }); return n; }
  function removeGoal(id) { const db = read(), n = db.goals.filter(g => g.id !== id); if (n.length === db.goals.length) return false; write({ ...db, goals: n, items: db.items.map(e => { if (e.g !== id) return e; const { g, ...r } = e; return r; }) }); return true; }
  function goals() {
    const db = read(), now = thisMonth();
    return db.goals.map(g => {
      const pays = db.items.filter(e => e.g === g.id), got = g.start + pays.reduce((a, e) => a + e.a, 0), left = Math.max(0, g.goal - got), paid = pays.filter(e => monthOf(e.d) === now).reduce((a, e) => a + e.a, 0);
      // nötig je Monat: der laufende Monat zählt mit; was in ihm schon eingezahlt ist, wird angerechnet
      const months = g.by ? Math.max(1, monthDiff(now, g.by) + 1) : null, need = months && left > 0 ? (left + paid) / months : null;
      const since = pays.length ? pays.map(e => monthOf(e.d)).sort()[0] : null, span = since ? Math.min(6, monthDiff(since, now) + 1) : 0, from = span ? shift(now, 1 - span) : null;
      const pace = span ? pays.filter(e => monthOf(e.d) >= from).reduce((a, e) => a + e.a, 0) / span : 0;
      return { ...g, got, left, pct: Math.min(100, got / g.goal * 100), paid, months, need, late: !!(g.by && g.by < now && left > 0), pace, eta: left > 0 && pace > 0 && left / pace < 600 ? shift(now, Math.ceil(left / pace)) : null, done: left <= 0 };
    });
  }
  const payGoal = (id, a, d = todayIso()) => { const g = read().goals.find(x => x.id === id); return g ? add({ t: "out", c: "save", a, d, n: g.n, g: id }) : null; };
  function findGoal(low) {
    const words = s => fold(s).split(/[^a-z0-9]+/).filter(w => w.length > 2);
    return read().goals.find(g => { const w = words(g.n); return w.length && w.every(x => low.includes(x)); }) || null;
  }

  // ---------- Sätze verstehen ----------
  const ONES = { ein: 1, eine: 1, einen: 1, zwei: 2, drei: 3, vier: 4, "fünf": 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, "zwölf": 12, "fünfzehn": 15, zwanzig: 20, "dreißig": 30, vierzig: 40, "fünfzig": 50, sechzig: 60, siebzig: 70, achtzig: 80, neunzig: 90, hundert: 100, tausend: 1000 };
  const NUM_RE = new RegExp(`(^|[^\\wäöüß])(${Object.keys(ONES).sort((a, b) => b.length - a.length).join("|")})(?=\\s*(?:€|euro\\b))`, "gi");
  // gesprochene Beträge vereinheitlichen: „drei Euro“ → „3 Euro“, „3 Euro 20“ → „3,20 Euro“
  const spokenNum = t => String(t || "").replace(NUM_RE, (m, a, w) => `${a}${ONES[w.toLowerCase()]}`).replace(/(\d+)\s*(?:€|euro)\s*(\d{2})(?![\d.,]|\s*(?:€|euro|%|prozent|uhr))/gi, "$1,$2 Euro");
  // Betrag: „45“, „45,90“, „45.90“, „1.234,50“, „2.300“, „2300 €“, „€ 12“
  function amounts(text) {
    const out = [], re = /(?:€\s*)?(\d{1,3}(?:[.\s]\d{3})+|\d+)(?:,(\d{1,2})|\.(\d{1,2})(?!\d))?\s*(€|euro|eur\b)?/gi;
    let m;
    while ((m = re.exec(text))) {
      const whole = m[1].replace(/[.\s]/g, ""), dec = m[2] || m[3] || "";
      const v = Number(`${whole}${dec ? `.${dec}` : ""}`), end = m.index + m[0].length, tail = text.slice(end);
      const before = text.slice(Math.max(0, m.index - 1), m.index);
      if (!(v > 0) || /[\d.,]/.test(before)) continue;
      // Datumsangaben („am 3.12.“, „am 15.“, „bis 2027“) und Uhrzeiten nicht als Betrag nehmen
      if (/^\d{1,2}\.\d{1,2}\.?$/.test(m[0].trim()) && !m[4] && (/^\./.test(tail) || /\bam\s*$/i.test(text.slice(0, m.index)))) continue;
      if (/^\.\s*(jan|jän|feb|mär|mar|apr|mai|jun|jul|aug|sep|okt|nov|dez)/i.test(text.slice(end - 1)) || /^\.?\s*(jan|jän|feb|mär|mar|apr|mai|jun|jul|aug|sep|okt|nov|dez)/i.test(tail)) continue;
      if (!m[4] && /^\.(?!\d)/.test(tail) && /\b(am|jeden|zum|ab)\s*$/i.test(text.slice(0, m.index))) continue;
      if (!m[4] && /^(19|20)\d\d$/.test(m[1]) && !dec && /\b(bis|ende|anfang|mitte|jahr|januar|jänner|feber|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember)\s*$/i.test(text.slice(0, m.index))) continue;
      if (/^:\d/.test(tail) || /^\s*uhr/i.test(tail) || /^\s*(%|(?:prozent|monate?n?|jahre?n?|tage?n?|wochen?|mal|x|stück)(?![a-zäöü]))/i.test(tail)) continue;
      out.push({ v, i: m.index, len: m[0].length, cur: !!m[4] || /€/.test(m[0]) });
    }
    return out;
  }
  const WD = ["sonntag", "montag", "dienstag", "mittwoch", "donnerstag", "freitag", "samstag"];
  const MON = { jan: 1, feb: 2, mar: 3, marz: 3, apr: 4, mai: 5, jun: 6, jul: 7, aug: 8, sep: 9, okt: 10, nov: 11, dez: 12 };
  function dateOf(low, base = new Date()) {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate());
    if (/\bvorgestern\b/.test(low)) { d.setDate(d.getDate() - 2); return isoOf(d); }
    if (/\bgestern\b/.test(low)) { d.setDate(d.getDate() - 1); return isoOf(d); }
    let m = /\bam (\d{1,2})\.\s?(\d{1,2})\.?(\d{2,4})?/.exec(low) || /\b(\d{1,2})\.(\d{1,2})\.(\d{2,4})?(?!\d)/.exec(low);
    if (m) {
      const day = +m[1], mon = +m[2], y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : d.getFullYear();
      if (day >= 1 && day <= 31 && mon >= 1 && mon <= 12) { const x = new Date(y, mon - 1, day); if (!m[3] && x > d) x.setFullYear(y - 1); return isoOf(x); }
    }
    m = /\b(\d{1,2})\.\s?(jan|feb|marz|mar|apr|mai|jun|jul|aug|sep|okt|nov|dez)[a-z]*/.exec(low);
    if (m) { const x = new Date(d.getFullYear(), MON[m[2]] - 1, +m[1]); if (x > d) x.setFullYear(d.getFullYear() - 1); return isoOf(x); }
    m = /\bam (\d{1,2})\.(?!\d)/.exec(low);   // „am 15.“ = der letzte 15.
    if (m && +m[1] >= 1 && +m[1] <= 31) { const x = new Date(d.getFullYear(), d.getMonth(), Math.min(+m[1], lastDay(isoOf(d).slice(0, 7)))); if (x > d) x.setMonth(x.getMonth() - 1); return isoOf(x); }
    const w = WD.findIndex(n => new RegExp(`\\b(am |letzten |vergangenen )?${n}\\b`).test(low));
    if (w >= 0) { let back = (d.getDay() - w + 7) % 7; if (back === 0) back = 7; d.setDate(d.getDate() - back); return isoOf(d); }
    return isoOf(d);
  }
  // Ganze Wörter: kurze Stichwörter und solche, die auch der Anfang eines anderen Wortes sind („Überweisung“ ist nicht Uber, „Buchung“ kein
  // Buch, „Sparrate“ kein Spar). Allgemeine Wörter zählen nur, wenn kein Geschäft genannt ist: „Kaffee bei Hofer“, „Einkauf bei Ikea“
  const RX = new Map(), WHOLE = new Set(["drei", "auto", "uber", "spar", "buch", "bezug", "arbo"]), GENERIC = new Set(["einkauf", "eingekauft", "markt", "bank", "ticket", "getranke", "bier", "snack", "eis", "kaffee", "nordsee", "bar"]);
  const kwRe = k => { let r = RX.get(k); if (!r) { r = new RegExp(`${k.length >= 8 ? "" : "(^|[^a-z])"}${k.replace(/[.*+?^${}()|[\]\\&]/g, "\\$&")}${k.replace(/[^a-z]/g, "").length <= 3 || WHOLE.has(k) ? "(?![a-z0-9])" : ""}`); RX.set(k, r); } return r; };
  const foldCat = s => fold(String(s || "").replace(/(^|[\s,.;:(])über(?=[\s,.;:)]|$)/g, "$1").replace(/(^|\s)bar(?=\s+(?:be|ge)?zahl)/gi, "$1"));   // „Zahlung über 15 €“, „bar bezahlt“
  function catOf(low, t, strict = false) {   // strict: allgemeine Wörter zählen nicht
    // selbst gelernte Zuordnung zuerst (längster passender Name), dann die Stichwörter
    const key = ` ${ruleKey(low)} `;
    let best = null, bestLen = 0;
    for (const [k, v] of Object.entries(read().rules)) if (v.startsWith(`${t}:`) && !v.endsWith("-") && k.length > bestLen && key.includes(` ${k} `)) { best = v.slice(t.length + 1); bestLen = k.length; }
    if (best) return best;
    let soft = null, softLen = 0;
    for (const [id, c] of Object.entries(t === "in" ? INC : CATS).sort((a, b) => (b[1].own || 0) - (a[1].own || 0))) for (const k of c.kw) {   // eigene Kategorien gewinnen bei gleich langem Wort
      if (GENERIC.has(k)) { if (k.length > softLen && kwRe(k).test(low)) { soft = id; softLen = k.length; } } else if (k.length > bestLen && kwRe(k).test(low)) { best = id; bestLen = k.length; }
    }
    return best || (strict ? null : soft);
  }
  const FILLER = /\b(ich|jetzt|eben|gerade|schon|auch|habe|hab|hat|heute|gestern|vorgestern|letzten|vergangenen|euro|eur|ausgegeben|bezahlt|gezahlt|gekauft|bekommen|verdient|eingenommen|erhalten|eingekauft|gegessen|getrunken|gespart|zurückgelegt|zurueckgelegt|eingezahlt|kostet|kosten|für|fur|fuer|bei|beim|im|am|um|uhr|und|noch|mal|so|etwa|rund|ca|immer|monatlich|jährlich|vierteljährlich|halbjährlich|jeden|jedes|monat|jahr|pro|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)\b/gi;
  const ARTICLE = /^(der|die|das|den|dem|des|ein|eine|einen|einem|mein|meine|meinen|meinem)\s+/i;
  function noteOf(text, amt) {
    const rest = (text.slice(0, amt.i) + " " + text.slice(amt.i + amt.len)).replace(/\b\d{1,2}\.\s?\d{1,2}\.(\d{2,4})?/g, " ").replace(/\b(am|jeden|zum)\s+\d{1,2}\.(?!\d)/gi, " ").replace(/\b\d{1,2}(:\d{2})?\s*uhr\b/gi, " ")
      .replace(/\b(jeden|jedes|pro|im|alle)\s+(?:\d+\s+|drei\s+|sechs\s+)?(monate?|jahr|quartal)\b/gi, " ").replace(/\s+/g, " ").trim();
    const m = /\b(?:bei|beim|im|in der|in|fur|fuer|für|fürs|furs|von|vom|an)\s+([A-Za-zÄÖÜäöüß0-9&' .-]{2,40}?)(?=[,.;!?]|\s+(?:ausgegeben|bezahlt|gezahlt|gekauft|eingekauft|bekommen|verdient|eingenommen|erhalten|gegessen|gespart|zurückgelegt|eingezahlt|heute|gestern|vorgestern|monatlich|jährlich|am)\b|$)/i.exec(rest);
    const n = (m ? m[1].replace(/\s(zurück[a-zäöü]*|(?:rück)?erstattet|storniert)$/i, "") : rest.replace(FILLER, " ").replace(/(^|\s)(für|jährlich|vierteljährlich|halbjährlich|zurück[a-zäöü]*|(?:rück)?erstatt[a-zäöü]*|rückzahlung|storniert|storno|geld(?=\s+zurück))(?=\s|$)/gi, " ")).replace(/[€,;]/g, " ").replace(/\s+/g, " ").trim().replace(ARTICLE, "").replace(/^[-–.\s]+|[-–.\s]+$/g, "");
    const verb = { getankt: "Tanken", eingekauft: "Einkauf", gegessen: "Essen" }[n.toLowerCase()];
    return (verb || n.charAt(0).toUpperCase() + n.slice(1)).slice(0, 40);
  }
  const everyOf = low => { const r = EVERY_RE.find(([, re]) => re.test(low)); return r ? r[0] : /\bjeden \d{1,2}\.(?!\d)/.test(low) ? 1 : 0; };
  // Ein Satz → Einträge (mehrere mit „und“ oder Komma: „Billa 45 und Tanken 60“). Gibt [] zurück, wenn es nicht nach Geld klingt.
  function parse(input, base = new Date()) {
    const raw = spokenNum(String(input || "").trim());
    if (!raw || raw.length > 300) return [];
    const low = fold(raw);
    if (/\b(aktie|aktien|etf-?anteil|stuck|kurs|alarm|watchlist|merkliste|depot ist)\b/.test(low) && !/\b(sparplan|depot)\b.*\b(eingezahlt|uberwiesen|gespart)\b/.test(low)) return [];
    const all = amounts(raw);
    if (!all.length) return [];
    const parts = all.length > 1 ? raw.split(/\s*(?:,(?!\d)|;|\bund\b|\bplus\b|\bsowie\b)\s*/i).filter(p => amounts(p).length) : [raw];
    const sharedDate = dateOf(low, base), sharedIn = IN_VERB.test(low) && !OUT_VERB.test(low), sharedOut = OUT_VERB.test(low), sharedEvery = everyOf(low);
    const out = [];
    for (const p of parts) {
      const pl = fold(p), am = amounts(p)[0];
      if (!am) continue;
      const pk = foldCat(p), inCat = catOf(pk, "in"), outCat = catOf(pk, "out"), saved = SAVE_VERB.test(pl);
      let t = null;
      if (saved) t = "out";
      else if (IN_VERB.test(pl) && !OUT_VERB.test(pl)) t = "in";
      else if (OUT_VERB.test(pl)) t = "out";
      else if (inCat && !outCat) t = "in";
      else if (outCat) t = "out";
      else if (sharedIn) t = "in";
      else if (sharedOut) t = "out";
      // ohne Hinweis auf Geld (kein €, kein Verb, keine Kategorie) ist es wohl kein Eintrag
      const every = everyOf(pl) || (parts.length > 1 && /\b(alles|jeweils|beides)\b/.test(low) ? sharedEvery : 0);
      if (!t && !am.cur && !every) continue;
      const back = !saved && !everyOf(pl) && BACK.test(pl) && !/steuer|finanzamt|veranlagung/.test(pl) && outCat && outCat !== "save";
      if (back) t = "out";
      const tt = t || "out", goal = tt === "out" && (saved || outCat === "save") ? findGoal(pl) : null;
      const c = saved ? "save" : (tt === "in" ? inCat : outCat) || (tt === "in" ? "sonst" : "other");
      const dated = /\b(gestern|vorgestern|am \d|\d{1,2}\.\d{1,2}\.|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)\b/.test(pl) || new RegExp(`\\d{1,2}\\. ?${MON_N}`).test(pl);
      const e = { t: tt, a: am.v, c, d: dated ? dateOf(pl, base) : sharedDate, n: goal ? goal.n : noteOf(p, am), sure: !!(t && (saved || (tt === "in" ? inCat : outCat))), dirKnown: !!t, ...(back ? { r: 1 } : {}) };
      if (goal) e.g = goal.id;
      if (every) {
        const m = /\b(?:am|jeden|zum) (\d{1,2})\.(?!\d)/.exec(pl);
        e.every = every;
        e.day = m && +m[1] >= 1 && +m[1] <= 31 ? +m[1] : /\b(monatsanfang|ersten)\b/.test(pl) ? 1 : /\b(monatsende|monatsletzten|letzten)\b/.test(pl) ? 31 : +e.d.slice(8, 10);
        if (m || /\b(monatsanfang|ersten|monatsende|monatsletzten)\b/.test(pl)) e.d = `${isoOf(base).slice(0, 7)}-01`;
      }
      out.push(e);
    }
    return out;
  }
  // „Höchstens 300 Euro für Essen“, „Limit Shopping 100“ → { c, v }
  function parseLimit(input) {
    const raw = spokenNum(input), low = fold(raw), am = amounts(raw);
    if (!/\b(limit|obergrenze|budget|hochstens|maximal|nicht mehr als|nur noch)\b/.test(low)) return null;
    const c = catOf(low.replace(/\b(limit|obergrenze|budget|euro)\b/g, " "), "out") || (/\bessen\b/.test(low) && !/\b(auswarts|gehen|restaurant|lokal)\b/.test(low) ? "food" : null) || Object.keys(CATS).find(k => fold(CATS[k].n).split(/[^a-z]+/).some(w => w.length > 3 && low.includes(w)));
    return { c: c === "save" ? null : c, v: am.length ? am[am.length - 1].v : null, off: /\b(losch|entfern|aufheb|weg|kein)/.test(low) };
  }
  // „Ich spare auf ein Fahrrad 1.200 Euro bis Juni“ → { n, goal, by }
  function parseGoal(input, base = new Date()) {
    const raw = spokenNum(input), low = fold(raw), am = amounts(raw).sort((a, b) => b.v - a.v)[0];
    if (!am) return null;
    const m = new RegExp(`\\bbis (?:ende |anfang |mitte )?(?:im |zum |nachsten |nachstes )?(${MON_N})(?:\\s*(\\d{4}))?`).exec(low), y = base.getFullYear();
    let by = null, k;
    if (m) { const mon = MON[m[1].slice(0, 3)]; by = `${m[2] || (mon <= base.getMonth() + 1 ? y + 1 : y)}-${pad(mon)}`; }
    else if ((k = /\bbis (?:ende )?(\d{4})\b/.exec(low))) by = `${k[1]}-12`;
    else if ((k = /\bin (\d{1,3}) monaten?\b/.exec(low))) by = shift(isoOf(base).slice(0, 7), +k[1]);
    else if ((k = /\bin (\d{1,2}|einem|zwei|drei|vier|funf) jahre?n?\b/.exec(low))) by = shift(isoOf(base).slice(0, 7), 12 * (+k[1] || { einem: 1, zwei: 2, drei: 3, vier: 4, funf: 5 }[k[1]]));
    else if (/\b(weihnachten)\b/.test(low)) by = `${base.getMonth() === 11 ? y + 1 : y}-12`;
    else if (/\bsommer\b/.test(low) && /\bbis\b/.test(low)) by = `${base.getMonth() >= 6 ? y + 1 : y}-07`;
    const rest = `${raw.slice(0, am.i)} ${raw.slice(am.i + am.len)}`.replace(/\bbis (?:ende |anfang |mitte )?(?:im |zum |nächsten |nächstes )?(?:(?:jänner|januar|feber|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember)(?:\s*\d{4})?|\d{4}|weihnachten|sommer)(?![a-zäöü])/i, " ").replace(/\bin \S+ (monaten?|jahre?n?)\b/i, " ").replace(/\s+/g, " ").trim();
    const n = /(?:\bauf|\bfür|\bfuer|\bsparziel|\bziel)\s*:?\s+(?:(?:ein|eine|einen|den|die|das|der|mein|meine|meinen|unser|unseren|neues|neuer|neuen)\s+)*([A-Za-zÄÖÜäöüß0-9&' -]{2,30}?)(?=\s+(?:sparen|spare|zurücklegen|ansparen|haben|mit|von|und|möchte|will)\b|[,.;!?]|$)/i.exec(rest);
    const name = n ? n[1].trim() : "";
    return { n: name ? name.charAt(0).toUpperCase() + name.slice(1) : "", goal: am.v, by };
  }

  // ---------- Auswertung ----------
  function sums(items, month) {
    const r = { income: 0, out: 0, save: 0, back: 0, vari: 0, cats: {}, vcats: {}, vn: {}, inc: {}, notes: {}, n: 0 };
    for (const e of items) {
      if (monthOf(e.d) !== month) continue;
      r.n++;
      if (e.t === "in") { r.income += e.a; r.inc[e.c] = (r.inc[e.c] || 0) + e.a; continue; }
      r.cats[e.c] = (r.cats[e.c] || 0) + val(e);
      if (e.c === "save") { r.save += e.a; continue; }
      r.out += val(e);
      if (e.r) r.back += e.a;   // Erstattungen ziehen ab, werden aber nicht hochgerechnet
      else if (!e.f && e.c !== "wohnen") { r.vari += e.a; r.vcats[e.c] = (r.vcats[e.c] || 0) + e.a; r.vn[e.c] = (r.vn[e.c] || 0) + 1; }   // laufende Ausgaben: nur sie werden hochgerechnet
      if (e.n) r.notes[e.n] = (r.notes[e.n] || 0) + val(e);
    }
    return r;
  }
  function analyze(month = thisMonth()) {
    const db = read(), items = db.items, running = month === thisMonth(), day = running ? new Date().getDate() : lastDay(month), daysIn = lastDay(month);
    const cur = sums(items, month), prev = [1, 2, 3].map(k => sums(items, shift(month, -k))).filter(s => s.n >= 4);
    const up = upcoming(month), upIn = up.filter(f => f.t === "in").reduce((a, f) => a + f.a, 0), upSave = up.filter(f => f.t === "out" && f.c === "save").reduce((a, f) => a + f.a, 0), upOut = up.filter(f => f.t === "out" && f.c !== "save").reduce((a, f) => a + f.a, 0);
    // Einkommen, mit dem der Monat rechnet: gebucht + noch erwartet; fehlt das Gehalt noch, wie zuletzt
    const pi = prev.filter(s => s.income > 0), avgInc = pi.length ? pi.reduce((a, s) => a + s.income, 0) / pi.length : 0, known = cur.income + upIn, assumed = running && avgInc > 0 && known < avgInc * .5, expect = assumed ? avgInc : known;
    const total = cur.out + cur.save, base = expect > 0 && expect >= total * .5 ? expect : 0, early = running && day < 5;
    const grow = v => (running && !early && day < daysIn ? v / day * daysIn : v);
    // Jahres- und Quartalszahlungen (z. B. Versicherung) zählen beim Vergleichen nur mit ihrem Monatsanteil
    const rare = {};
    for (const e of items) if (e.f && e.t === "out" && monthOf(e.d) === month) { const f = db.fix.find(x => x.id === e.f); if (f && f.every > 1) rare[e.c] = (rare[e.c] || 0) + e.a * (1 - 1 / f.every); }
    const cats = Object.keys(CATS).map(id => {
      const c = CATS[id], sum = cur.cats[id] || 0, share = base ? sum / base * 100 : total ? sum / total * 100 : 0, soon = up.filter(f => f.t === "out" && f.c === id).reduce((a, f) => a + f.a, 0);
      const avg = prev.length ? prev.reduce((a, s) => a + (s.cats[id] || 0), 0) / prev.length : null, limit = limitOf(db, id, month);
      const cap = base ? c.warn : c.exp === null ? null : c.exp * 1.25, vari = cur.vcats[id] || 0;
      const fore = running && (cur.vn[id] || 0) >= 3 && day >= 7 ? sum - vari + soon + grow(vari) : sum + soon;
      // ohne Einkommen erst ab genug Einträgen vergleichen – sonst ist eine einzige Ausgabe gleich „100 %“
      const calm = sum - (rare[id] || 0), wide = (base > 0 || (total >= 300 && cur.n >= 5)) && id !== "save" && sum > 0 && cap !== null && share * calm / sum > cap;
      const over = limit ? sum > limit : wide, tight = !!limit && !over && (sum + soon > limit * .8 || fore > limit);
      const more = avg !== null && avg > 0 && calm > avg * 1.25 && calm - avg >= 30;
      const mark = id === "save" ? (base ? base * c.ref / 100 : null) : limit || (base ? base * c.ref / 100 : total && cur.n >= 5 && total >= 300 ? total * c.exp / 100 : null);
      return { id, n: c.n, k: c.k, sum, share, ref: base ? c.ref : c.exp, warn: base ? c.warn : null, over, tight, more, avg, limit, set: db.limits[id] || null, moved: limit ? moved(db, id, month) : 0, left: limit ? limit - sum : null, soon, fore, mark, wide, rare: rare[id] ? sum - calm : 0 };
    }).filter(c => c.sum !== 0 || c.soon > 0 || c.limit || c.id === "save");
    const pace = running && day < daysIn && cur.out > 0 && !early ? cur.out - cur.vari + upOut + grow(cur.vari) : null;
    const left = known > 0 || !running ? (cur.income ? cur.income - cur.out - cur.save : null) : null;
    const rest = running && base ? base - Math.max(pace || 0, cur.out + upOut) - cur.save - upSave : left;
    const rate = base && !early ? (cur.save + upSave + Math.max(0, rest || 0)) / base * 100 : null;
    const need = cats.filter(c => c.k === "need").reduce((a, c) => a + c.sum, 0), want = cats.filter(c => c.k === "want").reduce((a, c) => a + c.sum, 0);
    const groups = base && !early ? { need: need / base * 100, want: want / base * 100, save: rate } : null;
    // Noch frei bis Monatsende: Einkommen − ausgegeben − Fixkosten, die noch kommen − Gespartes − was die Sparziele diesen Monat noch brauchen − Puffer
    const G = goals(), forGoals = running ? G.filter(g => g.need && !g.done).reduce((a, g) => a + Math.max(0, g.need - g.paid - up.filter(f => f.g === g.id).reduce((s, f) => s + f.a, 0)), 0) : 0;
    const days = daysIn - day + 1, buf = db.set.buf || 0, fv = expect - cur.out - cur.save - upOut - upSave - forGoals - buf;
    const free = running && expect > 0 && base ? { v: fv, days, perDay: fv / days, expect, assumed, out: cur.out, soon: upOut, saved: cur.save + upSave, goals: forGoals, buf } : null;
    // Auffälliges, das Wichtigste zuerst
    const flags = [];
    for (const c of cats) {
      const why = [];
      let rank = 0;
      if (c.limit && c.over) { rank = 4; why.push(`${e0(c.sum)} von ${e0(c.limit)} – ${e0(c.sum - c.limit)} über dem Limit`); }
      else if (!c.limit && c.over) { rank = 3; why.push(base ? `${fmt(c.share, 0)} % des Einkommens, Richtwert etwa ${c.ref} %` : `${fmt(c.share, 0)} % der Ausgaben, im Schnitt sind es in Österreich ${c.ref} %`); }
      if (c.more) { rank = Math.max(rank, 2); why.push(`${e0(c.sum - c.avg)} mehr als im ${prev.length > 1 ? "Schnitt der Vormonate" : "Vormonat"} (${e0(c.avg)})`); }
      if (c.tight) { rank = Math.max(rank, 1); why.push(c.left > 0 && c.fore > c.limit ? `noch ${e0(c.left)} bis zum Limit – bei diesem Tempo wird es überschritten` : `noch ${e0(Math.max(0, c.left))} bis zum Limit`); }
      if (rank) flags.push({ id: c.id, n: c.n, sum: c.sum, rank, text: why.join("; "), tip: CATS[c.id].tip, limit: !!c.limit });
    }
    flags.sort((a, b) => b.rank - a.rank || b.sum - a.sum);
    if (groups && groups.want > 35 && !flags.some(f => CATS[f.id].k === "want")) flags.push({ id: "want", n: "Wünsche insgesamt", sum: want, rank: 2, text: `${fmt(groups.want, 0)} % des Einkommens (Faustregel: höchstens rund 30 %)`, tip: CATS.shop.tip });
    const tips = flags.slice(0, 3).map(f => f.tip);
    if (rate !== null && rate < 10) tips.push(`Die Sparquote liegt bei ${fmt(Math.max(0, rate), 0)} %. Faustregel: 10 bis 20 % zur Seite legen. ${CATS.save.tip}`);
    else if (rate !== null && rate >= 20) tips.push(`Sehr gut: ${fmt(rate, 0)} % des Einkommens bleiben übrig. Was nicht als Notgroschen gebraucht wird (3 bis 6 Monatsausgaben), kann langfristig breit gestreut angelegt werden.`);
    if (!base && total) tips.push("Auch die Einnahmen eintragen (z. B. „Gehalt 2.300 bekommen“) – dann wird mit dem Einkommen verglichen statt nur mit den Ausgaben.");
    if (tips.length < 2 && total) tips.push("Notgroschen zuerst: drei bis sechs Monatsausgaben auf einem Tagesgeldkonto, bevor investiert wird.");
    const top = Object.entries(cur.notes).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n, s]) => ({ n, sum: s }));
    return { month, running, day, daysIn, income: cur.income, expect, assumed, base, out: cur.out, saved: cur.save, left, rate, cats, groups, flags, tips, top, back: cur.back, n: cur.n, prevN: prev.length, pace, free, up, upOut, upIn, upSave,
      prevOut: prev.length ? prev.reduce((a, s) => a + s.out, 0) / prev.length : null };
  }
  // Tempo im Monat: Alltagsausgaben Tag für Tag (Fixkosten und Wohnen machen sonst Stufen) gegen dasselbe Geld gleichmäßig verteilt.
  // plan = was für den Alltag da ist – so ist der Abstand der Linie zum Ende von plan genau „noch frei“. Ohne Einkommen: wie im Vormonat
  function tempo(an) {
    const items = read().items, n = an.daysIn, run = (month, to) => { const D = Array(to).fill(0); for (const e of items) if (monthOf(e.d) === month && daily(e) && +e.d.slice(8) <= to) D[+e.d.slice(8) - 1] += val(e); let s = 0; return D.map(v => (s = cents(s + v))); };
    const pts = run(an.month, an.day), v = pts[pts.length - 1] || 0, pm = shift(an.month, -1), was = items.some(e => monthOf(e.d) < pm) || items.some(e => monthOf(e.d) === pm && e.d <= dueIn(pm, 3)) ? run(pm, lastDay(pm)) : null, prev = was && was[was.length - 1] > 0 ? was[was.length - 1] : null;
    const free = an.free ? an.free.v : !an.running && an.left !== null ? an.left : null, plan = free !== null ? v + free : prev, ideal = plan !== null ? plan * an.day / n : null;
    return { pts, days: n, day: an.day, v, plan: plan > 0 ? plan : null, by: free !== null ? "free" : prev !== null ? "prev" : "", ideal, diff: plan > 0 ? ideal - v : null, prev: was };
  }
  // Die letzten Monate im Vergleich (Ausgaben ohne Sparen, Einnahmen), älteste zuerst
  function history(n = 6, end = thisMonth()) {
    const items = read().items, first = items.length ? items.reduce((a, e) => (e.d < a ? e.d : a), "9999").slice(0, 7) : end;
    return Array.from({ length: n }, (_, i) => shift(end, i - n + 1)).filter(m => m >= first).map(m => { const s = sums(items, m); return { m, out: s.out, income: s.income, saved: s.save, n: s.n }; });
  }
  // Kurzfassung für die KI: Anteile, Beträge nur auf Wunsch
  function summary(an, amountsToo = false) {
    if (!an.n) return "";
    const lines = [`Monat ${an.month}${an.running ? ` (bis Tag ${an.day} von ${an.daysIn})` : ""}: ${an.income ? `Einnahmen ${amountsToo ? e0(an.income) : "vorhanden"}, ` : "keine Einnahmen eingetragen, "}Ausgaben ${amountsToo ? e0(an.out) : an.base ? `${fmt(an.out / an.base * 100, 0)} % des Einkommens` : "vorhanden"}${an.rate !== null ? `, voraussichtliche Sparquote ${fmt(Math.max(0, an.rate), 0)} %` : ""}.`];
    for (const c of an.cats.filter(c => c.sum > 0)) lines.push(`- ${c.n}: ${amountsToo ? `${e0(c.sum)}, ` : ""}${fmt(c.share, 0)} % ${an.base ? "des Einkommens" : "der Ausgaben"}${c.limit ? `, eigenes Limit zu ${fmt(c.sum / c.limit * 100, 0)} % ausgeschöpft` : ""}${c.over && !c.limit ? " (über Richtwert)" : ""}${c.more ? " (mehr als sonst)" : ""}`);
    const F = read().fix.filter(f => f.t === "out"), G = goals().filter(g => !g.done);
    if (F.length) lines.push(`- Fixkosten und Abos: ${F.length}${amountsToo ? `, zusammen ${e0(F.reduce((a, f) => a + perMonth(f), 0))} im Monat` : an.base ? `, zusammen ${fmt(F.reduce((a, f) => a + perMonth(f), 0) / an.base * 100, 0)} % des Einkommens` : ""}`);
    for (const g of G.slice(0, 5)) lines.push(`- Sparziel: ${fmt(g.pct, 0)} % erreicht${g.by ? `, bis ${g.by}` : ""}`);
    return lines.join("\n");
  }

  // ---------- Suchen, Tage, Auffälliges, Excel ----------
  const MONTHS = ["janner|januar|jan", "feber|februar|feb", "marz|mar", "april|apr", "mai", "juni|jun", "juli|jul", "august|aug", "september|sept|sep", "oktober|okt", "november|nov", "dezember|dez"];
  // „billa über 50“, „november“, „#rom“, „lebensmittel letzte woche“: Wörter in Name oder Kategorie, dazu Betrag und Zeitraum
  function find(q, items = read().items) {
    let low = ` ${fold(q).replace(/[„“"?!]/g, " ").replace(/\s+/g, " ").trim()} `;
    const F = [], n = s => Number(s.replace(",", ".")), N = "(\\d+(?:[.,]\\d{1,2})?)(?: ?(?:€|euro?))?(?=[ .,]|$)", now = new Date(), day = k => isoOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() + k)), wd = (now.getDay() + 6) % 7;
    const take = (re, f) => { low = low.replace(re, (...m) => { const t = f(m); if (t) F.push(t); return t ? " " : m[0]; }); };
    const span = (a, b) => e => e.d >= a && e.d <= b, month = m => e => monthOf(e.d) === m;
    take(new RegExp(` (?:zwischen|von) ${N} (?:und|bis) ${N}`), m => { const [a, b] = [n(m[1]), n(m[2])].sort((x, y) => x - y); return e => e.a >= a && e.a <= b; });
    take(new RegExp(` (?:uber|ab|mehr als|mindestens|>=?) ?${N}`), m => { const v = n(m[1]), eq = /ab|mind|=/.test(m[0]); return e => (eq ? e.a >= v : e.a > v); });
    take(new RegExp(` (?:unter|weniger als|hochstens|maximal|bis|<=?) ?${N}`), m => { const v = n(m[1]), eq = /hochst|max|bis|=/.test(m[0]); return e => (eq ? e.a <= v : e.a < v); });
    take(/ (\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})?(?= |$)/, m => { const tail = `-${pad(+m[2])}-${pad(+m[1])}`, y = m[3] ? String(m[3]).padStart(4, "20") : ""; return e => (y ? e.d === y + tail : e.d.endsWith(tail)); });
    take(/ (heute|vorgestern|gestern)(?= |$)/, m => { const d = day(m[1] === "heute" ? 0 : m[1] === "gestern" ? -1 : -2); return e => e.d === d; });
    take(/ (?:(diese|letzte|vorige)r? )woche(?= |$)/, m => (m[1] === "diese" ? span(day(-wd), day(6 - wd)) : span(day(-wd - 7), day(-wd - 1))));
    take(/ (?:(diese|letzte|vorige)[nrsm]? )(monat|jahr)(?= |$)/, m => (m[2] === "monat" ? month(shift(thisMonth(), m[1] === "diese" ? 0 : -1)) : (y => e => e.d.startsWith(y))(String(now.getFullYear() - (m[1] === "diese" ? 0 : 1)))));
    MONTHS.forEach((w, i) => take(new RegExp(` (?:im )?(?:${w})(?: (20\\d\\d))?(?= |$)`), m => { const mm = `-${pad(i + 1)}-`; return e => e.d.slice(4, 8) === mm && (!m[1] || e.d.startsWith(m[1])); }));
    take(/ (20\d\d)(?= |$)/, m => e => e.d.startsWith(m[1]));
    take(/ (absetzbar(?:e[srn]?)?)(?= |$)/, () => e => !!e.x);
    take(/ (einnahmen?|ausgaben?|fixkosten|fix|erstattung(?:en)?|ohne kategorie)(?= |$)/, m => (/^ein/.test(m[1]) ? e => e.t === "in" : /^aus/.test(m[1]) ? e => e.t === "out" && !e.r : /^fix/.test(m[1]) ? e => !!e.f : /^erst/.test(m[1]) ? e => !!e.r : e => !!e.q));
    take(new RegExp(` ${N}`), m => { const v = n(m[1]); return e => Math.abs(e.a - v) < .005 || (Number.isInteger(v) && Math.floor(e.a) === v); });
    const W = low.replace(/ (?:bei|fur|am|im|in|der|die|das|und|€|euro) (?=\S)/g, " ").split(" ").filter(w => w.length > 1);
    if (W.length) F.push(e => { const hay = fold(`${e.n} ${label(e.t, e.c)}`), H = hay.split(/[\s,&/-]+/); return W.every(w => H.some(h => h.startsWith(w)) || (w.length > 3 && w[0] !== "#" && hay.includes(w))); });
    if (!F.length) return null;
    const l = items.filter(e => F.every(f => f(e))), M = new Map(), sum = { out: 0, in: 0, save: 0, k: 0 };
    for (const e of l) { if (e.t === "in") sum.in += e.a; else if (e.c === "save") sum.save += e.a; else { sum.out += val(e); if (!e.r) sum.k++; const m = monthOf(e.d); M.set(m, (M.get(m) || 0) + val(e)); } }
    return { items: l, out: sum.out, in: sum.in, save: sum.save, n: sum.k, avg: sum.k ? sum.out / sum.k : 0, months: [...M].sort((a, b) => (a[0] < b[0] ? 1 : -1)) };
  }
  // Je Tag: ausgegeben (ohne Sparen, Erstattungen abgezogen), davon own = ohne automatische Fixkosten, eingenommen, Anzahl
  function days(month) {
    const D = {};
    for (const e of read().items) if (monthOf(e.d) === month) { const x = D[e.d] = D[e.d] || { out: 0, own: 0, in: 0, n: 0 }; x.n++; if (e.t === "in") x.in += e.a; else if (e.c !== "save") { x.out += val(e); if (!e.f) x.own += val(e); } }
    return D;
  }
  // Trotz Kündigung abgebucht? Zweimal dieselbe Zahlung kurz hintereinander? Ein Abo teurer als zuletzt? „Passt so“ merkt sich y am neuesten Eintrag
  function checks(month = thisMonth()) {
    const G = new Map(), out = [];
    for (const e of read().items) if (e.t === "out" && !e.r && !e.s && e.c !== "save" && ruleKey(e.n).length > 1) { const k = ruleKey(e.n); if (!G.has(k)) G.set(k, []); G.get(k).push(e); }
    for (const l of G.values()) l.forEach((e, i) => {
      if (monthOf(e.d) !== month || e.y) return;
      const x = l[i + 1], z = l[i + 2], full = v => v.o || v.a, twin = l.slice(i + 1).find(v => full(v) === full(e));
      if (twin && !e.f && full(e) >= 10 && gapDays(e.d, twin.d) <= 1 && l.filter(v => full(v) === full(e) && gapDays(v.d, e.d) < 60).length === 2) out.push({ kind: "double", id: e.id, n: e.n, a: full(e), d: twin.d, d2: e.d });
      const g = x ? gapDays(e.d, x.d) : 0, times = Math.round(365 / g);
      if (x && g >= 25 && g < 400 && e.a >= x.a * 1.02 && e.a - x.a >= .3 && near(e.a, x.a) && ((e.f && e.f === x.f) || (z && Math.abs(z.a - x.a) < .01 && Math.abs(gapDays(x.d, z.d) - g) <= 6))) out.push({ kind: "price", id: e.id, n: e.n, a: e.a, was: x.a, more: (e.a - x.a) * times });
    });
    for (const f of read().fix) if (f.to) { const e = read().items.find(x => monthOf(x.d) === month && x.t === "out" && !x.r && !x.y && x.f !== f.id && x.d >= f.to && sameName(x.n, f.n) && near(x.a, f.a)); if (e && !out.some(o => o.id === e.id && o.kind === "double")) out.push({ kind: "ended", id: e.id, n: e.n, a: e.a, d: e.d, to: f.to }); }
    const rank = { ended: 0, double: 1, price: 2 };
    return out.sort((a, b) => rank[a.kind] - rank[b.kind] || (b.more || b.a) - (a.more || a.a)).slice(0, 4);
  }
  // Datei für Excel auf Deutsch: Strichpunkt und Dezimalkomma. Was wie eine Formel beginnt, bekommt ein Hochkomma davor
  function csv(items) {
    const q = s => `"${String(s ?? "").replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
    const rows = items.slice().sort((a, b) => (a.d < b.d ? -1 : 1)).map(e => [e.d.split("-").reverse().join("."), q(e.t === "in" ? "Einnahme" : e.r ? "Erstattung" : e.c === "save" ? "Gespart" : "Ausgabe"), (plus(e) ? e.a : -e.a).toFixed(2).replace(".", ","), q(label(e.t, e.c)), q(e.n), q([e.f ? "Fixkosten" : e.q ? "Kategorie offen" : "", e.x ? "absetzbar" : ""].filter(Boolean).join(", "))].join(";"));
    return `\ufeff${["Datum", "Art", "Betrag", "Kategorie", "Name", "Hinweis"].map(q).join(";")}\r\n${rows.join("\r\n")}`;
  }
  const monthName = m => new Date(+m.slice(0, 4), +m.slice(5, 7) - 1, 15).toLocaleDateString("de-AT", { month: "long", year: "numeric" });

  window.addEventListener("storage", e => { if (e.key === KEY) window.dispatchEvent(new CustomEvent("dtd:budget", { detail: null })); });
  window.DTD.budget = { list, add, addMany, remove, removeMany, update, setCat, valOf, withCat, options, put, split, val, plus, ruleOf, NONAME, fixFor, takeFix, untakeFix, find, days, checks, csv, learn, label, monthName, thisMonth, today: todayIso, shift, EVERY, CATS, INC,
    parse, parseLimit, parseGoal, amounts, dateOf, catOf: (t, type = "out", strict = false) => catOf(foldCat(t), type, strict), fold, ruleKey,
    analyze, tempo, history, summary, limits: () => ({ ...read().limits }), setLimit, setLimits, suggestLimit, spare, move, movesOf, unmove,
    payday, balance, setBalance, outlook, reserve, usual, ahead, opt: () => read().set, setOpt, nameFor, rename, generic, own: () => read().own.slice(), addOwn, updateOwn, removeOwn,
    monthOf, lastDay, plusDays, gapDays, dueIn,
    goals, addGoal, updateGoal, removeGoal, payGoal, findGoal: t => findGoal(fold(t)),
    fixed: (all = false) => read().fix.map(f => ({ ...f, next: nextDue(f), monthly: perMonth(f), over: over(f) })).filter(f => all || !f.over), addFix, updateFix, removeFix, runFixed, upcoming, findRecurring, takeRecurring };
})();
