#!/usr/bin/env bash
set -Eeuo pipefail
test -n "$RUNNER_TEMP" && test -n "$GITHUB_ENV"
DEST="$RUNNER_TEMP/native-receipt-pdf-6.5.438"
test ! -e "$DEST"
mkdir -p "$DEST"
ZIP="$RUNNER_TEMP/pdfjs-6.5.438-legacy-dist.zip"
curl --fail --silent --show-error --location --retry 2 --max-time 90 \
 'https://github.com/mozilla/pdf.js/releases/download/v6.5.438/pdfjs-6.5.438-legacy-dist.zip' -o "$ZIP"
printf '%s  %s\n' '55138aa33b5f1f6f68809895338b947f395f344eb6381d424b2420d6daa6a844' "$ZIP" | sha256sum --check --status
unzip -q "$ZIP" -d "$DEST"
rm "$ZIP"
test -f "$DEST/build/pdf.mjs" && test -f "$DEST/build/pdf.worker.mjs"
printf 'ZS_RECEIPT_PDF_DIST=%s\n' "$DEST" >> "$GITHUB_ENV"
ZS_RECEIPT_PDF_DIST="$DEST" node -e 'const a=require("./scripts/native-receipt-pdf-assets.cjs").loadPdfAssets();console.log("PDF.js verified release assets="+Object.keys(a).length+" gzip_bytes="+require("zlib").gzipSync(JSON.stringify(a)).length)'
