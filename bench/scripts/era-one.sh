#!/bin/bash
# Inside the container (batch-era.sh stdio): install one server, snapshot it, delete the install.
id=$1; spec=$2; d=/out/$id; mkdir -p "$d" "$HOME"; cd "$d" || exit
T=/toolmenu/dist/cli.js
line=$(awk -F'\t' -v id="$id" '$1 == id' /list.tsv)
env_kv=$(printf '%s' "$line" | cut -f4 -s); args=$(printf '%s' "$line" | cut -f5 -s)
export npm_config_cache="$d/.npm"
mkdir -p pkg
if ! timeout 300 npm install --silent --no-audit --no-fund --prefix pkg "$spec" > install.txt 2>&1; then echo "install-failed $id" >> /out/status.txt; rm -rf pkg .npm; exit; fi
name=${spec%@*}
bin=$(node -e '
  const p = require(process.argv[1] + "/node_modules/" + process.argv[2] + "/package.json");
  const b = typeof p.bin === "string" ? { [p.name.split("/").pop()]: p.bin } : (p.bin || {});
  const k = Object.keys(b); if (!k.length) process.exit(3);
  console.log(process.argv[1] + "/node_modules/.bin/" + (k.find((n) => /mcp|server/i.test(n)) || k[0]));
' "$d/pkg" "$name" 2>> install.txt) || { echo "no-bin $id" >> /out/status.txt; rm -rf pkg .npm; exit; }
node -e 'try{console.log(require(process.argv[1]).version)}catch{}' "$d/pkg/node_modules/$name/package.json" > version.txt
timeout 420 node $T snapshot --json --timeout 30000 --out menu.json -- env $env_kv "$bin" $args > snapshot.json 2> snapshot-err.txt
echo "$? $id" >> /out/status.txt
rm -rf pkg .npm
