#!/usr/bin/env bash
# Build the static site into dist/. Requires bun (https://bun.sh).
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf dist && mkdir -p dist
cp -r public/. dist/
bun build src/main.tsx --outfile dist/app.js --minify --target browser --define 'process.env.NODE_ENV="production"'
cat src/styles.css src/gdp/gdp.css > dist/app.css
# cache-bust: GitHub Pages caches assets ~10 min; version the bundle URLs by content hash
V=$(cat dist/app.js dist/app.css | sha1sum | cut -c1-10)
sed -i "s#app.css\"#app.css?v=$V\"#; s#app.js\"#app.js?v=$V\"#" dist/index.html
touch dist/.nojekyll
echo "built: $(du -sh dist | cut -f1)"
