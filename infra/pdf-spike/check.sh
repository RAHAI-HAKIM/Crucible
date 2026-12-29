#!/usr/bin/env bash
# Open the two sample PDFs with independent readers and report what they see.
# Needs poppler-utils (pdfinfo, pdffonts, pdftotext, pdftoppm), mupdf-tools (mutool) and ghostscript (gs).
# Usage: ./check.sh [preview-dir]      PNG previews go to preview-dir (default /tmp/pdf-spike-preview).
set -euo pipefail
cd "$(dirname "$0")"
PREVIEW=${1:-/tmp/pdf-spike-preview}
mkdir -p "$PREVIEW"
status=0
# MuPDF builds without colour management print "ICC support is not available"; it does not affect the check.
mupdf() { mutool "$@" 2> >(grep -v 'ICC support is not available' >&2); }

for pdf in output/sample-ncr-ar.pdf output/sample-ncr-fr.pdf; do
  name=$(basename "$pdf" .pdf)
  echo "== $pdf"
  pdfinfo "$pdf" | grep -E '^(Title|Producer|Tagged|Pages|Page size|PDF version):'

  echo "-- embedded fonts (Poppler)"
  fonts=$(pdffonts "$pdf" | tail -n +3)
  echo "$fonts"
  if echo "$fonts" | awk '{print $1}' | grep -v -E '^[A-Z]{6}\+IBM-Plex-Sans(-Arabic)?(-Bold)?$' | grep -q .; then
    echo "FAIL: a font other than IBM Plex Sans / IBM Plex Sans Arabic is used"; status=1
  fi
  if echo "$fonts" | awk '{print $(NF-4)}' | grep -q -v yes; then
    echo "FAIL: a font is not embedded"; status=1
  fi

  echo "-- text as extracted by Poppler (first lines)"
  pdftotext -enc UTF-8 "$pdf" - | grep -v '^\s*$' | head -6
  echo "-- text as extracted by MuPDF (first lines)"
  mupdf draw -q -F txt "$pdf" 1 | grep -v '^\s*$' | head -6

  pdftoppm -q -r 110 -png -singlefile "$pdf" "$PREVIEW/$name-poppler"
  mupdf draw -q -r 110 -o "$PREVIEW/$name-mupdf.png" "$pdf" 1
  gs -q -dSAFER -dBATCH -dNOPAUSE -sDEVICE=png16m -r110 -sOutputFile="$PREVIEW/$name-ghostscript.png" "$pdf"
  echo
done

echo "previews: $PREVIEW"
ls "$PREVIEW"
exit $status
