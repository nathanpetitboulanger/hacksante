#!/usr/bin/env bash
# Dev helper: regenerates the PWA icons (src/assets/icons/*.png) from the two SVG sources
# next to them (brand mark; maskable = full bleed with the marks in the 80 % safe zone).
# Needs rsvg-convert (librsvg). Usage: app/frontend/scripts/make-pwa-icons.sh
set -euo pipefail
dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/../src/assets/icons" && pwd)"
for s in 192 512; do
  rsvg-convert -w "$s" -h "$s" "$dir/icon-source.svg" -o "$dir/icon-$s.png"
  rsvg-convert -w "$s" -h "$s" "$dir/icon-maskable-source.svg" -o "$dir/icon-maskable-$s.png"
done
# iOS rounds the corners itself and shows transparency as black: use the full-bleed version.
rsvg-convert -w 180 -h 180 "$dir/icon-maskable-source.svg" -o "$dir/apple-touch-icon.png"
ls -1 "$dir"
