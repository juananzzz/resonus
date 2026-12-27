#!/bin/sh
# Puts the site together in the folder given: the page, plus the images and the
# font the repo already has, so there is one copy of each.
set -eu
cd "$(dirname "$0")/.."
out=${1:?usage: website/build.sh <folder>}
mkdir -p "$out/img" "$out/fonts"
cp website/index.html website/style.css "$out/"
for shot in dark-home dark-player dark-album artist dark-library queue wrapped appearance; do
  cp "assets/screenshots/framed/$shot.webp" "$out/img/"
done
cp assets/images/icon-transparent.png "$out/img/icon.png"
cp assets/wrapped/Geist-700.ttf assets/wrapped/Geist-OFL.txt "$out/fonts/"
