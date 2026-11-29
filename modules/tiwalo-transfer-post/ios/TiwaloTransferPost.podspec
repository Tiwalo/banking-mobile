Pod::Spec.new do |s|
  s.name = 'TiwaloTransferPost'
  s.version = '1.0.0'
  s.summary = 'Tiwalo internal transfer command transport'
  s.license = { :type => 'Proprietary' }
  s.author = 'Tiwalo'
  s.homepage = 'https://github.com/Tiwalo/banking-mobile'
  s.source = { :git => 'https://github.com/Tiwalo/banking-mobile.git' }
  s.platforms = { :ios => '16.4' }
  s.source_files = '**/*.swift'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
