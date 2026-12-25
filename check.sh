#!/bin/sh
# Test against an installed Pi Roam release without installing the plugin or
# modifying the release. Its API isn't available from the npm registry yet.
set -eu
release=$(cd "${1:?pass the Pi Roam release directory}" && pwd)
cd "$(dirname "$0")"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT

# Roam's page test helpers load jsdom and Testing Library from their own
# directory's ancestors. Give the release a private parent with the dev tools.
node --input-type=commonjs -e '
  const {devDependencies} = require("./package.json");
  delete devDependencies["@earendil-works/pi-roam"];
  console.log(JSON.stringify({ private: true, devDependencies }));
' > "$work/package.json"
npm install --prefix "$work" --ignore-scripts --no-audit --no-fund
mkdir -p "$work/sdk/plugins/codex-usage"
cp -R "$release/node_modules" "$work/sdk/"
ln -s "$release/node" "$release/pi-env" "$work/sdk/"
cp -R ./*.ts ./*.tsx ./*.module.css ./*.json README.md LICENSE test "$work/sdk/plugins/codex-usage/"
export PATH="$release/bin:$PATH"
cd "$work/sdk/plugins/codex-usage"
npm run check
npm test
npm run test:page
