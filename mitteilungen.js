// ---------- Mitteilungen anderer Apps: aus dem Text wird ein Eintrag ----------
// Eine Webseite darf die Mitteilungen anderer Apps nicht lesen. Auf dem iPhone sammelt sie Apples App „Kurzbefehle“ (ab iOS 27 mit dem
// Auslöser „Mitteilung“, davor nur Zahlungen mit Apple Pay) Zeile für Zeile in einer Textdatei; ohne Einrichten geht es mit dem Text
// aus einem Bildschirmfoto. Hier wird diese Datei oder der eingefügte Text gelesen, nur auf diesem Gerät. Banken veröffentlichen ihre
// Texte nicht und schreiben sie verschieden; darum sucht read() Betrag, Richtung und Geschäft und sagt bei allem anderen, warum es
// keine Zahlung ist (Code, Kontostand, abgelehnt, Kurs, Werbung). Prüfen und Übernehmen: budget-import.js; die Mitteilungen von Trade
// Republic trägt budget-auto.js ohne Nachfrage ein.
(() => {
  const B = window.DTD.budget, fold = B.fold, KEY = "dtd-notice", MAX = 6000, MARK = /^m[tf][a-z0-9]{12}$/;
  const pad = n => String(n).padStart(2, "0"), isoOf = t => `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
  const any = (words, tail = "\\b") => new RegExp(`\\b(?:${words})${tail}`);

  // ---------- Datum am Zeilenanfang ----------
  const MON = { jan: 1, feb: 2, mar: 3, mrz: 3, apr: 4, mai: 5, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, dez: 12, dec: 12 };
  const DAYS = ["so", "mo", "di", "mi", "do", "fr", "sa"];
  const WD = "(?:(?:mo|di|mi|do|fr|sa|so|tu|we|th|su)[a-zäöü]{0,9}\\.?,?\\s+)?", CLOCK = "(?:[\\s,]*(?:um\\s|at\\s)?\\s*(\\d{1,2}):(\\d{2})(?::\\d{2})?(?:\\s*([ap])\\.?m\\.?)?(?:\\s*uhr)?)?";
  const R_ISO = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s,]+(\d{1,2}):(\d{2})(?::\d{2}(?:[.,]\d+)?)?(?:\s?(Z|[+-]\d{2}:?\d{2}))?)?/;
  const R_NUM = new RegExp(`^${WD}(\\d{1,2})[./](\\d{1,2})[./](\\d{4}|\\d{2})(?!\\d)${CLOCK}`, "i");
  const R_DM = new RegExp(`^${WD}(\\d{1,2})\\.?\\s+([a-zä]{3,9})\\.?,?\\s+(\\d{4})(?!\\d)${CLOCK}`, "i"), R_MD = new RegExp(`^${WD}([a-z]{3,9})\\.?\\s+(\\d{1,2}),?\\s+(\\d{4})(?!\\d)${CLOCK}`, "i");
  // „29.12.2026, 14:23; Kartenzahlung; …“ → { d, hm, rest }; ohne Datum am Anfang null
  function stamp(line) {
    const s = line.replace(/^[\s"'„“•*·]+/, ""), mon = w => MON[fold(w).slice(0, 3)];
    let m, y, mo, d, h, mi, ap;
    if ((m = R_ISO.exec(s))) {
      [y, mo, d, h, mi] = [+m[1], +m[2], +m[3], m[4], m[5]];
      if (m[6] === "Z") { const u = new Date(Date.UTC(y, mo - 1, d, +h, +mi)); [y, mo, d, h, mi] = [u.getFullYear(), u.getMonth() + 1, u.getDate(), u.getHours(), pad(u.getMinutes())]; }
    } else if ((m = R_NUM.exec(s))) { [d, mo, y, h, mi, ap] = [+m[1], +m[2], +m[3] + (m[3].length === 2 ? 2000 : 0), m[4], m[5], m[6]]; if (mo > 12 || (ap && d <= 12)) [d, mo] = [mo, d]; }   // amerikanisch: Monat zuerst
    else if ((m = R_DM.exec(s)) && mon(m[2])) [d, mo, y, h, mi, ap] = [+m[1], mon(m[2]), +m[3], m[4], m[5], m[6]];
    else if ((m = R_MD.exec(s)) && mon(m[1])) [d, mo, y, h, mi, ap] = [+m[2], mon(m[1]), +m[3], m[4], m[5], m[6]];
    else return null;
    const t = new Date(y, mo - 1, d), hh = h === undefined ? null : ap ? (+h % 12) + (/p/i.test(ap) ? 12 : 0) : +h;
    if (!(y > 2014 && y < 2100) || t.getMonth() !== mo - 1 || t.getDate() !== d) return null;
    return { d: isoOf(t), hm: hh !== null && hh < 24 && +mi < 60 ? `${pad(hh)}:${mi}` : "", rest: s.slice(m[0].length).replace(/^[\s;|,:–-]+/, "") };
  }
  // Uhrzeit neben einer Mitteilung im Bildschirmfoto: „14:23“, „Gestern, 09:12“, „Mo. 18:05“, „vor 12 Min.“, „jetzt“
  function clock(p) {
    const s = fold(p).replace(/[.,]/g, " ").replace(/\s+/g, " ").trim(), now = new Date();
    let m;
    if (/^(?:jetzt|gerade eben|now)$/.test(s)) return { d: isoOf(now), hm: "" };
    if ((m = /^(?:vor )?(\d{1,2}) ?(min|std|h|m)[a-z]*(?: ago)?$/.exec(s))) return { d: isoOf(new Date(now - +m[1] * (/^m/.test(m[2]) ? 6e4 : 36e5))), hm: "" };
    if (!(m = /^(?:(heute|today|gestern|yesterday|vorgestern|(?:so|mo|di|mi|do|fr|sa)[a-z]{0,8}) )?(?:um )?(\d{1,2}):(\d{2})(?: uhr)?$/.exec(s)) || +m[2] > 23 || +m[3] > 59) return null;
    const w = m[1] || "", i = DAYS.indexOf(w.slice(0, 2)), back = /^(gestern|yesterday)$/.test(w) ? 1 : w === "vorgestern" ? 2 : /^(heute|today)?$/.test(w) ? 0 : i >= 0 ? (now.getDay() - i + 7) % 7 || 7 : 0;
    const t = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);
    return { d: isoOf(t), hm: `${pad(m[2])}:${m[3]}` };
  }

  // ---------- Text in einzelne Mitteilungen teilen ----------
  const parts = s => s.split(/\s*[;|\t]\s*/).map(x => x.trim()).filter(Boolean);
  // Beginnen Zeilen mit einem Datum, startet dort jeweils eine neue. Sonst gehören Überschrift und Betrag zusammen, Leerzeilen trennen.
  function split(text) {
    const all = String(text || "").replace(/[\u200b-\u200f\u2060\ufeff]/g, "").split(/\r\n|[\n\r\u2028\u2029]/), L = all.slice(-4 * MAX).map(l => l.trim()), out = [];   // die Datei wächst hinten: das Neueste zählt
    if (L.some(l => l && stamp(l))) {
      for (const l of L.filter(Boolean)) {
        const s = stamp(l), cur = out[out.length - 1];
        if (s) out.push({ d: s.d, hm: s.hm, parts: parts(s.rest) }); else if (cur) cur.parts.push(...parts(l)); else out.push({ d: "", hm: "", parts: parts(l) });
      }
      return out.slice(-MAX);   // eine Zeile nur mit Datum bleibt drin: der Text fehlte schon am iPhone
    }
    let block = [];
    const flush = () => {
      const pays = block.map(l => money(l).some(m => !m.bal)), first = pays[0];
      let cur = null, done = false;
      block.forEach((l, i) => {
        const more = /^[a-zäöü(]/.test(l) && cur;   // Zeile geht klein weiter: noch dieselbe Mitteilung
        if (!cur || (!more && (pays[i] ? first || done : !first && done && pays.indexOf(true, i) > 0))) { out.push(cur = { d: "", hm: "", parts: [] }); done = false; }
        if (more && cur.parts.length) cur.parts[cur.parts.length - 1] += ` ${l}`; else cur.parts.push(...parts(l));
        done = done || pays[i];
      });
      block = [];
    };
    for (const l of L) if (l) block.push(l); else flush();
    flush();
    return out.slice(-MAX);
  }

  // ---------- Beträge ----------
  const CUR = { "€": "EUR", eur: "EUR", euro: "EUR", "us$": "USD", "$": "USD", "£": "GBP", sfr: "CHF", "kč": "CZK", ft: "HUF", "zł": "PLN", "₺": "TRY", "¥": "JPY" };
  const C = "€|EUR(?:O)?|US\\$|\\$|USD|£|GBP|CHF|SFr|CZK|Kč|HUF|Ft|PLN|zł|SEK|NOK|DKK|RON|BGN|TRY|₺|JPY|¥|CAD|AUD|HKD|THB|ISK|INR|KRW|CNY|SGD|NZD|ZAR|MXN|ILS|IDR|MYR|PHP|BRL";
  const NUM = "\\d{1,3}(?:[.,'’\\u00a0\\u202f]\\d{3})+(?:[.,]\\d{1,2})?(?!\\d)|\\d+(?:[.,]\\d{1,2})?(?!\\d)";
  const MONEY = new RegExp(`(\\+\\s?|[\\-−–])?(?:(${C})\\s?(\\+\\s?|[\\-−–])?(${NUM})|(${NUM})\\s?(${C})(?![a-zäöü]))`, "gi");
  function toNum(s) {
    let t = s.replace(/[\s'’]/g, "");
    const c = t.lastIndexOf(","), p = t.lastIndexOf(".");
    if (c >= 0 && p >= 0) t = c > p ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
    else if (c >= 0) t = /,\d{3}$/.test(t) ? t.replace(/,/g, "") : t.replace(",", ".");
    else if (/\.\d{3}$/.test(t)) t = t.replace(/\./g, "");
    return parseFloat(t);
  }
  // „Kontostand“, „verfügbar“ … davor oder dahinter: Stand am Konto, nicht die Zahlung
  const BAL_W = "kontostand|saldo|guthaben|verfugbar\\w*|verfugungsrahmen|kreditrahmen|restbetrag|restbudget|\\w*limit|balance|available|remaining|neuer stand";
  const BAL = new RegExp(`\\b(?:${BAL_W})\\b[\\s:.,(]*(?:(?:betrag|betragt|ist|nun|jetzt|aktuell|noch|is|now|von|of|for|spending|eur|konto)[\\s:.,(]*){0,3}$`);
  const BAL_AFTER = /^\s*(?:sind |ist |is |noch )*(?:verfugbar|guthaben|ubrig|available|left|remaining|balance)\b/;
  function money(raw) {
    const out = [];
    let m;
    MONEY.lastIndex = 0;
    while ((m = MONEY.exec(raw))) {
      const i = m.index, end = i + m[0].length, before = raw.slice(Math.max(0, i - 1), i), code = (m[2] || m[6]).toLowerCase();
      if (/\d/.test(before) || (/[.,]/.test(before) && /\d/.test(raw[i - 2] || "")) || (m[2] && /[a-z]/i.test(m[2]) && /[a-zäöüß]/i.test(before))) { MONEY.lastIndex = i + 1; continue; }
      if (m[6] && /^\s?\d/.test(raw.slice(end)) && !/[.,]\d{1,2}$/.test(m[5])) { MONEY.lastIndex = end - m[6].length; continue; }   // „SPAR 4711 € 18,90“: die Währung gehört zur zweiten Zahl
      const v = toNum(m[4] || m[5]), sign = (m[1] || m[3] || "").trim();
      if (v > 0) out.push({ v, i, end, cur: CUR[code] || code.toUpperCase(), sign: sign === "+" ? 1 : sign ? -1 : 0, bal: BAL.test(fold(raw.slice(Math.max(0, i - 60), i))) || BAL_AFTER.test(fold(raw.slice(end, end + 30))) });
    }
    return out;
  }

  // ---------- Was ist keine Zahlung? ----------
  const FAIL = any("abgelehnt|abgewiesen|abgebrochen|fehlgeschlagen|gescheitert|nicht (?:moglich|erfolgreich|ausgefuhrt|genehmigt|autorisiert|durchgefuhrt)|storniert|declined|failed|rejected|cancell?ed|unsuccessful|zu wenig guthaben");
  const ASK = any("sicherheitscode|bestatigungscode|einmalcode|einmalpasswort|passcode|otp|verification code|sms-?code|freigeben|freigabe|zur bestatigung|(?:bitte|jetzt|zahlung|einkauf|kauf|uberweisung) bestatigen|bestatigen sie|bestatige (?:die|deine)|zu bestatigen|autorisieren sie|genehmigen sie|approve|please confirm|geldanfrage|zahlungsanfrage|angefordert|fordert|bittet (?:sie|dich)|requested|requests"), CODE = /\b(?:m|push-?|sms-?|chip)?TAN\b|\b[Cc]ode\b\D{0,12}\d{4,8}\b/;
  const LATER = /\b(?:wird|werden|will be)\b.{0,70}\b(?:abgebucht|eingezogen|belastet|gutgeschrieben|uberwiesen|charged|debited)\b|\b(?:ist fallig|fallig am|falligkeit|anstehende|demnachst|upcoming|due (?:on|soon|today)|zahlungserinnerung|mahnung)\b|\brechnung\b.{0,60}\b(?:ist da|liegt|steht bereit|ist online|offen)\b/;
  const QUOTE = any("kursalarm|preisalarm|price alert|allzeithoch|52-wochen-\\w+|kursziel|gestiegen|gefallen|steigt|fallt|erreicht|kurs"), AD = any("rabatt|gutschein|sichern?|pramie|gewinnen|gewinnspiel|angebot|nur heute|gratis|bis zu|jetzt sparen|entdecken?|voucher|sale|deal|discount");
  const PAPER = /\b(?:order|wertpapier\w*|aktien?|anteile?n?|stuck|stk|sparplan\w*|etfs?|shares?|round-?up|saveback|verkaufsorder|kauforder)\b|\b\d+(?:[.,]\d+)? ?x [a-z]/, TRADE = any("ausgefuhrt|executed|filled|gekauft|verkauft|kauf|verkauf|kauforder|verkaufsorder|kauf-order|verkauf-order|buy|sell|bought|sold|investiert|angelegt");
  // Geld fürs Depot, das vom Konto abgeht, auch wenn die Stückzahl fehlt; Saveback zahlt der Broker
  const PLAN = /\bsparplan\w*|\bsavings? plans?\b|\bround-?\s?ups?\b|\baufgerundet\b|\baufrund\w*/, BONUS = /\bsaveback\b/, FILLED = any("ausgefuhrt|executed|filled|gekauft|verkauft|bought|sold|investiert|invested|angelegt");
  const SOON = /\b(?:wird|werden|will be)\b.{0,70}\b(?:ausgefuhrt|executed|investiert|invested|angelegt|gekauft|verkauft)\b|\b(?:morgen|tomorrow|demnachst|in kurze|geplant|scheduled|steht an|upcoming)\b/, MADE = any("erstellt|created|platziert|placed|aufgegeben|erteilt|angenommen|geandert|aktiviert|pausiert|eingerichtet|abgelaufen|expired|geloscht|beendet");
  const PAID = any("bezahlt|gezahlt|ausgegeben|spent|paid|kartenzahlung|abgebucht|belastet"), BACK = any("gutgeschrieben|erstattet|zuruckerstattet|zuruckgebucht|zuruckerhalten|refunded|credited");
  // Ein Betrag, aber keine Zahlung: Kartenlimit, Konditionen, Einladung (nur geprüft, wenn ohne Nachfrage eingetragen wird)
  const NOTPAY = any("\\w*limit\\w*|\\w*rahmen|geandert|aktiviert|gesperrt|unterwegs|willkommen|verdiene|erhalte|sichere|einlad\\w*|empfehl\\w*|konditionen|mindestens|kostet|pro monat|pro jahr|p\\.? ?a");
  const LIMIT = /\b(?:karten|tages|wochen|monats|zahlungs|uberweisungs|ausgaben|kredit)?-?limits?\b|\b(?:kredit|verfugungs)rahmen\b/;   // „Dein Kartenlimit liegt jetzt bei 2.000 €“
  const WHY = { none: "kein Betrag", info: "Hinweis, keine Zahlung", balance: "Kontostand", fail: "nicht ausgeführt", ask: "Code oder Anfrage", later: "noch nicht gebucht", quote: "Kurs, keine Zahlung", ad: "Werbung", order: "Order ohne Stückzahl oder Kurs", cur: "Währung ohne Kurs", dup: "doppelt gemeldet", future: "Datum in der Zukunft", empty: "kam ohne Text an", bonus: "Bonus, kein eigenes Geld", own: "eigene Umbuchung", early: "vor dem Start", mine: "zählt nicht mit", vague: "nicht sicher eine Zahlung" };

  // ---------- Richtung ----------
  const IN = any("erhalten|empfangen|zuruckerhalten|zuruckgebucht|eingegangen|eingang|geldeingang|zahlungseingang|gehaltseingang|gutgeschrieben|gutschrift|bekommen|received|incoming|credited|ruckerstattung|erstattung|erstattet|zuruckerstattet|zuruckgezahlt|refund(?:ed)?|ruckzahlung|\\w+erstattung|verdient|gehalt|lohn|pension|zinsen|dividende|ausschuttung|cashback");
  const OUT = any("bezahlt|gezahlt|ausgegeben|ausgabe|belastet|belastung|abgebucht|abbuchung|lastschrift|eingezogen|gesendet|gesandt|geschickt|uberwiesen|behoben|behebung|abgehoben|auszahlung|paid|spent|purchase|charged|debited|sent|withdrawn|withdrawal|eingekauft|einkauf|gekauft|kartenzahlung|kartenumsatz|kauf");
  const DEBIT = any("abgebucht|eingezogen|belastet"), TO_ME = /\b(?:hat|haben) (?:ihnen|dir|euch)\b|\b(?:sent|paid) you\b|\byou(?:'ve| have)? received\b|\b(?:uberweisung|echtzeituberweisung|zahlung|geld|transfer|payment)\s+(?:von|from):?\s+(?!§|ihr|dein|mein|your|my)|\b(?:zahlung|uberweisung|geld|betrag|payment)\b.{0,60}\b(?:erhalten|eingegangen|gutgeschrieben|received)\b/;
  const DONE = any("bezahlt|gezahlt|ausgegeben|ausgabe|belastet|abgebucht|eingezogen|gesendet|gesandt|geschickt|uberwiesen|behoben|abgehoben|erhalten|empfangen|eingegangen|gutgeschrieben|kartenzahlung|umsatz|lastschrift|geldeingang|paid|spent|charged|sent|received|purchase");
  const words = t => (DEBIT.test(t) ? "out" : TO_ME.test(t) ? "in" : IN.test(t) ? (OUT.test(t) ? "" : "in") : OUT.test(t) ? "out" : "");
  // Der Satzteil um den Betrag entscheidet zuerst: „§ bezahlt und § Cashback erhalten“; k = der wievielte Betrag
  function clause(txt, k) {
    const cut = /[!;·|]|\.(?=\s|$)|\s(?:und|and)\s/gi, S = [];
    let m, from = 0, n = 0;
    while ((m = cut.exec(txt))) { S.push(txt.slice(from, m.index)); from = m.index + m[0].length; }
    S.push(txt.slice(from));
    for (const s of S) { n += (s.match(/§/g) || []).length; if (n > k) return s; }
    return txt;
  }

  // ---------- Geschäft oder Person ----------
  const CARD = "(?:card|karte|debit|debitkarte|credit|kreditkarte|visa|mastercard|classic|gold|platin\\w*|business|bank|app|plus|premium|apple pay|google pay)";
  const APP = new RegExp(`^(?:trade republic|scalable(?: capital)?|paypal|klarna|revolut|n26|wise|george|erste(?: bank)?|sparkasse|raiffeisen(?:bank)?|(?:mein )?elba|bawag(?: psk)?|easybank|bank austria|unicredit|mobile ?banking|volksbank|oberbank|bank99|dkb|ing|commerzbank|deutsche bank|comdirect|c24|vivid|bunq|american express|amex|curve|santander|denizbank|dadat|flatex|card complete|paylife|hello bank|wallet|${CARD})(?:\\s+${CARD})*$`), PLAIN = new RegExp(`^${CARD}(?:\\s+${CARD})*$`);
  const COMMON = /^(?:(?:neue[rs]?|ihre?|deine?|eine?|new|your|mit|with)\s+)*(?:karten?-?(?:zahlung|umsatz|transaktion)|zahlung(?:seingang|sausgang)?|transaktion|umsatz|umsatze|abbuchung|(?:sepa-?\s?)?(?:lastschrift|uberweisung|gutschrift)|echtzeituberweisung|dauerauftrag|geld(?:eingang|ausgang)?|gehaltseingang|eingang|ausgang|belastung|vorgemerkt|payment|card payment|purchase|transaction|transfer|kontobewegung|buchung|info|mitteilung|nachricht|erfolgreich|einkauf|kauf|rechnung|kontaktlos|online|bestatigt|ausgefuhrt|erhalten|gesendet|heute|gestern|jetzt|datum|uhrzeit|betrag|summe|handler|empfanger)(?:\s+(?:erfolgreich|bestatigt|erhalten|empfangen|gesendet|ausgefuhrt|mit karte|karte|received|sent|successful|confirmed))*$/;
  const SELF = any("sie|du|ihr(?:e[mnrs]?)?|dein(?:e[mnrs]?)?|you|your|wir|uns|konto|karte|betrag|wurden?|wird|werden");
  const STOP = "(?=\\s+(?:bezahlt|gezahlt|ausgegeben|eingekauft|gekauft|belastet|abgebucht|eingezogen|gesendet|überwiesen|geschickt|erhalten|empfangen|zurück\\S*|erstattet|eingegangen|getätigt|gebucht|bekommen|autorisiert|gutgeschrieben|am|um|für|über|in|mit|per|via|wurden?|worden|war|ist|sind|hat|haben|was|has|for|on|using|with|auf|from|von|zu)(?![a-zäöüß])|\\s*[·!()§]|[,.:](?=\\s|$)|\\s[-–]\\s|$)";
  const at = w => new RegExp(`(?:^|[\\s·(])(?:${w})\\s+(.{2,60}?)${STOP}`, "i");
  const P_AT = at("bei|beim|at|@"), P_NAME = at("(?:händler|merchant|zahlungsempfänger|empfänger|auftraggeber|absender)\\s*:?"), P_TO = at("an:?|to:?"), P_FROM = at("von:?|from:?|durch"), P_SUBJ = /(?:^|[·.!(]\s*)([^·.!()§]{2,50}?)\s+(?:hat|haben|sent|paid)\s/i, P_DAT = /(?:[Dd]u hast|[Ss]ie haben|[Ss]ent)\s+([A-ZÄÖÜ][^·§]{1,40}?)\s+§/;
  const trimName = s => s.replace(/^["'„“”»«\s]+|["'„“”»«\s,.:;–-]+$/g, "").replace(/\s+(?:und|and)$/i, "").replace(/^(?:der|die|das|dem|den|einem|einer)\s+/, "").trim();
  function okName(s, apps = APP) {
    const f = fold(s).replace(/[\d*•.!:]+/g, " ").replace(/\s+/g, " ").trim();
    return (s.match(/[a-zäöüß]/gi) || []).length >= 2 && !apps.test(f) && !COMMON.test(f) && !SELF.test(f);
  }
  const KIND = [[any("behebung|behoben|abgehoben|bankomat\\w*|geldautomat\\w*|atm|withdrawn|withdrawal"), "Bankomat"], [any("gehalt|lohn|salary", ""), "Gehalt"], [any("pension", ""), "Pension"], [any("dividende", ""), "Dividende"], [any("zinsen|interest"), "Zinsen"], [any("cashback|saveback"), "Cashback"], [/steuer/, "Steuer"]];
  function whoOf(txt, P, t, apps = APP) {
    let pay = "";   // „an PayPal“: der Zahlungsdienst selbst, wenn sonst kein Name dasteht
    if (KIND[0][0].test(fold(txt))) return KIND[0][1];
    for (const re of [P_AT, P_NAME, P_SUBJ, t === "in" ? P_FROM : P_TO, t === "in" ? null : P_FROM, t === "in" ? null : P_DAT]) {
      const m = re && re.exec(txt), n = m && !/§/.test(m[1]) ? trimName(m[1]) : "";
      if (n && okName(n, apps)) return n;
      if (n && !pay && re !== P_SUBJ && okName(n, PLAIN)) pay = n;
    }
    if (pay) return pay;
    // sonst das erste Stück, das kein Satz und keine Floskel ist: oft steht das Geschäft in der Überschrift
    for (const p of P) for (const x of p.split(/[§,:()]|\s[-–]\s|\.(?=\s|$)/)) { const n = trimName(x.trim().replace(/^(?:an|bei|von|to|at|from)\s+/i, "")), f = fold(n); if (n && n.length <= 48 && n.split(" ").length <= 6 && okName(n, apps) && !IN.test(f) && !OUT.test(f)) return n; }
    const k = KIND.find(([re]) => re.test(fold(txt)));
    return k ? k[1] : "";
  }

  // ---------- Eine Mitteilung lesen ----------
  // → { d, hm, t, a, cur, who, rest, text } | { …, skip: Grund } | { …, order: { side, q, p, cur, name } }; plan: Sparplan (Zahlung, mit
  // Stückzahl auch Order). app = Absender der ganzen Datei, klein geschrieben: sein Name zählt dann nicht als Geschäft, dafür dürfen
  // PayPal oder Klarna eines sein; vague = Betrag ohne klares Wort dafür, dass Geld geflossen ist
  const TITLE = /\b(Mag|Dr|Ing|Dipl|Prof|St|Fa|Hr|Fr)\.(?=[\s-])/g, EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}\u{E0020}-\u{E007F}]/gu;
  function read(rec, today = B.today(), app = "") {
    let { d, hm = "" } = rec, loose = !d || !hm;
    const P = [], self = app ? new RegExp(app.replace(/\s+/g, "\\s+"), "gi") : null, apps = app ? PLAIN : APP;
    for (const p of rec.parts) { const c = d ? null : clock(p); if (c) { d = c.d; hm = c.hm; loose = !hm; } else P.push((self ? p.replace(self, " ") : p).replace(EMOJI, "").replace(TITLE, "$1").replace(/§/g, "").replace(/\s+/g, " ").trim()); }
    const raw = P.filter(Boolean).join(" · "), low = fold(raw), base = { d: d || B.dateOf(low), hm, text: raw.slice(0, 300), ...(loose ? { loose } : {}) };
    if (!raw) return { ...base, skip: "empty" };
    if (base.d > today) return { ...base, skip: "future" };
    if (FAIL.test(low) && !BACK.test(low)) return { ...base, skip: "fail" };
    if (ASK.test(low) || CODE.test(raw)) return { ...base, skip: "ask" };
    let M = money(raw);
    if (!M.length) { const p = P.find(x => /^[+\-−]?\s?\d+[.,]\d{2}$/.test(x)); if (p) { const i = raw.indexOf(p); M = [{ v: toNum(p.replace(/^[+\-−]\s?/, "")), i, end: i + p.length, cur: "EUR", sign: /^\+/.test(p) ? 1 : /^[-−]/.test(p) ? -1 : 0, bal: false }]; } }
    const plan = PLAN.test(low), paper = PAPER.test(low), order1 = /\b(?:order|sparplan|wertpapier)/.test(low);
    if ((plan || (paper && (TRADE.test(low) || (app && !DONE.test(low))))) && (order1 || !(/\bbei\s+[A-ZÄÖÜ]/.test(raw) || PAID.test(low)))) {
      if (SOON.test(low.replace(/\bguten morgen\b/g, "")) || (MADE.test(low) && !FILLED.test(low))) return { ...base, skip: "later" };
      if (BONUS.test(low)) return { ...base, skip: "bonus" };
      const o = order(raw, P, low, M), m = M.find(x => !x.bal && x.cur === "EUR") || M.find(x => !x.bal);
      if (!plan || !m) return o ? { ...base, order: o } : { ...base, skip: "order" };
      const cash = o ? Math.round(o.q * o.p * 100) / 100 : m.v, name = o ? o.name : fundOf(raw, M);
      return { ...base, t: "out", a: cash, cur: o ? o.cur : m.cur, who: /sparplan|saving/.test(low) ? `Sparplan ${name}`.trim() : "Round up", rest: "", plan: true, ...(o ? { order: o } : {}) };
    }
    if (!M.length) return { ...base, skip: "none" };
    const pay = M.filter(x => !x.bal);
    if (!pay.length) return { ...base, skip: "balance" };
    // Beträge durch § ersetzen, den Kontostand samt Satzteil streichen
    let txt = "", pos = 0;
    for (const x of M) { const s = raw.slice(pos, x.i); txt += x.bal ? s.replace(/[^·;.!?]*$/, y => (/verfügbar|kontostand|saldo|guthaben|limit|rahmen|rest|stand|balance|available|remaining/i.test(y) ? "" : y)) : `${s}§`; pos = x.end; }
    txt += raw.slice(pos);
    const a = pay.find(x => x.cur === "EUR") || pay[0], all = fold(txt), near = fold(clause(txt, pay.indexOf(a))), done = DONE.test(near);
    if (LATER.test(near) || (LATER.test(all) && !done)) return { ...base, skip: "later" };
    if (LIMIT.test(all) && !DONE.test(all) && !IN.test(all) && !OUT.test(all)) return { ...base, skip: "info" };
    if (!DONE.test(all) && QUOTE.test(all)) return { ...base, skip: "quote" };
    if (!DONE.test(all) && AD.test(all)) return { ...base, skip: "ad" };
    const t = a.sign ? (a.sign > 0 ? "in" : "out") : words(near) || words(all) || (OUT.test(near) ? "out" : IN.test(near) ? "in" : "out"), BP = txt.split(/\s*·\s*/).map(x => x.trim()).filter(Boolean);
    const vague = !!app && !DONE.test(all) && (NOTPAY.test(all) || !(a.sign || IN.test(all) || OUT.test(all) || all.split(/[^a-z0-9&]+/).filter(w => w.length > 1).length <= 7));
    return { ...base, t, a: a.v, cur: a.cur, who: whoOf(txt, BP, t, apps), rest: BP.filter(p => !apps.test(fold(p))).join(" ").replace(/§/g, " ").replace(/\s+/g, " ").trim(), ...(vague ? { vague } : {}) };
  }
  // Name des Fonds in „Dein Sparplan über 50,00 € in iShares Core MSCI World wurde ausgeführt“ oder „iShares Core MSCI World: 50,00 €“
  function fundOf(raw, M) {
    let s = raw;
    for (const x of [...M].reverse()) s = `${s.slice(0, x.i)}§${s.slice(x.end)}`;
    const m = /(?:^|\s)(?:in|für|into|for)\s+((?:[A-ZÄÖÜ0-9]|[a-z][A-Z])[^·.,;:!()§]{2,46}?)(?=\s+(?:wurden?|ist|sind|has|was|erfolgreich|ausgeführt|investiert|über|zu|à)(?![a-zäöü])|\s*[·.,;:!()§]|$)/.exec(s);
    const L = [m ? m[1] : "", ...s.split(/\s*[·§:]\s*|\s[-–]\s/)].map(trimName);
    return L.find(n => n && n.length <= 46 && okName(n) && !TRADE.test(fold(n)) && !PAPER.test(fold(n).replace(/\betfs?\b/g, "")) && !SOON.test(fold(n))) || "";
  }
  // Ausgeführte Order: Stück, Name und Kurs, soweit sie im Text stehen
  function order(raw, P, low, M) {
    const side = any("verkauf\\w*|sell|sold").test(low) ? "sell" : "buy", L = M.filter(x => !x.bal), unit = "(?:x|×|stück|stk\\.?|anteile?n?|aktien?|shares?)(?![a-zäöü])";
    const bare = !new RegExp(`\\d\\s*${unit}`, "i").test(raw);   // „2 Apple zu 212,30 €“: Stückzahl ohne „Stück“ steht direkt vor dem Namen
    const qm = (bare ? /(?:^|[\s:·])(\d+(?:[.,]\d+)?)\s+(?=[A-ZÄÖÜ][\w&äöüß.-]*\s+(?:.{0,40}\s)?(?:zu|à|at|für|for|gekauft|verkauft)\s)/ : new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*${unit}`, "i")).exec(raw), q = qm ? parseFloat(qm[1].replace(",", ".")) : null;
    if (!(q > 0) || !L.length || (bare && L.some(x => x.i <= qm.index + 1 && x.end > qm.index + 1))) return null;
    const each = L.find(x => /(?:\bzu(?: je)?|\sà|@|\bat|\bje|\bkurs(?: von)?:?|\bpreis(?: von)?:?)\s*$/i.test(raw.slice(Math.max(0, x.i - 14), x.i))), sum = L.find(x => x !== each), p = each ? each.v : sum.v / q;
    const nm = new RegExp(`${bare ? "\\d" : unit}\\s+(?:von\\s+|der\\s+|of\\s+)?(.{2,50}?)(?=\\s+(?:zu|für|à|at|for|wurden?|ausgeführt|gekauft|verkauft|über|im\\s+wert|je)(?![a-zäöü])|\\s*[·!@(]|[.,:](?=\\s|$)|$)`, "i").exec(raw.slice(qm.index));
    const name = [nm ? nm[1] : "", ...P].map(trimName).find(n => n && n.length <= 50 && okName(n) && !money(n).length && !TRADE.test(fold(n)) && !PAPER.test(fold(n)));
    return p > 0 && name ? { side, q, p: Math.round(p * 1e4) / 1e4, cur: (each || sum).cur, name } : null;
  }

  // ---------- Alles zusammen ----------
  const mins = hm => +hm.slice(0, 2) * 60 + +hm.slice(3);
  const kin = (a, b) => { const w = s => fold(s).split(/[^a-z0-9&]+/).filter(x => x.length > 2), A = w(a), Z = w(b); return !A.length || !Z.length || A.some(x => Z.includes(x)); };
  // Dieselbe Zahlung aus zwei Apps (Bank und Wallet) oder zweimal gesammelt
  function twin(a, b) {
    if (a.d !== b.d || a.t !== b.t || a.cur !== b.cur || Math.abs(a.a - b.a) > .004) return false;
    if (!a.hm || !b.hm) return a.text === b.text;
    const gap = Math.abs(mins(a.hm) - mins(b.hm));
    return a.text === b.text ? gap <= 1 : gap <= 10 && kin(a.who, b.who);
  }
  function digest(text, app = "") {
    const pays = [], orders = [], left = [], today = B.today();
    for (const r of split(text)) {
      const x = read(r, today, app);
      if (x.skip) left.push(x);
      else if (x.order && !x.plan) { if (orders.some(o => o.text === x.text && o.d === x.d && o.hm === x.hm)) left.push({ ...x, skip: "dup" }); else orders.push(x); }
      else { const old = pays.slice(-12).find(y => twin(x, y)); if (old) { if (!old.who) old.who = x.who; left.push({ ...x, skip: "dup" }); } else { pays.push(x); if (x.order) orders.push(x); } }
    }
    return { pays, orders, left };
  }
  // Gesammelte Mitteilungen (Datum mit Uhrzeit am Zeilenanfang) oder doch ein Kontoauszug?
  function looksLike(text) { const R = split(String(text || "").slice(0, 60000)); return R.length > 0 && R.filter(r => r.hm).length >= R.length / 2 && R.some(r => { const x = read(r); return !!(x.a || x.order || x.skip !== "none"); }); }

  // ---------- Gemerkt: wann zuletzt eingelesen und was schon geprüft ist (auch Abgewähltes und später Gelöschtes) ----------
  // auto: Einstellungen für Trade Republic (budget-auto.js) – eingerichtet, Starttag, zuletzt eingelesen und wie viele Zahlungen, dazu der
  // Schlüssel für den Kurzbefehl, der die App mit dem Text öffnet
  const when = s => (/^\d{4}-\d\d-\d\dT/.test(s) ? String(s) : "");
  const info = () => { const o = store.get(KEY, null) || {}, a = o.auto || {}; return { at: when(o.at), seen: Array.isArray(o.seen) ? o.seen.filter(h => MARK.test(h)).slice(-4000) : [], auto: { on: a.on === true, from: /^\d{4}-\d\d-\d\d$/.test(a.from) ? a.from : "", at: when(a.at), n: Math.max(0, Math.round(Number(a.n)) || 0), key: /^[a-z2-9]{20}$/.test(a.key) ? a.key : "" } }; };
  const save = patch => store.set(KEY, { ...info(), ...patch });
  const setAuto = patch => save({ auto: { ...info().auto, ...patch } });
  const remember = (hs, auto = false) => { const i = info(), at = new Date().toISOString(); save({ ...(auto ? { auto: { ...i.auto, at } } : { at }), seen: [...new Set([...i.seen, ...hs])].slice(-4000) }); };
  const forget = hs => { const S = new Set(hs); save({ seen: info().seen.filter(h => !S.has(h)) }); };
  const daysSince = (at = info().at) => { const day = s => new Date(new Date(s).toDateString()); return at ? Math.max(0, Math.round((day(Date.now()) - day(at)) / 864e5)) : null; };

  // ---------- Anleitung ----------
  // app und file: Trade Republic hat eine eigene Datei, alle anderen Banken teilen sich eine
  const guide = (app = "Ihre Bank oder PayPal", file = "RojkoMoney.txt", go = "Danach hier ab und zu auf „Datei wählen“ tippen.", name = "die App der Bank") => `<ol class="steps">
        <li>iPhone: „Einstellungen“, „Mitteilungen“, ${name} öffnen und <b>Vorschauen zeigen</b> auf „Immer“ stellen. Sonst kommt der Text leer an.</li>
        <li>In Apples App <b>Kurzbefehle</b> auf „+“, dann auf „Bearbeiten“ und „Automation“ tippen. Als Auslöser <b>Mitteilung</b> wählen, als App <b>${app}</b>.</li>
        <li>Die Aktion <b>An Textdatei anhängen</b> hinzufügen (nach „anhängen“ suchen). Als Dateiname <b>${file}</b> eintragen, die Option für eine neue Zeile bleibt eingeschaltet. <button type="button" class="link-btn" data-bn-copy="${file}">Kopieren</button></li>
        <li>Als Text vier Felder einsetzen, dazwischen je ein Strichpunkt: <b>Datum; Titel; Untertitel; Nachricht</b>. „Datum“ ist das aktuelle Datum mit Uhrzeit, die anderen drei gehören zur Mitteilung.</li>
        <li>Unter „Info“ bei „Datenschutz“ das Ausführen bei gesperrtem iPhone erlauben.</li>
        <li>${go} Die Datei liegt in iCloud Drive im Ordner „Kurzbefehle“ (auch „Shortcuts“). Sie darf weiterwachsen: Was schon eingetragen ist, überspringt die App.</li>
      </ol>`;
  document.addEventListener("click", async e => {
    const b = e.target.closest("[data-bn-copy]");
    if (!b) return;
    try { await navigator.clipboard.writeText(b.dataset.bnCopy); toast("Kopiert", b.dataset.bnSay || b.dataset.bnCopy, 2500); } catch { toast("Kopieren", `Bitte abtippen: ${b.dataset.bnCopy}`, 4000); }
  });

  window.DTD.notices = { split, stamp, clock, money, read, digest, looksLike, info, setAuto, remember, forget, daysSince, guide, WHY, kin, isMark: h => MARK.test(h || ""), isFx: h => /^mf/.test(h || "") && MARK.test(h) };
})();
