#!/usr/bin/env bash
# Run on the target OS and architecture after cargo build --release.
set -euo pipefail
cd "$(dirname "$0")"
os=$1
arch=$2
version=${VOCANOMI_VERSION:?}
[[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
name="VocaNomi-$os-$arch-$version"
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
    phase="Prepare app bundle"
    trap 'echo "::error file=native/package.sh,line=$LINENO::mac-$arch / $phase failed: $BASH_COMMAND"' ERR
    work=$(mktemp -d "${TMPDIR:-/tmp}/vocanomi.XXXXXXXX")
    trap 'rm -rf -- "$work"' EXIT
    stage="$work/volume"
    app="$stage/VocaNomi.app"
    mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
    case "$arch" in
      x64) binary=target/release/vocanomi; cpu=x86_64 ;;
      arm64) binary=target/aarch64-apple-darwin/release/vocanomi; cpu=arm64 ;;
      *) exit 1 ;;
    esac
    lipo "$binary" -verify_arch "$cpu"
    install -m 755 "$binary" "$app/Contents/MacOS/VocaNomi"
    phase="Create app icon"
    # Modern macOS reads PNG-backed ICNS chunks directly, including Retina sizes.
    node - "$app/Contents/Resources/Icon.icns" <<'NODE'
const fs = require('node:fs');
const png = fs.readFileSync('../app-icon-512.png');
if (png.readUInt32BE(16)!==512 || png.readUInt32BE(20)!==512) throw Error('Expected 512px icon');
function chunk(type, data) {
  const header = Buffer.alloc(8);
  header.write(type);
  header.writeUInt32BE(8 + data.length, 4);
  return Buffer.concat([header, data]);
}
fs.writeFileSync(process.argv[2], chunk('icns', Buffer.concat([chunk('ic09', png), chunk('ic14', png)])));
NODE
    phase="Validate Info.plist"
    cat > "$app/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleDisplayName</key><string>VocaNomi</string>
<key>CFBundleName</key><string>VocaNomi</string>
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
    phase="Sign app"
    xattr -cr "$app"
    codesign --force --sign - --timestamp=none "$app"
    codesign --verify --strict --verbose=2 "$app"
    ln -s /Applications "$stage/Applications"
    make_image() {
      local name="$1"
      phase="Create disk image"
      dmg="$work/$name.dmg"
      for attempt in 1 2 3; do
        if hdiutil create -fs HFS+ -volname 'VocaNomi' -srcfolder "$stage" -ov -format UDZO "$dmg"; then
          break
        fi
        if [ "$attempt" = 3 ]; then
          echo "::error::mac-$arch / hdiutil create failed after three attempts"
          exit 1
        fi
        sleep "$((attempt*3))"
      done
      phase="Verify disk image"
      hdiutil verify "$dmg"
      mv "$dmg" "dist/$name.dmg"
    }
    make_image "$name"
    # Old macOS updaters look for this exact bundle path inside the image.
    if [[ ${VN_BRIDGE:-false} == true ]]; then
      mv "$app" "$stage/VocaNomi Native.app"
      make_image "VocaNomi-Native-$version-$os-$arch"
    fi
    ;;
  *) exit 1 ;;
esac
test -s dist/"$name".*
