#!/bin/sh
# Turns the drawn PNGs into the app's pictures: export.sh IN_DIR OUT_DIR SIZE
# The faint outer haze of the shadow is dropped and the rest fades out before the edge, so no picture
# sits in a grey square.
set -e
for f in "$1"/*.png; do
  n=$(basename "$f" .png)
  s=$(magick identify -format %w "$f"); i=$((s * 4 / 100)); e=$((s - i - 1))
  magick "$f" -channel A -level 22%,96% +channel \( -size "${s}x${s}" xc:black -fill white -draw "rectangle $i,$i $e,$e" -blur "0x$((s / 60 + 1))" \) \
    \( -clone 0 -alpha extract -clone 1 -compose multiply -composite \) -delete 1 \
    -alpha off -compose copy_opacity -composite -resize "$3x$3" -modulate 100,112 \
    -define webp:method=6 -define webp:alpha-quality=90 -quality 86 "$2/$n.webp"
done
