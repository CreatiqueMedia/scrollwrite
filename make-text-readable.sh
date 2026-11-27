#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="/Users/ronratzlaff/Desktop/Scroll Text PWA/scrollwrite"
cd "$PROJECT_DIR"

echo "=== Step 1: Inspect current font/alignment/canvas setup ==="
grep -rn "baseFontSize\|textAlign\|max-h-\[" app/page.tsx components/PreviewCanvas.tsx components/ExportPanel.tsx lib/layout.ts lib/draw.ts || true

echo "=== Step 2: Back up files ==="
mkdir -p .backups
for f in app/page.tsx components/PreviewCanvas.tsx components/ExportPanel.tsx lib/layout.ts lib/draw.ts; do
  [ -f "$f" ] && cp -f "$f" ".backups/$(basename "$f").bak"
done

echo "=== Step 3: Update lib/layout.ts (allow large readable font sizes + left/center alignment) ==="
node -e '
const fs = require("fs");
const p = "lib/layout.ts";
let src = fs.readFileSync(p, "utf8");

if (!/\bexport\s+type\s+TextAlignKey\b/.test(src)) {
  src = "export type TextAlignKey = '\''left'\'' | '\''center'\'';\n" + src;
}

if (/export\s+type\s+LayoutOptions\s*=\s*\{[\s\S]*?\};/.test(src)) {
  src = src.replace(
    /(export\s+type\s+LayoutOptions\s*=\s*\{[\s\S]*?)(\};)/,
    (m, body, end) => /textAlign\??\s*:/.test(body) ? m : `${body}  textAlign?: TextAlignKey;\n${end}`
  );
}

// Remove tight 56px ceiling on baseFontSize so 64px..180px+ works
src = src.replace(
  /Math\.max\(\s*18\s*,\s*Math\.min\(\s*56\s*,([^)]+)\)\)/g,
  "Math.max(24, Math.min(240, $1))"
);

if (!/const\s+textAlign\s*:\s*TextAlignKey\s*=/.test(src)) {
  src = src.replace(
    /(const\s+usableWidth\s*=\s*[^;]+;)/,
    "$1\n  const textAlign: TextAlignKey = options.textAlign ?? '\''left'\'';"
  );
}

src = src.replace(
  /(\{\s*[\s\S]*?\bx\s*:\s*)padding(\s*,[\s\S]*?\})/g,
  "$1(textAlign === '\''center'\'' ? width / 2 : padding)$2"
);

fs.writeFileSync(p, src, "utf8");
'

echo "=== Step 4: Update lib/draw.ts (set ctx.textAlign per block for center/left alignment) ==="
node -e '
const fs = require("fs");
const p = "lib/draw.ts";
if (fs.existsSync(p)) {
  let src = fs.readFileSync(p, "utf8");
  if (!/ctx\.textAlign/.test(src)) {
    src = src.replace(
      /(for\s*\(\s*const\s+b\s+of\s+layout\.blocks\s*\)\s*\{)/,
      "$1\n      ctx.textAlign = Math.abs(b.x - layout.width / 2) < 1 ? '\''center'\'' : '\''left'\'';"
    );
  }
  fs.writeFileSync(p, src, "utf8");
}
'

echo "=== Step 5: Update ExportPanel.tsx (raise Base Font Size slider max to 180) ==="
node -e '
const fs = require("fs");
const p = "components/ExportPanel.tsx";
let src = fs.readFileSync(p, "utf8");
src = src.replace(
  /(<input[^>]*aria-label=["'\'']Base font size in pixels["'\''][^>]*\bmax=\{?)\d+(\}?)/,
  "$1180$2"
);
src = src.replace(
  /(<input[^>]*aria-label=["'\'']Base font size in pixels["'\''][^>]*\bmax=["'\''])\d+(["'\''])/,
  "$1180$2"
);
fs.writeFileSync(p, src, "utf8");
'

echo "=== Step 6: Bump default baseFontSize in app/page.tsx if still 30 ==="
node -e '
const fs = require("fs");
const p = "app/page.tsx";
let src = fs.readFileSync(p, "utf8");
src = src.replace(/useState\(\s*30\s*\)/g, "useState(84)");
fs.writeFileSync(p, src, "utf8");
'

echo "=== Step 7: Clean build & typecheck ==="
rm -rf .next node_modules/.cache public/sw.js public/sw.js.map
npx next typegen
npx tsc --noEmit
npx next build --webpack
echo "DONE: Built cleanly. Run 'npm run start' and hard-reload (Cmd+Shift+R)."
