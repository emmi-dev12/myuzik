#!/bin/bash
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
app="$root/dist/Myuzik.app"
rm -rf "$app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"

cp "$root/macos/Info.plist" "$app/Contents/Info.plist"
cp "$root/index.html" "$app/Contents/Resources/index.html"
cp -R "$root/css" "$root/js" "$root/data" "$app/Contents/Resources/"

iconset="$(mktemp -d)/AppIcon.iconset"
master="$(mktemp -d)/icon.png"
mkdir -p "$iconset"
swift "$root/macos/make-icon.swift" "$master"
for size in 16 32 128 256 512; do
  sips -z "$size" "$size" "$master" --out "$iconset/icon_${size}x${size}.png" >/dev/null
  double=$((size * 2))
  sips -z "$double" "$double" "$master" --out "$iconset/icon_${size}x${size}@2x.png" >/dev/null
done
iconutil -c icns "$iconset" -o "$app/Contents/Resources/AppIcon.icns"

swiftc -O -swift-version 5 \
  -framework Cocoa -framework WebKit -framework UniformTypeIdentifiers \
  -o "$app/Contents/MacOS/Myuzik" \
  "$root/macos/Sources/main.swift"

codesign --force --sign - "$app" >/dev/null
echo "$app"
