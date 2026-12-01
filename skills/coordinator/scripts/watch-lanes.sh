#!/bin/zsh
# watch-lanes.sh — wake the coordinator when a lane writes its final line, or stops without one.
# Usage: watch-lanes.sh <run-dir> [timeout-seconds]    (one per run, run_in_background; re-arm after every exit)
# Reads lines that START with LANE-DONE-/LANE-BLOCKED- in <run-dir>/handover-*.md (never the pane screen).
# Prints BASELINE on first use, CHANGED: + new lines, STOPPED: <lane> when a named hc lane seen working
# stops with no new final line (a question, a dialog, or a crash: read its pane), or TIMEOUT.
# Adapted from Heyvhuang/copybook-skills coordinator/scripts/watch-ready.sh (26 Nov 2026).
setopt null_glob
RUN=${1:?usage: watch-lanes.sh <run-dir> [timeout-seconds]}
mkdir -p "$RUN"; SEEN="$RUN/.lanes-seen"
sig() { local f=("$RUN"/handover-*.md); (( $#f )) || return 0; grep -h -E '^[-*>` ]*LANE-(DONE|BLOCKED)-' "${f[@]}" 2>/dev/null | sed -E 's/^[-*>` ]*//' | sort -u; }
working() {  # "<name> <state>" for every named hc terminal running an agent
  hc ls 2>/dev/null | python3 -I -c '
import json, sys
try: ts = json.load(sys.stdin).get("terminals", [])
except Exception: ts = []
for t in ts:
    if t.get("name"): print(t["name"], (t.get("status") or {}).get("state", "") if isinstance(t.get("status"), dict) else t.get("status", ""))'
}
now=$(sig)
[ -f "$SEEN" ] || { echo "BASELINE:"; echo "$now" | cut -c1-240; print -r -- "$now" > "$SEEN"; exit 0; }
end=$((SECONDS+${2:-3600})); busy=""
while :; do
  if [ "$now" != "$(cat "$SEEN")" ]; then
    echo "CHANGED:"; comm -13 "$SEEN" <(print -r -- "$now") | cut -c1-240; print -r -- "$now" > "$SEEN"; exit 0
  fi
  rows=$(working)
  for w in ${=busy}; do
    st=$(print -r -- "$rows" | awk -v n="$w" '$1==n{print $2}')
    [ "$st" = working ] || { echo "STOPPED: $w ${st:-gone} with no new final line (read its pane)"; exit 0; }
  done
  busy=$(print -r -- "$rows" | awk '$2=="working"{print $1}' | sort -u | tr '\n' ' ')
  [ $SECONDS -ge $end ] && { echo "TIMEOUT: nothing new"; exit 0; }
  sleep 20; now=$(sig)
done
