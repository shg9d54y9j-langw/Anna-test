"""Unabhängige Gegenrechnung des Rechenmodells (scripts/model-data.mjs) gegen den Test-Server.

Holt dieselben Wochen- und Tageskerzen direkt und rechnet in Python nach: Schwankung je Horizont (8 und 52 Wochen
Halbwertszeit, Marktübliches auf eigener Höhe, veröffentlichte Mischung), Schwankung in Euro, Halten und größter Rückgang im Regel-Test,
Trend-Lage und die Zusammenhänge zwischen Werten. Prüft außerdem, dass nur abgeleitete Zahlen in der Datei stehen.
Aufruf: python3 tests/verify_model.py --csv <ecb-hist.csv>                       erfundene EZB-Datei schreiben
        python3 tests/verify_model.py <stocks.json> <model.json> <http://localhost:PORT>
"""
import datetime
import json
import math
import sys
import urllib.request


def usd(d):
    return round(1.12 + 0.06 * math.sin(d.toordinal() / 97), 4)


if sys.argv[1] == "--csv":
    end, day, rows = datetime.date.today(), datetime.date(2005, 1, 3), []
    while day <= end:
        if day.weekday() < 5:
            rows.append(f"{day.isoformat()},{usd(day)},130.1,25.1,7.45,0.86,4.3,11.2,0.95,11.5,1.6,1.5,8.6,1450.2,1.45,")
        day += datetime.timedelta(days=1)
    with open(sys.argv[2], "w", encoding="utf-8") as f:
        f.write("Date,USD,JPY,CZK,DKK,GBP,PLN,SEK,CHF,NOK,AUD,CAD,HKD,KRW,SGD,\n" + "\n".join(reversed(rows)) + "\n")
    sys.exit(0)

stocks = json.load(open(sys.argv[1], encoding="utf-8"))["items"]
model = json.load(open(sys.argv[2], encoding="utf-8"))
base = sys.argv[3].rstrip("/")
errors = []


