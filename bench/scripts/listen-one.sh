#!/bin/bash
# Inside a container (batch-listen.sh). `install <id> <spec>`: with the network, install one
# server and note its binary. `run <id>`: with none, session --auto on it (and on $BEFORE
# when set), then delete the install. One line per server in /out/status.txt.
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
timeout 900 node /toolmenu/dist/cli.js session --auto --json --timeout 30000 -- env $env_kv "$bin" $args > session.json 2> session-err.txt
s=$?
b=-
if [ -n "${BEFORE:-}" ]; then timeout 900 node "$BEFORE" session --auto --json --timeout 30000 -- env $env_kv "$bin" $args > session-before.json 2> session-before-err.txt; b=$?; fi
echo "ok $id session=$s before=$b" >> /out/status.txt
rm -rf pkg bin.txt
