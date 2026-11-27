#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="/Users/ronratzlaff/Desktop/Scroll Text PWA/scrollwrite"
cd "$PROJECT_DIR"

mkdir -p .backups
cp -f app/page.tsx .backups/page.tsx.autotext.bak

node -e '
const fs = require("fs");
const p = "app/page.tsx";
let src = fs.readFileSync(p, "utf8");

if (!/useEffect/.test(src)) {
  src = src.replace(
    /import\s+\{\s*([^}]+)\s*\}\s+from\s+[\x27"]react[\x27"];/,
    (m, imports) => `import { ${imports.includes("useEffect") ? imports : `${imports}, useEffect`} } from "react";`
  );
}

const helperAndEffect = `
function computeAutoReadableFontSize(text: string, canvasW: number, canvasH: number): number {
  const trimmed = text.trim();
  const minSide = Math.max(320, Math.min(canvasW || 1080, canvasH || 1920));
  const scaleFactor = minSide / 1080;
  if (!trimmed) return Math.round(96 * scaleFactor);

  const words = trimmed.split(/\\s+/).filter(Boolean).length;
  // Larger font for short/pasted snippets, stepping down smoothly for long essays so lines remain large and readable
  let basePx = 128;
  if (words <= 25) basePx = 136;
  else if (words <= 80) basePx = 112;
  else if (words <= 250) basePx = 92;
  else if (words <= 700) basePx = 76;
  else basePx = 68;

  return Math.max(52, Math.min(160, Math.round(basePx * scaleFactor)));
}
`;

if (!/computeAutoReadableFontSize/.test(src)) {
  src = src.replace(
    /(const\s+\[baseFontSize,\s*setBaseFontSize\]\s*=\s*useState\([^)]+\);\s*)/,
    `$1
  useEffect(() => {
    setBaseFontSize(computeAutoReadableFontSize(markdown, width, height));
  }, [markdown, width, height]);
`
  );

  src = src.replace(
    /(export\s+default\s+function\s+\w+\s*\(\s*\)\s*\{)/,
    `${helperAndEffect}\n$1`
  );
}

fs.writeFileSync(p, src, "utf8");
'

rm -rf .next node_modules/.cache public/sw.js public/sw.js.map
npx next typegen
npx tsc --noEmit
npx next build --webpack
echo "DONE: Automatic font sizing on editor text change built cleanly."
