import ExpoModulesCore
import HaishinKit
import UIKit

/// `<EnginePreview />` on iOS: hosts HaishinKit's Metal view, which is an output of the
/// MediaMixer and therefore shows the composited frame (camera + overlays) that is encoded.
final class EnginePreviewView: ExpoView {
  let hkView: MTHKView

  required init(appContext: AppContext? = nil) {
    hkView = MTHKView(frame: .zero)
    super.init(appContext: appContext)
    clipsToBounds = true
    backgroundColor = .black
    hkView.videoGravity = .resizeAspect
    hkView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    addSubview(hkView)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    hkView.frame = bounds
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    // Attach while on screen, detach when removed (e.g. navigating Go Live → Live Control).
    Task { @MainActor in
      if window != nil {
        await StreamEngine.shared.attach(previewView: self)
      } else {
        await StreamEngine.shared.detach(previewView: self)
      }
    }
  }
}
