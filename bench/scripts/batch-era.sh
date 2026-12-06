#!/bin/bash
# usage: bench/scripts/batch-era.sh http  <list: name<TAB>url>               <outdir>
#        bench/scripts/batch-era.sh stdio <list: id<TAB>pkg@ver[<TAB>repo[<TAB>KEY=v ...[<TAB>args]]]> <outdir>
# Phase 1's protocol probes (plan 0.31): snapshot alone, no --lists, no session, so the
# only requests are the handshakes, tools/list, and the era, version and method probes.
# No tool is called. Hosted servers run from here with --no-auth, 8 at a time; stdio
# servers are installed and run in node:22 containers (era-one.sh), 6 at a time, as
# batch-full.sh does. One line per server in <outdir>/status.txt. Build first.
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; repo="$(cd "$here/../.." && pwd)"
kind=${1:?http or stdio}; list="$(cd "$(dirname "$2")" && pwd)/$(basename "$2")"
out="$(mkdir -p "$3" && cd "$3" && pwd)"
if [ "$kind" = http ]; then
  export T="$repo/dist/cli.js" OUT="$out" NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1
  one() {
    d="$OUT/$(printf '%s' "${2#https://}" | tr -c 'A-Za-z0-9._-' '_')"; mkdir -p "$d"; cd "$d" || return
    printf '%s\n' "$2" > url.txt; printf '%s\n' "$1" > name.txt
    timeout 300 node "$T" snapshot --json --timeout 30000 --no-auth --out menu.json "$2" > snapshot.json 2> snapshot-err.txt
    echo "$? $1 $2" >> "$OUT/status.txt"
  }
  export -f one
  tr '\t' ' ' < "$list" | xargs -P 8 -L 1 bash -c 'one "$0" "$1"'
else
  ca=()
  [ -n "${CA_BUNDLE:-}" ] && ca=(-e NODE_EXTRA_CA_CERTS=/ca.crt -e npm_config_cafile=/ca.crt -v "$CA_BUNDLE:/ca.crt:ro")
  docker run --rm --network host -e HTTPS_PROXY -e HTTP_PROXY -e NO_PROXY "${ca[@]}" -e HOME=/tmp/home \
    -v "$repo:/toolmenu:ro" -v "$out:/out" -v "$list:/list.tsv:ro" \
    node:22-bookworm bash -c "cut -f1,2 /list.tsv | tr '\\t' ' ' | xargs -P 6 -L 1 bash /toolmenu/bench/scripts/era-one.sh"
fi
