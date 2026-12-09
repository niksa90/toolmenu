#!/bin/bash
# usage: bench/scripts/batch-phase3.sh http  <list: name<TAB>url>                                   <outdir>
#        bench/scripts/batch-phase3.sh stdio <list: id<TAB>pkg@ver[<TAB>repo[<TAB>KEY=v ...[<TAB>args]]]> <outdir>
# Phase 3 of plan 0.31 (error codes, page scopes, secrets in headers, stdin, capabilities).
# http: snapshot --lists prompts,resources from here, --no-auth, 8 at a time: no tool calls.
# stdio: each server installed in a node:22 container with the network (phase3-one.sh
# install), then snapshot --lists prompts,resources and session --auto in a container with
# no network at all (phase3-one.sh run). BEFORE=/path/to/checkout/dist/cli.js runs another
# build too, on the same installs, into *-before.json. One line per server in status.txt.
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; repo="$(cd "$here/../.." && pwd)"
kind=${1:?http or stdio}; list="$(cd "$(dirname "$2")" && pwd)/$(basename "$2")"
out="$(mkdir -p "$3" && cd "$3" && pwd)"
if [ "$kind" = http ]; then
  export T="$repo/dist/cli.js" OUT="$out" NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1
  one() {
    d="$OUT/$(printf '%s' "${2#https://}" | tr -c 'A-Za-z0-9._-' '_')"; mkdir -p "$d"; cd "$d" || return
    printf '%s\n' "$2" > url.txt; printf '%s\n' "$1" > name.txt
    timeout 300 node "$T" snapshot --json --timeout 30000 --no-auth --lists prompts,resources --out menu.json "$2" > snapshot.json 2> snapshot-err.txt
    echo "$? $1 $2" >> "$OUT/status.txt"
  }
  export -f one
  # One field per line, so a name with spaces or quotes stays one argument.
  awk -F'\t' '{ print $1; print $2 }' "$list" | xargs -d '\n' -n 2 -P 8 bash -c 'one "$@"' _
  exit
fi
ca=()
[ -n "${CA_BUNDLE:-}" ] && ca=(-e NODE_EXTRA_CA_CERTS=/ca.crt -e npm_config_cafile=/ca.crt -v "$CA_BUNDLE:/ca.crt:ro")
before=()
[ -n "${BEFORE:-}" ] && before=(-e BEFORE=/before/dist/cli.js -v "$(cd "$(dirname "$BEFORE")/.." && pwd):/before:ro")
docker run --rm --network host -e HTTPS_PROXY -e HTTP_PROXY -e NO_PROXY "${ca[@]}" -e HOME=/tmp/home \
  -v "$repo:/toolmenu:ro" -v "$out:/out" -v "$list:/list.tsv:ro" \
  node:22-bookworm bash -c "cut -f1,2 /list.tsv | tr '\\t' ' ' | xargs -P 6 -L 1 bash /toolmenu/bench/scripts/phase3-one.sh install"
docker run --rm --network none -e HOME=/tmp/home "${before[@]}" \
  -v "$repo:/toolmenu:ro" -v "$out:/out" -v "$list:/list.tsv:ro" \
  node:22-bookworm bash -c "cut -f1 /list.tsv | xargs -P 6 -L 1 bash /toolmenu/bench/scripts/phase3-one.sh run"
