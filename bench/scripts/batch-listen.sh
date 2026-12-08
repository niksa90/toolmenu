#!/bin/bash
# usage: bench/scripts/batch-listen.sh <list.tsv: id<TAB>pkg@ver[<TAB>repo[<TAB>KEY=v ...[<TAB>args]]]> <outdir>
# Phase 2 of plan 0.31 (session's listen stream and cache hints): every server installed in
# a node:22 container with the network (listen-one.sh install), then `session --auto` in a
# container with no network at all (listen-one.sh run): read-only calls, dummy credentials,
# nothing reachable. BEFORE=/path/to/cli.js runs another build too, on the same install,
# into session-before.json, for compare.py (BEFORE is a checkout's dist/cli.js; the checkout is mounted). 6 servers at a time. Build first.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; repo="$(cd "$here/../.." && pwd)"
list="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
out="$(mkdir -p "$2" && cd "$2" && pwd)"
ca=()
[ -n "${CA_BUNDLE:-}" ] && ca=(-e NODE_EXTRA_CA_CERTS=/ca.crt -e npm_config_cafile=/ca.crt -v "$CA_BUNDLE:/ca.crt:ro")
before=()
[ -n "${BEFORE:-}" ] && before=(-e BEFORE=/before/dist/cli.js -v "$(cd "$(dirname "$BEFORE")/.." && pwd):/before:ro")
docker run --rm --network host -e HTTPS_PROXY -e HTTP_PROXY -e NO_PROXY "${ca[@]}" -e HOME=/tmp/home \
  -v "$repo:/toolmenu:ro" -v "$out:/out" -v "$list:/list.tsv:ro" \
  node:22-bookworm bash -c "cut -f1,2 /list.tsv | tr '\\t' ' ' | xargs -P 6 -L 1 bash /toolmenu/bench/scripts/listen-one.sh install"
docker run --rm --network none -e HOME=/tmp/home "${before[@]}" \
  -v "$repo:/toolmenu:ro" -v "$out:/out" -v "$list:/list.tsv:ro" \
  node:22-bookworm bash -c "cut -f1 /list.tsv | xargs -P 6 -L 1 bash /toolmenu/bench/scripts/listen-one.sh run"
