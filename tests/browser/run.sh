#!/usr/bin/env bash
# Browser-Tests (Playwright, Chromium) gegen die Seite aus diesem Checkout: Handy- und Computer-Ansicht, feste Testdaten,
# keine echten Schlüssel. Aufruf: bash tests/browser/run.sh [test.js …] – ohne Angabe alle check-*.js und test-*.js.
# JOBS=4 lässt vier Tests gleichzeitig laufen (jeder in seinem eigenen Ordner), PORT ändert den Anschluss des Testservers.
# Ein Test gilt als bestanden, wenn er ohne Fehler endet, keine Zeile mit „✗“ beginnt, kein „FEHLER“ vorkommt und sein Erfolgszeichen da ist.
set -uo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
work=$(mktemp -d)
port=${PORT:-8811}
export root work port
export FIXTURES_TMP="$work/fixtures"
node "$root/tests/browser/make-fixtures.mjs" "$FIXTURES_TMP" || exit 1

(cd "$root" && exec python3 -m http.server "$port" --bind 127.0.0.1 > /dev/null 2>&1) &
srv=$!
trap 'kill "$srv" 2> /dev/null' EXIT
for _ in $(seq 1 40); do curl -sf -o /dev/null "http://127.0.0.1:$port/index.html" && break; sleep 0.25; done

one() {
  local t=$1 dir="$work/${1%.js}" start out code secs
  mkdir -p "$dir/out" "$dir/step3" "$dir/nt" "$dir/bk" "$dir/reg"
  cd "$dir" || exit 1
  start=$(date +%s)
  out=$(timeout 300 node "$root/tests/browser/$t" "$port" out 2>&1)
  code=$?
  secs=$(( $(date +%s) - start ))
  if [ "$code" -eq 0 ] && ! grep -qE "^[[:space:]]*✗|FEHLER" <<< "$out" && grep -qE "ALLES OK|Alle Prüfungen bestanden|JS-Fehler:? \[\]" <<< "$out"; then
    echo "✓ $t (${secs} s)"
  else
    printf '%s\n' "::error::Browser-Test $t fehlgeschlagen (Code $code, ${secs} s)" "$(grep -E "^[[:space:]]*✗" <<< "$out" | cut -c1-600)" "--- Ende der Ausgabe:" "$(tail -40 <<< "$out")"
    : > "$work/fail-$t"
  fi
}
export -f one
if [ "$#" -gt 0 ]; then tests=("$@"); else mapfile -t tests < <(cd "$root/tests/browser" && ls check-*.js test-*.js); fi
printf '%s\n' "${tests[@]}" | xargs -P "${JOBS:-1}" -I{} bash -c 'one "$1"' _ {}
fail=$(find "$work" -maxdepth 1 -name 'fail-*' | wc -l)
echo "Browser-Tests: ${#tests[@]} gelaufen, $fail fehlgeschlagen."
[ "$fail" -eq 0 ]
