#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="/Users/ronratzlaff/Documents/_DevProjects/Scroll Text PWA/scrollwrite"
APP_BUNDLE="/Applications/ScrollWrite.app"
LOGO_SRC="$PROJECT_DIR/public/icon-192.png"

cd "$PROJECT_DIR"
test -f "$LOGO_SRC" || { echo "Error: Missing $LOGO_SRC"; exit 1; }

# 1. Generate PWA icons and macOS AppIcon.icns from public/icon-192.png
mkdir -p public app "$APP_BUNDLE/Contents/Resources" "$APP_BUNDLE/Contents/MacOS" /tmp/scrollwrite.iconset
cp "$LOGO_SRC" /tmp/scrollwrite-logo-master.png
sips -s format png -z 192 192 /tmp/scrollwrite-logo-master.png --out public/icon-192.png >/dev/null
sips -s format png -z 512 512 /tmp/scrollwrite-logo-master.png --out public/icon-512.png >/dev/null
cp public/icon-512.png app/icon.png

for sz in 16 32 128 256 512; do
sips -s format png -z "$sz" "$sz" public/icon-512.png --out "/tmp/scrollwrite.iconset/icon_${sz}x${sz}.png" >/dev/null
d2=$((sz * 2))
sips -s format png -z "$d2" "$d2" public/icon-512.png --out "/tmp/scrollwrite.iconset/icon_${sz}x${sz}@2x.png" >/dev/null
done
iconutil -c icns /tmp/scrollwrite.iconset -o "$APP_BUNDLE/Contents/Resources/AppIcon.icns"
rm -rf /tmp/scrollwrite.iconset /tmp/scrollwrite-logo-master.png

# 2. Ensure 'use client'; sits above all imports in components/ExportPanel.tsx
if [ -f "components/ExportPanel.tsx" ]; then
python3 -c 'import re; from pathlib import Path; p=Path("components/ExportPanel.tsx"); t=p.read_text(encoding="utf-8"); t=re.sub(r"\x27use client\x27;\s*\n?", "", t); p.write_text("\x27use client\x27;\n\n"+t.lstrip(), encoding="utf-8")'
fi

# 3. Type-check and build production PWA bundle
npx tsc --noEmit
npx next build --webpack

# 4. Restart production server on port 3000 and refresh macOS bundle metadata
lsof -ti:3000 | xargs kill -9 2>/dev/null || true
nohup ./node_modules/.bin/next start -p 3000 > /tmp/scrollwrite-next.log 2>&1 < /dev/null &
sleep 3
touch "$APP_BUNDLE"
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$APP_BUNDLE" 2>/dev/null || true
curl -s -o /dev/null -w "http_code: %{http_code}\n" http://localhost:3000
