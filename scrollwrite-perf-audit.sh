#!/usr/bin/env bash
set -euo pipefail
URL="${AUDIT_URL:-http://localhost:3000}"
mkdir -p /tmp/lighthouse-audit
npx lighthouse "$URL" \
  --output=html --output=json \
  --output-path=/tmp/lighthouse-audit/report-mobile \
  --form-factor=mobile \
  --chrome-flags="--headless=new"
if [[ -f audit-scrollwrite.mjs ]]; then
  AUDIT_URL="$URL" node audit-scrollwrite.mjs
fi
