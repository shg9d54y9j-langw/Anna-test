// Prüft, dass die Aktien-Daten erkennen, ob eToros Beliebtheit ein Rang (1 = beliebteste) oder eine Anzahl ist.
// Dazu die Trennung der Werte ohne neue Kurse. Aufruf: node tests/check-popularity.mjs
import { popularityIsRank, splitGone } from "../scripts/stock-universe.mjs";

const mk = (s, v) => ({ internalSymbolFull: s, popularityUniques7Day: v });
const rest = Array.from({ length: 50 }, (_, i) => mk(`X${i}`, 10 + i));
if (!popularityIsRank([mk("AAPL", 1), mk("TSLA", 2), ...rest])) throw new Error("Rang nicht erkannt");
if (popularityIsRank([mk("AAPL", 90000), mk("TSLA", 80000), ...rest])) throw new Error("Anzahl nicht erkannt");
const at = (sym, asOf) => ({ sym, tv: sym, name: sym, type: "Aktie", last: 1, atr: 2, asOf });
const cut = splitGone([at("NEU", "2026-12-29"), at("FEIERTAGE", "2026-12-19"), at("WEG", "2026-12-18"), at("OHNE", null)]);
if (cut.items.map(x => x.sym).join() !== "NEU,FEIERTAGE,OHNE" || cut.gone.map(x => x.sym).join() !== "WEG" || "atr" in cut.gone[0]) throw new Error(`Eingestellte Werte falsch getrennt: ${JSON.stringify(cut)}`);
console.log("Rang und Anzahl richtig erkannt, eingestellte Werte getrennt.");
