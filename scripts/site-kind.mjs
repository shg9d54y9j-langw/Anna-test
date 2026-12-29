// Was für ein Papier ist das (breiter ETF, Anleihen, Gold, gehebelt, Thema oder Aktie)? Die Listen und Regeln stehen nur einmal,
// in data.js der Website. Dieses Hilfsmodul führt die Datei in einer abgeschotteten Umgebung ohne Netz und Dateien aus und gibt
// die Funktionen weiter – für die Note-Bilanz (note-track.mjs) und die Handy-Meldungen (notify.mjs).
import { readFileSync } from "node:fs";
import vm from "node:vm";

export const DATA_JS = readFileSync(new URL("../data.js", import.meta.url), "utf8");
export function siteShared(ctx) {
  vm.runInContext(DATA_JS, ctx, { filename: "data.js", timeout: 5000 });
  return ctx.window.DTD.shared;
}
const S = siteShared(vm.createContext({ window: { DTD: {} } }));
export const kind = x => S.kind(x), holds = x => S.holds(x), noHold = x => S.noHold(x), rated = x => S.rated(x);
