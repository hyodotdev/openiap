# CocoaPods Trunk is read-only, so this plugin installs only as a Swift package.
raise <<~MESSAGE
  flutter_inapp_purchase installs with Swift Package Manager, not CocoaPods.
  Use Flutter 3.44 or newer, remove `enable-swift-package-manager: false` from
  pubspec.yaml, and run `flutter config --enable-swift-package-manager`.
  `flutter build macos-framework` still uses CocoaPods: an add-to-app host builds
  with `flutter build swift-package --platform macos` instead.
  flutter_inapp_purchase 11.6.0 is the last version that installs with CocoaPods.
MESSAGE
