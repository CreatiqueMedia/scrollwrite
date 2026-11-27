#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="/Users/ronratzlaff/Desktop/Scroll Text PWA/scrollwrite"
cd "$PROJECT_DIR"

echo "=== 1. Inspecting current layout, draw, preview, and export wiring ==="
grep -rn "baseFontSize\|textAlign\|max-h-\[480px\]\|Base font size" app/page.tsx components/PreviewCanvas.tsx components/ExportPanel.tsx lib/layout.ts lib/draw.ts || true

echo "=== 2. Backing up target files ==="
mkdir -p .backups
cp -f lib/layout.ts .backups/layout.ts.bak 2>/dev/null || true
cp -f lib/draw.ts .backups/draw.ts.bak 2>/dev/null || true
cp -f components/PreviewCanvas.tsx .backups/PreviewCanvas.tsx.bak 2>/dev/null || true
cp -f components/ExportPanel.tsx .backups/ExportPanel.tsx.bak 2>/dev/null || true

echo "=== 3. Updating lib/layout.ts (remove small font clamp & support left/center textAlign) ==="
node -e '
const fs = require("fs");
const p = "lib/layout.ts";
let src = fs.readFileSync(p, "utf8");

// Ensure TextAlignKey exists
if (!/\bexport\s+type\s+TextAlignKey\b/.test(src)) {
  src = "export type TextAlignKey = '\''left'\'' | '\''center'\'';\n" + src;
}

// Ensure LayoutOptions includes textAlign
if (/export\s+type\s+LayoutOptions\s*=\s*\{[\s\S]*?\};/.test(src)) {
  src = src.replace(
    /(export\s+type\s+LayoutOptions\s*=\s*\{[\s\S]*?)(\};)/,
    (m, body, end) => /textAlign\??\s*:/.test(body) ? m : `${body}  textAlign?: TextAlignKey;\n${end}`
  );
}

// Replace overly restrictive baseFontSize clamping like Math.max(18, Math.min(56, ...))
src = src.replace(
  /Math\.max\(\s*18\s*,\s*Math\.min\(\s*56\s*,([^)]+)\)\)/g,
  "Math.max(16, Math.min(240, $1))"
);

// Apply textAlign to block x when pushing blocks
if (/const\s+textAlign\s*:\s*TextAlignKey\s*=/.test(src) === false) {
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

echo "=== 4. Updating lib/draw.ts (honor block.x and center text alignment cleanly) ==="
node -e '
const fs = require("fs");
const p = "lib/draw.ts";
if (fs.existsSync(p)) {
  let src = fs.readFileSync(p, "utf8");
  if (!/ctx\.textAlign/.test(src)) {
    src = src.replace(
      /(ctx\.fillText\([^;]+;\s*\n\s*\}\s*\n\s*ctx\.restore\(\);)/,
      (m) => m
    );
    src = src.replace(
      /(for\s*\(\s*const\s+b\s+of\s+layout\.blocks\s*\)\s*\{)/,
      "$1\n      ctx.textAlign = b.x > layout.width * 0.45 && layout.blocks.some(x => Math.abs(x.x - layout.width / 2) < 1) ? '\''center'\'' : '\''left'\'';"
    );
  }
  fs.writeFileSync(p, src, "utf8");
}
'

echo "=== 5. Updating components/PreviewCanvas.tsx (taller preview box & pass textAlign/baseFontSize) ==="
node -e '
const fs = require("fs");
const p = "components/PreviewCanvas.tsx";
let src = fs.readFileSync(p, "utf8");
src = src.replace(/max-h-\[480px\]/g, "max-h-[640px]");
src = src.replace(
  /layoutScrollText\(\s*markdown\s*,\s*ctx\s+as\s+MeasureContext\s*,\s*width\s*,\s*padding\s*,\s*\{([^}]*)\}/,
  (m, opts) => /textAlign/.test(opts) ? m : `layoutScrollText(markdown, ctx as MeasureContext, width, padding, {${opts}, textAlign, baseFontSize})`
);
fs.writeFileSync(p, src, "utf8");
'

echo "=== 6. Raising Base Font Size slider max in components/ExportPanel.tsx ==="
node -e '
const fs = require("fs");
const p = "components/ExportPanel.tsx";
let src = fs.readFileSync(p, "utf8");
src = src.replace(
  /(<input[^>]*aria-label=["'\'']Base font size in pixels["'\''][^>]*\bmax=\{)\d+(\})/,
  "$1180$2"
);
fs.writeFileSync(p, src, "utf8");
'

echo "=== 7. Typecheck & Build ==="
rm -rf .next node_modules/.cache public/sw.js public/sw.js.map
npx next typegen
npx tsc --noEmit
npx next build --webpack
echo "SUCCESS: Build complete. Run 'npm run start' to launch on http://localhost:3000."
