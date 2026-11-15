#!/usr/bin/env bash
# Renders a deck's source PDF (e.g. the study guide that cards cite as "Guide p.17") into
# one PNG per page: sources/<deck>/p017.png. The folder is git-ignored; deploy.sh uploads it
# to a private bucket and the API serves the pages to signed-in users only.
# Usage: scripts/render-source.sh <deck-id> <file.pdf>
set -euo pipefail
cd "$(dirname "$0")/.."
deck=${1:?Usage: scripts/render-source.sh <deck-id> <file.pdf>}
pdf=${2:?Usage: scripts/render-source.sh <deck-id> <file.pdf>}
out="sources/$deck"
rm -rf "$out" && mkdir -p "$out"
pdftoppm -q -r 150 -png "$pdf" "$out/p"
# pdftoppm pads page numbers to the width of the page count; always use 3 digits.
for f in "$out"/p-*.png; do
  n=${f##*/p-}; n=${n%.png}
  mv "$f" "$out/p$(printf '%03d' "$((10#$n))").png"
done
pages=$(ls "$out" | wc -l)
echo "Rendered $pages pages to $out/ ($(du -sh "$out" | cut -f1)). Set \"source\": { \"label\": \"…\", \"pages\": $pages } in the deck's deck.json."
