#!/bin/sh
# Regenerates the PNG icons from the SVG sources. Needs rsvg-convert (librsvg).
set -eu
cd "$(dirname "$0")/../public/icons"
for mode in light dark system; do
  for size in 16 32 48 128; do
    rsvg-convert -w "$size" -h "$size" "$mode.svg" -o "$mode-$size.png"
  done
done
