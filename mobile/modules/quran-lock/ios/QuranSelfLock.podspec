Pod::Spec.new do |s|
  s.name           = 'QuranSelfLock'
  s.version        = '1.0.0'
  s.summary        = 'Quran Lock on a Learner’s own iPhone (Screen Time)'
  s.description    = 'Blocks chosen apps from the Lock Start Time until the Daily Portion is read, using FamilyControls, ManagedSettings and DeviceActivity.'
  s.license        = 'UNLICENSED'
  s.author         = 'Jariya'
  s.homepage       = 'https://example.invalid/jariya'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'FamilyControls', 'ManagedSettings', 'DeviceActivity', 'SwiftUI'

  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '*.swift', 'Shared/*.swift'
end
