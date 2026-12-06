# ONNX Runtime comes from Microsoft's NuGet package (Microsoft.ML.OnnxRuntime 1.30.0, sha256-pinned), not the
# onnxruntime-objc / onnxruntime-c pods: those download from download.onnxruntime.ai, which no longer serves them.
#
# The fetch runs here, while CocoaPods evaluates this podspec, because that is the one step every native iOS build
# goes through right before it needs the framework (EAS "Install pods", `npx expo run:ios`, `pod install`).
# CocoaPods' prepare_command would be the usual place, but it is not run for local (:path) pods. An EAS hook would
# not work either: eas-build-post-install runs after pod install on iOS, and pre-install runs before node_modules
# exist. npm install, Android, JS-only work and `eas update` never evaluate this file, so they never download it.
# The script is idempotent (it exits at once when vendor/ already holds this version) and fails hard on any error,
# including a hash mismatch.
fetch = File.join(__dir__, 'fetch-onnxruntime.sh')
unless system('bash', fetch)
  raise "JariyaRecite: #{fetch} failed: ONNX Runtime for iOS could not be fetched (see the output above)"
end

Pod::Spec.new do |s|
  s.name           = 'JariyaRecite'
  s.version        = '1.0.0'
  s.summary        = 'Jariya on-device recitation listener'
  s.description    = 'Microphone to a bundled CTC phoneme model (tajweed-v2 int8 ONNX); JS receives decoded symbols only.'
  s.license        = 'UNLICENSED'
  s.author         = 'Jariya'
  s.homepage       = 'https://example.invalid/jariya'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  # ONNX Runtime 1.30.0: a static xcframework (ios-arm64, ios-arm64_x86_64-simulator) with the C API only. The
  # linkage matches Microsoft's own onnxruntime-c podspec: C++ runtime, weak CoreML, and the system frameworks it uses.
  s.vendored_frameworks = 'vendor/onnxruntime.xcframework'
  s.weak_frameworks = 'CoreML'
  s.ios.frameworks = 'AVFoundation', 'CoreFoundation', 'Foundation', 'Network', 'Security', 'SystemConfiguration', 'UIKit'
  s.libraries = 'c++'
  s.preserve_paths = 'vendor/onnxruntime-LICENSE.txt', 'vendor/onnxruntime-ThirdPartyNotices.txt', 'fetch-onnxruntime.sh'

  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  # Swift, plus a small Objective-C wrapper over the ORT C API (Ort/). vendor/ holds the framework's own headers, which
  # are reached through the framework, not compiled as pod sources.
  s.source_files = '*.swift', 'Core/*.swift', 'Ort/*.{h,m}'
  s.public_header_files = 'Ort/JROrtSession.h'
  # The model, its symbols, mel filters, licence/notice and the per-surah reference files. 'Resources/*' copies the
  # reference/ folder as a folder; 'Resources/**/*' would also copy each of its files flat (every file twice).
  s.resource_bundles = { 'JariyaRecite' => ['Resources/*'] }
end
