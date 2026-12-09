#!/bin/bash
# Inside a container (batch-phase3.sh). `install <id> <spec>`: with the network, install one
# server and note its binary. `run <id>`: with none, snapshot --lists prompts,resources and
# session --auto on it (and both on $BEFORE when set), then delete the install. One line per
# server in /out/status.txt.
mode=$1; id=$2; d=/out/$id; mkdir -p "$d" "$HOME"; cd "$d" || exit
line=$(awk -F'\t' -v id="$id" '$1 == id' /list.tsv)
env_kv=$(printf '%s' "$line" | cut -f4 -s); args=$(printf '%s' "$line" | cut -f5 -s)
if [ "$mode" = install ]; then
  spec=$3
  export npm_config_cache="$d/.npm"
  mkdir -p pkg
  if ! timeout 300 npm install --silent --no-audit --no-fund --prefix pkg "$spec" > install.txt 2>&1; then echo "install-failed $id" >> /out/status.txt; rm -rf pkg .npm; exit; fi
  name=${spec%@*}
  node -e '
    const p = require(process.argv[1] + "/node_modules/" + process.argv[2] + "/package.json");
    const b = typeof p.bin === "string" ? { [p.name.split("/").pop()]: p.bin } : (p.bin || {});
    const k = Object.keys(b); if (!k.length) process.exit(3);
    console.log(process.argv[1] + "/node_modules/.bin/" + (k.find((n) => /mcp|server/i.test(n)) || k[0]));
  ' "$d/pkg" "$name" > bin.txt 2>> install.txt || { echo "no-bin $id" >> /out/status.txt; rm -rf pkg .npm bin.txt; exit; }
  node -e 'try{console.log(require(process.argv[1]).version)}catch{}' "$d/pkg/node_modules/$name/package.json" > version.txt
  rm -rf .npm
  exit
fi
[ -s bin.txt ] || exit 0
bin=$(cat bin.txt)
snap() { timeout 420 node "$1" snapshot --json --timeout 30000 --lists prompts,resources --no-write -- env $env_kv "$bin" $args > "$2.json" 2> "$2-err.txt"; }
sess() { timeout 900 node "$1" session --auto --json --timeout 30000 -- env $env_kv "$bin" $args > "$2.json" 2> "$2-err.txt"; }
snap /toolmenu/dist/cli.js snapshot; a=$?
sess /toolmenu/dist/cli.js session; s=$?
b=-
if [ -n "${BEFORE:-}" ]; then snap "$BEFORE" snapshot-before; bs=$?; sess "$BEFORE" session-before; b="$bs/$?"; fi
echo "ok $id snapshot=$a session=$s before(snapshot/session)=$b" >> /out/status.txt
rm -rf pkg bin.txt
