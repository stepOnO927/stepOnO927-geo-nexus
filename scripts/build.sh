#!/usr/bin/env bash
# Build the static site into dist/. Requires bun (https://bun.sh).
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf dist && mkdir -p dist
cp -r public/. dist/
bun build src/main.tsx --outfile dist/app.js --minify --target browser --define 'process.env.NODE_ENV="production"'
cat src/styles.css src/gdp/gdp.css > dist/app.css
touch dist/.nojekyll
echo "built: $(du -sh dist | cut -f1)"
