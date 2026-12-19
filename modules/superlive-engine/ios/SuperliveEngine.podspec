Pod::Spec.new do |s|
  s.name           = 'SuperliveEngine'
  s.version        = '0.1.0'
  s.summary        = 'SuperLive streaming engine (HaishinKit)'
  s.description    = 'Camera -> overlays -> H.264/AAC -> RTMP(S) engine for SuperLive.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  # HaishinKit 2.3.x needs iOS 15+, so 15.1 (Expo's minimum here) is fine.
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  # M3: HaishinKit 2.3.x ships only as a Swift package (no CocoaPods release since 2.0.9).
  # It will be added here via React Native's `spm_dependency` helper, and checked in CI first.

  # Swift/Objective-C compatibility
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