def get(path):
    req = urllib.request.Request(f"{base}/api{path}", headers={"x-api-key": "test-public-key-0000", "x-user-key": "test-user-key-0000", "x-request-id": "00000000-0000-4000-8000-000000000000"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode("utf-8"))


def candles(i, interval):
    try:
        d = get(f"/v1/market-data/instruments/{i}/history/candles/desc/{interval}/1000")
    except urllib.error.HTTPError:
        return []
    return sorted((x["fromDate"][:10], x["close"]) for x in d["candles"][0]["candles"])


def monday(iso):
    d = datetime.date.fromisoformat(iso)
    return d + datetime.timedelta(days=1 if d.weekday() == 6 else -d.weekday())


def med(a):
    s = sorted(a)
    return (s[(len(s) - 1) // 2] + s[len(s) // 2]) / 2


ids = {x["symbolFull"].upper(): x["instrumentID"] for x in get("/v1/market-data/instruments?instrumentTypeIds=5,6")["instrumentDisplayDatas"]}
today = datetime.date.today()
this_week = monday(today.isoformat())
weeks = {}
for x in stocks:
    if x["sym"] in ids:
        w = {monday(d): c for d, c in candles(ids[x["sym"]], "OneWeek") if (monday(d) <= this_week if today.weekday() > 4 else monday(d) < this_week)}
        if len(w) >= 20:
            weeks[x["sym"]] = w
cal = sorted({d for w in weeks.values() for d in w})
if model["asOf"] != cal[-1].isoformat():
    errors.append(f"letzte Woche: Lauf {model['asOf']}, Gegenrechnung {cal[-1]}")
want = {s for s, w in weeks.items() if len(w) >= 53}
if set(model["items"]) != want:
    errors.append(f"Werte: {sorted(set(model['items']) ^ want)[:8]}")


def returns(sym, rate=lambda d: 1.0):
    w = weeks[sym]
    return [math.log(w[b] / rate(b) / (w[a] / rate(a))) if a in w and b in w else None for a, b in zip([None] + cal[:-1], cal)]


def ewma(r, half):
    s = sw = 0.0
    for k, x in enumerate(reversed(r)):
        if x is not None:
            g = 0.5 ** (k / half)
            s, sw = s + g * x * x, sw + g
    return s / sw


def slow(r):
    """Jahresvarianz (Halbwertszeit 52 Wochen) vor jeder Woche, erst ab 26 Wochen; Gewichte rückwärts wie Zinseszins aufsummiert."""
    out, top, low, n, g = [], 0.0, 0.0, 0, 2 ** (1 / 52)
    for t, x in enumerate(r + [None]):
        out.append(top / low if n >= 26 else None)
        if x is not None:
            top, low, n = top + g ** t * x * x, low + g ** t, n + 1
    return out


KIND = {x["sym"]: x["type"] for x in stocks}


def levels(rs):
    """Marktübliches je Woche nach Art, dann je Wert mal dem bisherigen Verhältnis zur eigenen Schwankung (13 Wochen Vorgabe, Deckel 25)."""
    paths = {s: slow(r) for s, r in rs.items()}
    out = {}
    for s, r in rs.items():
        usual = []
        for t in range(len(r) + 1):
            every = [p[t] for p in paths.values() if p[t]]
            same = [p[t] for q, p in paths.items() if p[t] and KIND[q] == KIND[s]]
            usual.append(med(same if len(same) >= 5 else every) if len(every) >= 5 else None)
        seen = [(x, m) for x, m in zip(r, usual) if x is not None and m]
        ratio = sum(min(x * x, 25 * m) for x, m in seen) / sum(m for _, m in seen) if seen else 1
        out[s] = usual[-1] * ratio ** (len(seen) / (len(seen) + 13)) if usual[-1] else None
    return out


R = {s: returns(s) for s in weeks}
V = {s: (ewma(r, 8), ewma(r, 52)) for s, r in R.items() if sum(x is not None for x in r) >= 26}
L = levels({s: R[s] for s in R})
for s, it in model["items"].items():
    for h, got in zip(model["horizons"], it["v"]):
        a, b, c = h["mix"]
        v = math.sqrt((a * V[s][0] + b * V[s][1] + c * L[s]) * 52) * 100
        if abs(v - got) > 0.06:
            errors.append(f"{s} Schwankung {h['w']} Wochen: Lauf {got}, Gegenrechnung {v:.2f}")


def rate(sym):
    if sym.endswith((".DE", ".PA", ".MI", ".VI", ".AS")):
        return lambda d: 1.0
    return None if "." in sym else lambda d: usd(d + datetime.timedelta(days=4)) if d + datetime.timedelta(days=4) <= today else usd(last_day)


last_day = today
while last_day.weekday() > 4:
    last_day -= datetime.timedelta(days=1)
E = {s: returns(s, rate(s)) for s in weeks if rate(s)}
# Schwankung in Euro (3-Monats-Mischung): Marktübliches aus allen Werten, deshalb nur, wenn jede Währung bekannt ist
fixed = {s for s in weeks if rate(s) is None}
VE = {s: (ewma(r, 8), ewma(r, 52)) for s, r in {**{s: R[s] for s in fixed}, **E}.items() if sum(x is not None for x in r) >= 26}
LE = levels({**{s: R[s] for s in fixed}, **E})
a, b, c = model["horizons"][1]["mix"]
for s, it in model["items"].items():
    if s not in fixed:
        v = math.sqrt((a * VE[s][0] + b * VE[s][1] + c * LE[s]) * 52) * 100
        if abs(v - it["e"]) > 0.15:
            errors.append(f"{s} Schwankung in Euro: Lauf {it['e']}, Gegenrechnung {v:.2f}")

# Regel-Test: Halten im selben Zeitraum und größter Rückgang dabei (Tageskerzen bis gestern)
tested = 0
for x in stocks:
    it = model["items"].get(x["sym"])
    if not it or "r" not in it:
        continue
    d = [c for day, c in candles(ids[x["sym"]], "OneDay") if day < today.isoformat()][252:]
    hold, peak, dd = (d[-1] / d[0] - 1) * 100, 0, 0
    for c in d[1:]:
        peak = max(peak, c, d[0])
        dd = max(dd, 1 - c / peak)
    tested += 1
    if abs(hold - it["r"][4]) > 0.51 or abs(dd * 100 - it["r"][6]) > 0.51:
        errors.append(f"{x['sym']} Halten/Rückgang: Lauf {it['r'][4]}/{it['r'][6]}, Gegenrechnung {hold:.1f}/{dd * 100:.1f}")
    if not 0 <= it["r"][1] <= it["r"][0]:
        errors.append(f"{x['sym']}: mehr Gewinner als Trades")
if tested < 20 or model["rule"]["stocks"] < tested:
    errors.append(f"nur {tested} Aktien im Regel-Test")

# Zusammenhänge: Korrelation aus den Ladungen gegen die einfache Stichprobe der letzten 208 Wochen
names = [s for s in model["items"] if model["items"][s]["n"] >= 200][:24]
diff = []
for i, p in enumerate(names):
    for q in names[i + 1:]:
        x = [(u, v) for u, v in zip(E.get(p, R[p])[-208:], E.get(q, R[q])[-208:]) if u is not None and v is not None]
        mu, mv = sum(u for u, _ in x) / len(x), sum(v for _, v in x) / len(x)
        r = sum((u - mu) * (v - mv) for u, v in x) / math.sqrt(sum((u - mu) ** 2 for u, _ in x) * sum((v - mv) ** 2 for _, v in x))
        diff.append(sum(g * h for g, h in zip(model["items"][p]["l"], model["items"][q]["l"])) / 1e4 - r)
if sum(map(abs, diff)) / len(diff) > 0.09 or abs(sum(diff) / len(diff)) > 0.05:
    errors.append(f"Zusammenhänge: mittlere Abweichung {sum(map(abs, diff)) / len(diff):.3f}, im Mittel {sum(diff) / len(diff):.3f}")

# Trend-Lage: Anzahl und Anteil positiver Verläufe
up, n = [], 0
for x in stocks:
    if x["type"] != "Aktie" or x["sym"] not in weeks or len(weeks[x["sym"]]) < 30:
        continue
    c = [weeks[x["sym"]][d] for d in sorted(weeks[x["sym"]])]
    for i in range(40, len(c) - 13):
        if i % 4 == 0 and c[i] > sum(c[i - 39:i + 1]) / 40:
            up.append(c[i + 13] / c[i] - 1)
t = model["trend"]["up"]
if t["n"] != len(up) or abs(t["pos"] - sum(x > 0 for x in up) / len(up) * 100) > 0.51 or abs(t["avg"] - sum(up) / len(up) * 100) > 0.06:
    errors.append(f"Trend-Lage: Lauf {t}, Gegenrechnung {len(up)} / {sum(up) / len(up) * 100:.2f}")

# nur abgeleitete Zahlen: bekannte Felder, keine Reihen
allowed = {"v": 4, "e": None, "l": model["factors"]["k"], "n": None, "r": 7}
for s, it in model["items"].items():
    if set(it) - set(allowed) or any(n is not None and k in it and len(it[k]) != n for k, n in allowed.items()):
        errors.append(f"{s}: fremde oder zu lange Felder {sorted(it)}")
if set(model) != {"version", "updated", "source", "asOf", "from", "drift", "quants", "horizons", "factors", "rule", "trend", "count", "items"}:
    errors.append(f"fremde Felder: {sorted(model)}")

for e in errors[:20]:
    print("✗", e)
print(f"Rechenmodell: {len(model['items'])} Werte, {tested} im Regel-Test, {len(diff)} Paare – " + ("Gegenrechnung stimmt." if not errors else f"{len(errors)} Abweichungen."))
sys.exit(1 if errors else 0)
