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
  s.dependency 'onnxruntime-objc', '1.30.0'
  s.frameworks = 'AVFoundation'

  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.swift'
  # The model, its symbols, mel filters, licence/notice and the per-surah reference files.
  s.resource_bundles = { 'JariyaRecite' => ['Resources/**/*'] }
end
