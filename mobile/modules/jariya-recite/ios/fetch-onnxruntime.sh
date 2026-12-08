#!/usr/bin/env bash
# Fetches ONNX Runtime for iOS into ./vendor (gitignored) from Microsoft's own NuGet package, pinned by sha256.
#
# Why NuGet: the CocoaPods pods (onnxruntime-c / onnxruntime-objc) download from download.onnxruntime.ai, which has
# been broken since the azureedge.net CDN was retired (wrong certificate, 404). The NuGet package
# Microsoft.ML.OnnxRuntime carries the same static onnxruntime.xcframework (C API) in runtimes/ios/native.
#
# Run by JariyaRecite.podspec on every `pod install` (EAS "Install pods", `npx expo run:ios`), so only native iOS
# builds pay for the download: never `npm install`, Android, JS-only work or `eas update`. Idempotent: once vendor/
# holds this exact version it exits at once. Any failure (network, hash mismatch, bad archive) exits non-zero and
# pod install stops.
set -euo pipefail

VERSION="1.30.0"
SHA256="30df119bd9164eaa187666d93147448fdd4a9a1a3caf83f1505daf7af2d1c5d2"
URL="https://api.nuget.org/v3-flatcontainer/microsoft.ml.onnxruntime/${VERSION}/microsoft.ml.onnxruntime.${VERSION}.nupkg"

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
vendor="$here/vendor"
partial="$vendor.partial"  # the new vendor/ is built here, then swapped in
stamp="$vendor/onnxruntime.stamp"
want="onnxruntime ${VERSION} ${SHA256}"
header="onnxruntime.xcframework/ios-arm64/onnxruntime.framework/Headers/onnxruntime_c_api.h"

if [[ -f "$stamp" && "$(cat "$stamp")" == "$want" && -f "$vendor/$header" ]]; then
  exit 0
fi

echo "[JariyaRecite] fetching ONNX Runtime ${VERSION} for iOS from NuGet (about 157 MB)"
tmp="$(mktemp -d "${TMPDIR:-/tmp}/jariya-onnxruntime.XXXXXX")"
# On any exit, including a failure half-way through unpacking: no download and no half-made framework is left.
trap 'rm -rf "$tmp" "$partial"' EXIT

curl -fsSL --proto '=https' --tlsv1.2 --retry 3 --retry-delay 5 -o "$tmp/ort.nupkg" "$URL"

if command -v shasum >/dev/null 2>&1; then
  actual="$(shasum -a 256 "$tmp/ort.nupkg" | awk '{print $1}')"
else
  actual="$(sha256sum "$tmp/ort.nupkg" | awk '{print $1}')"
fi
if [[ "$actual" != "$SHA256" ]]; then
  echo "[JariyaRecite] error: Microsoft.ML.OnnxRuntime ${VERSION} sha256 is ${actual}, expected ${SHA256}" >&2
  exit 1
fi

unzip -q "$tmp/ort.nupkg" runtimes/ios/native/onnxruntime.xcframework.zip LICENSE ThirdPartyNotices.txt -d "$tmp/pkg"

# Build the new vendor/ beside the old one, then swap, so an interrupted fetch never leaves a half-made framework.
rm -rf "$partial"
mkdir -p "$partial"
unzip -q "$tmp/pkg/runtimes/ios/native/onnxruntime.xcframework.zip" -d "$partial"
cp "$tmp/pkg/LICENSE" "$partial/onnxruntime-LICENSE.txt"
cp "$tmp/pkg/ThirdPartyNotices.txt" "$partial/onnxruntime-ThirdPartyNotices.txt"
for slice in ios-arm64 ios-arm64_x86_64-simulator; do
  if [[ ! -f "$partial/onnxruntime.xcframework/$slice/onnxruntime.framework/onnxruntime" ]]; then
    echo "[JariyaRecite] error: the ${VERSION} xcframework has no ${slice} slice" >&2
    exit 1
  fi
done
echo "$want" > "$partial/onnxruntime.stamp"
rm -rf "$vendor"
mv "$partial" "$vendor"
echo "[JariyaRecite] ONNX Runtime ${VERSION} is in $vendor"
