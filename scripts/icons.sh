#!/bin/sh
# Regenerates the PNG icons from the SVG sources. Needs rsvg-convert (librsvg).
# system-128.png, the extension's large icon, is instead a copy of the padded
# store icon that marketing/chrome-web-store/generate.mjs renders.
set -eu
cd "$(dirname "$0")/../public/icons"
for mode in light dark system; do
  for size in 16 32 48 128; do
    rsvg-convert -w "$size" -h "$size" "$mode.svg" -o "$mode-$size.png"
  done
done
cp ../../marketing/chrome-web-store/assets/store-icon-128.png system-128.png
