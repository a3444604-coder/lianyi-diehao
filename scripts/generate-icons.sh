#!/usr/bin/env bash
# Generate all app icons from src-tauri/icons/icon-source.b64.txt (macOS sips/iconutil).
# Repo only carries the b64 source; binary icons are generated in CI.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p src-tauri/icons/ios src-tauri/icons/android browser-extension/icons
base64 -D -i src-tauri/icons/icon-source.b64.txt -o /tmp/icon512.png
# macOS/desktop icon: rounded rect with transparent margin (no white frame)
base64 -D -i src-tauri/icons/icon-mac.b64.txt -o /tmp/icon-mac.png
# desktop pngs
for spec in "32 32x32.png" "64 64x64.png" "128 128x128.png" "256 128x128@2x.png" "512 icon.png"; do
  set -- $spec; sips -z "$1" "$1" /tmp/icon-mac.png --out "src-tauri/icons/$2" >/dev/null
done
# macOS icns
rm -rf /tmp/icon.iconset && mkdir -p /tmp/icon.iconset
for sz in 16 32 128 256 512; do
  sips -z $sz $sz /tmp/icon-mac.png --out /tmp/icon.iconset/icon_${sz}x${sz}.png >/dev/null
  sips -z $((sz*2)) $((sz*2)) /tmp/icon-mac.png --out /tmp/icon.iconset/icon_${sz}x${sz}@2x.png >/dev/null
done
iconutil -c icns /tmp/icon.iconset -o src-tauri/icons/icon.icns
# browser extension icons
cp src-tauri/icons/32x32.png browser-extension/icons/32.png
cp src-tauri/icons/64x64.png browser-extension/icons/64.png
cp src-tauri/icons/128x128.png browser-extension/icons/128.png
# iOS AppIcon set (tauri ios init naming)
for spec in "20 AppIcon-20x20@1x.png" "40 AppIcon-20x20@2x.png" "40 AppIcon-20x20@2x-1.png" "60 AppIcon-20x20@3x.png" \
  "29 AppIcon-29x29@1x.png" "58 AppIcon-29x29@2x.png" "58 AppIcon-29x29@2x-1.png" "87 AppIcon-29x29@3x.png" \
  "40 AppIcon-40x40@1x.png" "80 AppIcon-40x40@2x.png" "80 AppIcon-40x40@2x-1.png" "120 AppIcon-40x40@3x.png" \
  "120 AppIcon-60x60@2x.png" "180 AppIcon-60x60@3x.png" "76 AppIcon-76x76@1x.png" "152 AppIcon-76x76@2x.png" \
  "167 AppIcon-83.5x83.5@2x.png" "1024 AppIcon-512@2x.png"; do
  set -- $spec; sips -z "$1" "$1" /tmp/icon512.png --out "src-tauri/icons/ios/$2" >/dev/null
done
# Android mipmaps
for spec in "48 mdpi" "72 hdpi" "96 xhdpi" "144 xxhdpi" "192 xxxhdpi"; do
  set -- $spec
  mkdir -p "src-tauri/icons/android/mipmap-$2"
  for name in ic_launcher.png ic_launcher_round.png ic_launcher_foreground.png; do
    sips -z "$1" "$1" /tmp/icon512.png --out "src-tauri/icons/android/mipmap-$2/$name" >/dev/null
  done
done
mkdir -p src-tauri/icons/android/mipmap-anydpi-v26 src-tauri/icons/android/values
cat > src-tauri/icons/android/mipmap-anydpi-v26/ic_launcher.xml <<'XML'
<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
  <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
  <background android:drawable="@color/ic_launcher_background"/>
</adaptive-icon>
XML
cat > src-tauri/icons/android/values/ic_launcher_background.xml <<'XML'
<?xml version="1.0" encoding="utf-8"?>
<resources>
  <color name="ic_launcher_background">#1556E8</color>
</resources>
XML
ls src-tauri/icons/ src-tauri/icons/android/
