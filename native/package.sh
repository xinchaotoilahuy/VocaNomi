#!/usr/bin/env bash
# Run on the target OS and architecture after cargo build --release.
set -euo pipefail
cd "$(dirname "$0")"
os=$1
arch=$2
version=${VOCANOMI_VERSION:?}
[[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
name="VocaNomi-Native-$version-$os-$arch"
mkdir -p dist
case "$os" in
  win)
    cp target/release/vocanomi.exe "dist/$name.exe"
    ;;
  linux)
    mkdir -p stage
    cp target/release/vocanomi stage/VocaNomi
    cp ../app-icon-512.png stage/VocaNomi.png
    tar -czf "dist/$name.tar.gz" -C stage VocaNomi VocaNomi.png
    ;;
  mac)
    app="stage/VocaNomi Native.app"
    mkdir -p "$app/Contents/"{MacOS,Resources} Icon.iconset
    cp target/release/vocanomi "$app/Contents/MacOS/VocaNomi"
    for size in 16 32 128 256 512; do
      sips -z "$size" "$size" ../app-icon-512.png --out "Icon.iconset/icon_${size}x${size}.png" >/dev/null
      double=$((size*2))
      sips -z "$double" "$double" ../app-icon-512.png --out "Icon.iconset/icon_${size}x${size}@2x.png" >/dev/null
    done
    iconutil -c icns Icon.iconset -o "$app/Contents/Resources/Icon.icns"
    cat > "$app/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleName</key><string>VocaNomi Native</string>
<key>CFBundleIdentifier</key><string>com.vocanomi.native</string>
<key>CFBundleExecutable</key><string>VocaNomi</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleIconFile</key><string>Icon</string>
<key>CFBundleVersion</key><string>$version</string>
<key>CFBundleShortVersionString</key><string>$version</string>
<key>NSMicrophoneUsageDescription</key><string>VocaNomi cần micro để luyện phát âm.</string>
<key>NSHighResolutionCapable</key><true/>
</dict></plist>
PLIST
    plutil -lint "$app/Contents/Info.plist"
    codesign --force --sign - "$app"
    codesign --verify --strict "$app"
    ln -s /Applications stage/Applications
    hdiutil create -volname 'VocaNomi Native' -srcfolder stage -ov -format UDZO "dist/$name.dmg"
    hdiutil verify "dist/$name.dmg"
    ;;
  *) exit 1 ;;
esac
test -s dist/"$name".*
