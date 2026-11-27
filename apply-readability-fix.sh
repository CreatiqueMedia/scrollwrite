#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="/Users/ronratzlaff/Desktop/Scroll Text PWA/scrollwrite"
cd "$PROJECT_DIR"

mkdir -p .backups
cp -f lib/layout.ts .backups/layout.ts.layoutfix.bak
cp -f components/ExportPanel.tsx .backups/ExportPanel.tsx.layoutfix.bak
cp -f app/page.tsx .backups/page.tsx.layoutfix.bak

node -e '
const fs = require("fs");

// 1. Raise layout cap from 110 to 200 and autoSize ceiling from 84 to 112 in lib/layout.ts
{
  const p = "lib/layout.ts";
  let src = fs.readFileSync(p, "utf8");
  src = src.replace(/Math\.max\(\s*40\s*,\s*Math\.min\(\s*84\s*,/g, "Math.max(48, Math.min(112,");
  src = src.replace(/Math\.min\(\s*110\s*,/g, "Math.min(200,");
  fs.writeFileSync(p, src, "utf8");
}

// 2. Raise Base font size slider max to 180 in components/ExportPanel.tsx
{
  const p = "components/ExportPanel.tsx";
  let src = fs.readFileSync(p, "utf8");
  src = src.replace(
    /(aria-label=["'\'']Base font size in pixels["'\''][\s\S]*?\bmax=\{?)110(\}?)/,
    "$1180$2"
  );
  src = src.replace(
    /(\bmax=\{?)110(\}?[\s\S]*?aria-label=["'\'']Base font size in pixels["'\''])/,
    "$1180$2"
  );
  fs.writeFileSync(p, src, "utf8");
}

// 3. Bump default baseFontSize in app/page.tsx from 64 to 84 for stronger legibility
{
  const p = "app/page.tsx";
  let src = fs.readFileSync(p, "utf8");
  src = src.replace(
    /const \[baseFontSize, setBaseFontSize\] = useState\(\s*64\s*\);/,
    "const [baseFontSize, setBaseFontSize] = useState(84);"
  );
  fs.writeFileSync(p, src, "utf8");
}
'

rm -rf .next node_modules/.cache public/sw.js public/sw.js.map
npx next typegen
npx tsc --noEmit
npx next build --webpack
echo "Build updated. Restart 'npm run start' and re-run audit-scrollwrite.mjs."
