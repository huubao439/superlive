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

  # HaishinKit 2.3.x ships only as a Swift package (no CocoaPods release since 2.0.9).
  # React Native's `spm_dependency` helper (defined by react_native_pods.rb, which the Podfile
  # loads) records it here; `react_native_post_install` then adds the package to the Pods project
  # and links the products to this pod's target.
  if defined?(spm_dependency)
    spm_dependency(s,
      url: 'https://github.com/HaishinKit/HaishinKit.swift.git',
      requirement: { kind: 'upToNextMinorVersion', minimumVersion: '2.3.3' },
      products: ['HaishinKit', 'RTMPHaishinKit']
    )
  else
    raise 'SuperliveEngine needs React Native >= 0.75 for spm_dependency (HaishinKit is SPM-only).'
  end

  # Swift/Objective-C compatibility
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"

  # OTSV scoreboard logo and GOAL sprite sheets (OtsvBoard.swift loads them from this bundle).
  s.resource_bundles = { 'SuperliveOTSV' => ['OTSV/*.{png,jpg}'] }
end
