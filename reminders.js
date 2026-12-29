// ---------- Erinnerungen: „Erinnere mich am Freitag an die Steuererklärung“ ----------
// Bleiben nur in diesem Browser (localStorage dtd-reminders; in der Sicherungsdatei enthalten). Fällige zeigt Mia im Tagesgespräch und
// unter „Was tun?“, das Tagesbriefing auf der Startseite und – bei offener App zur Uhrzeit – ein Hinweis. Eine App im Browser darf
// sich nicht von selbst melden, wenn sie geschlossen ist; dafür gibt es den Termin als Kalender-Datei (.ics) mit Alarm.
// Wiederkehrende rücken nach „Erledigt“ auf den nächsten Termin.
(() => {
  const KEY = "dtd-reminders", MAX = 100;
  const pad = n => String(n).padStart(2, "0");
  const isoOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => isoOf(new Date());
  const at = iso => new Date(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
  const plus = (iso, n) => { const d = at(iso); d.setDate(d.getDate() + n); return isoOf(d); };
  const addMonths = (iso, n, day) => { const d = at(iso), x = new Date(d.getFullYear(), d.getMonth() + n, 1); x.setDate(Math.min(day || d.getDate(), new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate())); return isoOf(x); };
  const EVERY = { d: "jeden Tag", w: "jede Woche", m: "jeden Monat", y: "jedes Jahr" };
  const fold = s => String(s || "").toLowerCase().replace(/ä/g, "a").replace(/ö/g, "o").replace(/ü/g, "u").replace(/ß/g, "ss").normalize("NFD").replace(/[\u0300-\u036f]/g, "");

  // ---------- Speicher ----------
  let seq = 0;
  const clean = e => {
    if (!e || typeof e !== "object") return null;
    const t = String(e.t || "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 120);
    if (!t || !/^\d{4}-\d{2}-\d{2}$/.test(e.d)) return null;
    return { id: /^r[a-z0-9]{4,20}$/.test(e.id) ? e.id : `r${Date.now().toString(36)}${(seq++ % 1296).toString(36).padStart(2, "0")}`, t, d: e.d, h: /^([01]\d|2[0-3]):[0-5]\d$/.test(e.h) ? e.h : "", every: EVERY[e.every] ? e.every : "", day: e.every === "m" || e.every === "y" ? Math.min(31, Math.max(1, Math.round(Number(e.day)) || +e.d.slice(8, 10))) : 0, done: /^\d{4}-\d{2}-\d{2}$/.test(e.done) ? e.done : "" };
  };
  const byDate = (a, b) => (a.d + (a.h || "00:00") < b.d + (b.h || "00:00") ? -1 : 1);
  const read = () => { const o = store.get(KEY, null); return (o && Array.isArray(o.items) ? o.items : []).map(clean).filter(Boolean); };
  function save(items, detail = null) {
    // Erledigtes bleibt eine Woche stehen (falls es ein Versehen war)
    const keep = items.filter(r => !r.done || r.done >= plus(today(), -7)).slice(-MAX);
    store.set(KEY, { v: 1, items: keep });
    window.dispatchEvent(new CustomEvent("dtd:reminders", { detail }));
  }
  const list = () => read().filter(r => !r.done).sort(byDate);
  function add(e) { const r = clean({ ...e, id: "" }); if (!r) return null; save([...read(), r], { added: r }); return r; }
  function remove(id) { const l = read(), n = l.filter(r => r.id !== id); if (n.length === l.length) return false; save(n); return true; }
  const next = r => { let d = r.d, g = 0; const n = today(); do { d = r.every === "d" ? plus(d, 1) : r.every === "w" ? plus(d, 7) : r.every === "m" ? addMonths(d, 1, r.day) : addMonths(d, 12, r.day); } while (d <= n && g++ < 800); return d; };
  function done(id) { const l = read(), r = l.find(x => x.id === id); if (!r) return null; if (r.every) r.d = next(r); else r.done = today(); save(l); return r; }
  function later(id, days = 1) { const l = read(), r = l.find(x => x.id === id); if (!r) return null; r.d = plus(r.d > today() ? r.d : today(), days); save(l); return r; }
  const isDue = r => r.d < today() || (r.d === today() && (!r.h || r.h <= `${pad(new Date().getHours())}:${pad(new Date().getMinutes())}`));
  const due = () => list().filter(r => r.d <= today());
  const soon = (days = 7) => list().filter(r => r.d > today() && r.d <= plus(today(), days));

  // ---------- Anzeige ----------
  const daysTo = iso => Math.round((at(iso) - at(today())) / 864e5);
  function when(r) {
    const n = daysTo(r.d), h = r.h ? `, ${r.h} Uhr` : "";
    if (n < 0) return `seit ${n === -1 ? "gestern" : at(r.d).toLocaleDateString("de-AT", { day: "numeric", month: "long" })}`;
    return `${n === 0 ? "heute" : n === 1 ? "morgen" : `am ${at(r.d).toLocaleDateString("de-AT", n < 7 ? { weekday: "long" } : { day: "numeric", month: "long", ...(n > 200 ? { year: "numeric" } : {}) })}`}${h}`;
  }

  // ---------- Sätze verstehen ----------
  const WD = ["sonntag", "montag", "dienstag", "mittwoch", "donnerstag", "freitag", "samstag"];
  const MON = { jan: 0, feb: 1, mar: 2, apr: 3, mai: 4, jun: 5, jul: 6, aug: 7, sep: 8, okt: 9, nov: 10, dez: 11 };
  const NUM = { einem: 1, einer: 1, ein: 1, eine: 1, zwei: 2, drei: 3, vier: 4, funf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, vierzehn: 14 };
  const WHEN = [   // Muster im gefalteten Satz (gleich lang wie das Original, bis auf „ß“) → Datum, Wiederholung oder Uhrzeit
    [/\bubermorgen\b/, (m, b) => ({ d: plus(b, 2) })],
    [/\bmorgen( (fruh|vormittag|mittag|nachmittag|abend))?\b/, (m, b) => ({ d: plus(b, 1), h: { fruh: "08:00", vormittag: "10:00", mittag: "12:00", nachmittag: "15:00", abend: "19:00" }[m[2]] })],
    [/\b(heute abend|heute nachmittag|heute mittag|heute)\b/, (m, b) => ({ d: b, h: { "heute abend": "19:00", "heute nachmittag": "15:00", "heute mittag": "12:00" }[m[1]] })],
    [/\b(?:jeden|jedes) (?:monat )?(?:am )?(\d{1,2})\.(?: (?:im|des) monats?)?(?!\d)|\b(?:jeden|jedes) monat am (\d{1,2})\.(?!\d)/, (m, b) => { const day = +(m[1] || m[2]); let d = addMonths(b, 0, day); if (d < b) d = addMonths(b, 1, day); return { d, every: "m", day }; }],
    [/\b(?:am )?(monatsersten|monatsletzten|ersten des monats|letzten des monats)\b/, (m, b) => { const day = /letzt/.test(m[1]) ? 31 : 1; let d = addMonths(b, 0, day); if (d < b) d = addMonths(b, 1, day); return { d, every: "m", day }; }],
    [/\b(?:jeden|jede) (montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)\b/, (m, b) => ({ d: plus(b, (WD.indexOf(m[1]) - at(b).getDay() + 7) % 7), every: "w" })],
    [/\b(?:(?:am|bis) )?(\d{1,2})\. ?(jan|feb|mar|apr|mai|jun|jul|aug|sep|okt|nov|dez)[a-z]*(?: (\d{4}))?/, (m, b) => { const y = +b.slice(0, 4); let d = isoOf(new Date(+(m[3] || y), MON[m[2]], +m[1])); if (!m[3] && d < b) d = isoOf(new Date(y + 1, MON[m[2]], +m[1])); return { d }; }],
    [/\b(?:(?:am|bis) )?(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})?/, (m, b) => { const y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : +b.slice(0, 4); if (+m[2] < 1 || +m[2] > 12 || +m[1] < 1 || +m[1] > 31) return null; let d = isoOf(new Date(y, +m[2] - 1, +m[1])); if (!m[3] && d < b) d = isoOf(new Date(y + 1, +m[2] - 1, +m[1])); return { d }; }],
    [/\bam (\d{1,2})\.(?!\d)/, (m, b) => { let d = addMonths(b, 0, +m[1]); if (d < b) d = addMonths(b, 1, +m[1]); return { d }; }],
    [/\bin (\d{1,3}|einem|einer|zwei|drei|vier|funf|sechs|sieben|acht|neun|zehn|vierzehn) (tag|woche|monat|jahr)(?:en|n|e)?\b/, (m, b) => { const n = +m[1] || NUM[m[1]] || 1; return { d: m[2] === "tag" ? plus(b, n) : m[2] === "woche" ? plus(b, 7 * n) : addMonths(b, m[2] === "jahr" ? 12 * n : n) }; }],
    [/\b(?:nachste woche|kommende woche)(?: (?:am )?(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag))?\b/, (m, b) => { const mon = plus(b, 8 - (at(b).getDay() || 7)); return { d: m[1] ? plus(mon, (WD.indexOf(m[1]) + 6) % 7) : mon }; }],
    [/\b(?:nachsten|nachstes|kommenden) monat\b/, (m, b) => ({ d: addMonths(b, 1, 1) })],
    [/\b(?:(?:am|bis|nachsten|kommenden|diesen) )*(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)\b/, (m, b) => ({ d: plus(b, (WD.indexOf(m[1]) - at(b).getDay() + 6) % 7 + 1) })],
    [/\b(?:am )?wochenende\b/, (m, b) => ({ d: plus(b, (6 - at(b).getDay() + 7) % 7 || 7) })],
    [/\b(taglich|jeden tag|jeden morgen|jeden abend)\b/, (m, b) => ({ every: "d", d: b, h: { "jeden morgen": "08:00", "jeden abend": "19:00" }[m[1]] })],
    [/\b(wochentlich|jede woche)\b/, (m, b) => ({ every: "w", d: plus(b, 7), soft: true })],
    [/\b(monatlich|jeden monat|jedes monat)\b/, (m, b) => ({ every: "m", d: addMonths(b, 1), soft: true })],
    [/\b(jahrlich|jedes jahr)\b/, (m, b) => ({ every: "y", d: addMonths(b, 12), soft: true })],
    [/\bum (\d{1,2})(?:[:.](\d{2}))?(?: uhr(?: (\d{2}))?)?\b|\b(\d{1,2})(?::(\d{2}))? uhr\b/, m => { const h = +(m[1] || m[4]), n = +(m[2] || m[3] || m[5] || 0); return h < 24 && n < 60 ? { h: `${pad(h)}:${pad(n)}` } : null; }],
  ];
  // „die Miete zahle“ → „Miete zahlen“, „das Depot anzuschauen“ → „Depot anschauen“, „die Versicherung zu kündigen“ → „Versicherung kündigen“
  function infinitive(s, clause) {
    let t = s.replace(/\b(an|auf|ab|aus|ein|mit|nach|vor|zurück|um|weg|hin|her|durch|fest|zusammen|über)zu([a-zäöüß]{2,}n)$/i, "$1$2").replace(/\s+zu\s+([a-zäöüß]{2,}n)$/i, " $1");
    if (clause) t = t.replace(/\s([a-zäöüß]{3,}e)$/, " $1n");
    return t !== s ? t.replace(/^(die|das|den|der|dem)\s+/i, "") : t;
  }
  const SELF = /\b(erinnere?|erinnerst|erinnern)\b|\berinnerung\b|\bmerk dir\b|\bvergiss nicht\b|\bnicht vergessen\b/;
  function parse(input, base = new Date()) {
    let raw = String(input || "").replace(/ß/g, "ss").replace(/\s+/g, " ").trim(), low = fold(raw);
    if (!SELF.test(low) || raw.length > 300 || low.length !== raw.length) return null;
    const b = isoOf(base), r = { d: "", h: "", every: "", day: 0 };
    for (const [re, f] of WHEN) {
      const m = re.exec(low), v = m && f(m, b);
      if (!v) continue;
      if (v.d && (!r.d || (v.every && !r.every && !v.soft))) { r.d = v.d; if (v.day) r.day = v.day; }
      if (v.every && !r.every) r.every = v.every;
      if (v.h && !r.h) r.h = v.h;
      raw = `${raw.slice(0, m.index)} ${raw.slice(m.index + m[0].length)}`; low = fold(raw);
    }
    const t0 = raw.replace(/\b(bitte|kannst du|könntest du|kannst|könntest|können sie|würdest du|mia)\b/gi, " ").replace(/\b(erinnere?|erinnerst|erinnern)\b(\s+(sie|du))?(\s+mich)?(\s+(auch|noch|daran|dran))?/gi, " ").replace(/\b(neue |eine |setz(e)? |mach |stell(e)? )*erinnerung(en)?\b\s*:?/gi, " ").replace(/\b(merk dir|vergiss nicht|nicht vergessen)\b\s*:?/gi, " ")
      .replace(/\s+/g, " ").trim().replace(/^[,:;.\s-]+/, "").replace(/^(mich |daran,? |dran,? )+/i, "").replace(/^(an (den|die|das|meine|meinen|mein)|ans|an|dass ich|dass|damit ich|zum|zur|für|zu)\s+/i, "").replace(/^(dass ich|dass|zu)\s+/i, "").replace(/[\s,.!?;:-]+$/, "").replace(/\s+(muss|soll|sollte|will|möchte)$/i, "").trim();
    const t = infinitive(t0, /\bdass ich\b|\bdamit ich\b/i.test(raw));
    if (!r.d && r.h) r.d = r.h > `${pad(base.getHours())}:${pad(base.getMinutes())}` ? b : plus(b, 1);
    return { t: t.charAt(0).toUpperCase() + t.slice(1), d: r.d, h: r.h, every: r.every, day: r.day };
  }

  // ---------- Kalender-Datei ----------
  const icsText = s => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
  function ics(r) {
    const d = r.d.replace(/-/g, ""), [h, m] = (r.h || "09:00").split(":").map(Number), end = `${pad((h + (m >= 30 ? 1 : 0)) % 24)}${pad((m + 30) % 60)}00`, stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15);
    const rule = r.every ? `RRULE:FREQ=${{ d: "DAILY", w: "WEEKLY", m: "MONTHLY", y: "YEARLY" }[r.every]}${r.every === "m" ? `;BYMONTHDAY=${r.day > 28 ? -1 : r.day}` : ""}\r\n` : "";
    return `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//RojkoMoney//Erinnerungen//DE\r\nBEGIN:VEVENT\r\nUID:${r.id}@rojkomoney\r\nDTSTAMP:${stamp}Z\r\nDTSTART:${d}T${pad(h)}${pad(m)}00\r\nDTEND:${h === 23 && m >= 30 ? plus(r.d, 1).replace(/-/g, "") : d}T${end}\r\n${rule}SUMMARY:${icsText(r.t)}\r\nBEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:${icsText(r.t)}\r\nTRIGGER:PT0M\r\nEND:VALARM\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`;
  }
  function toCalendar(id) {
    const r = read().find(x => x.id === id);
    if (!r) return false;
    const url = URL.createObjectURL(new Blob([ics(r)], { type: "text/calendar;charset=utf-8" })), a = document.createElement("a");
    a.href = url; a.download = "Erinnerung.ics";
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    return true;
  }

  // ---------- Bei offener App zur Uhrzeit melden ----------
  const told = new Set();
  function tick() {
    if (document.hidden) return;
    for (const r of list()) if (r.h && r.d === today() && isDue(r) && !told.has(r.id + r.d)) { told.add(r.id + r.d); toast("Erinnerung", r.t, 12000); }
  }
  for (const r of list()) if (r.h && isDue(r)) told.add(r.id + r.d);   // beim Start schon Fälliges steht im Tagesbriefing
  setInterval(tick, 30000);
  document.addEventListener("visibilitychange", tick);
  window.addEventListener("storage", e => { if (e.key === KEY) window.dispatchEvent(new CustomEvent("dtd:reminders", { detail: null })); });
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-rem]");
    if (!b) return;
    const [a, id] = b.dataset.rem.split(":");
    if (a === "done") { const r = done(id); if (r) toast(r.every ? "Erledigt" : "Erledigt ✓", r.every ? `${r.t}: das nächste Mal ${when(r)}` : r.t, 3500); }
    if (a === "later") { const r = later(id); if (r) toast("Verschoben", `${r.t}: ${when(r)}`, 3500); }
    if (a === "del") remove(id);
    if (a === "cal") toCalendar(id);
  });
  window.DTD.reminders = { list, add, remove, done, later, due, soon, when, parse, ics, toCalendar, EVERY };
})();
