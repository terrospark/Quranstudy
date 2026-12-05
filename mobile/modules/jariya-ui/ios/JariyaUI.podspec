Pod::Spec.new do |s|
  s.name           = 'JariyaUI'
  s.version        = '1.0.0'
  s.summary        = 'Jariya custom SwiftUI views hosted by @expo/ui'
  s.description    = 'The 30-juz khatmah ring and other custom SwiftUI views for Jariya.'
  s.license        = 'UNLICENSED'
  s.author         = 'Jariya'
  s.homepage       = 'https://example.invalid/jariya'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.dependency 'ExpoUI'
  s.frameworks = 'Speech'

  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.swift'
end
