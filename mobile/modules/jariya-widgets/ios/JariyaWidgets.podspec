Pod::Spec.new do |s|
  s.name           = 'JariyaWidgets'
  s.version        = '1.0.0'
  s.summary        = 'Hands the home-screen widgets what to draw'
  s.description    = 'Saves the coming days, already worded by the app, in the App Group and asks WidgetKit to redraw.'
  s.license        = 'UNLICENSED'
  s.author         = 'Jariya'
  s.homepage       = 'https://example.invalid/jariya'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'WidgetKit'

  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '*.swift'
end
