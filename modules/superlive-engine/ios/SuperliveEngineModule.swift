import AVFoundation
import ExpoModulesCore

// Expo Modules DSL: `definition()` describes what JS can call.
// `Function` runs synchronously on the JS thread; `AsyncFunction` returns a Promise.
// The real work happens in StreamEngine (main actor) and HaishinKit's actors.
public class SuperliveEngineModule: Module {
  public func definition() -> ModuleDefinition {
    // JS loads this with requireNativeModule('SuperliveEngine').
    Name("SuperliveEngine")

    Events("onStreamStatus", "onStreamStats", "onDeviceStatus", "onPreviewStatus", "onAudioLevel")

    OnCreate {
      let module = self
      Task { @MainActor in
        StreamEngine.shared.emit = { name, body in
          module.sendEvent(name, body.mapValues { $0 as Any? })
        }
      }
    }

    Function("hello") {
      return "hello from Swift + HaishinKit 2.3"
    }

    AsyncFunction("ping") { () -> String in
      self.sendEvent("onStreamStatus", ["status": "idle", "message": "pong from Swift"])
      return "pong"
    }

    AsyncFunction("startPreview") { (config: VideoConfigRecord) async throws in
      try await StreamEngine.shared.startPreview(config)
    }

    AsyncFunction("stopPreview") { () async in
      await StreamEngine.shared.stopPreview()
    }

    AsyncFunction("restartPreview") { () async throws in
      try await StreamEngine.shared.restartPreview()
    }

    AsyncFunction("startStream") { (url: String, key: String) async throws in
      try await StreamEngine.shared.startStream(url: url, key: key)
    }

    AsyncFunction("stopStream") { () async in
      await StreamEngine.shared.stopStream()
    }

    AsyncFunction("switchCamera") { () async throws in
      try await StreamEngine.shared.switchCamera()
    }

    Function("setMicMuted") { (muted: Bool) in
      Task { @MainActor in await StreamEngine.shared.setMicMuted(muted) }
    }

    Function("setZoom") { (level: Double) in
      Task { @MainActor in await StreamEngine.shared.setZoom(level) }
    }

    Function("setFocusPoint") { (x: Double, y: Double) in
      Task { @MainActor in await StreamEngine.shared.setFocusPoint(x: x, y: y) }
    }

    // The first-launch intro asks up front; iOS shows each prompt only once, then just answers.
    AsyncFunction("requestPermissions") { () async -> [String: Bool] in
      let camera = await AVCaptureDevice.requestAccess(for: .video)
      let microphone = await AVCaptureDevice.requestAccess(for: .audio)
      return ["camera": camera, "microphone": microphone]
    }

    Function("setTorch") { (on: Bool) in
      Task { @MainActor in await StreamEngine.shared.setTorch(on) }
    }

    Function("setBitrate") { (kbps: Int) in
      Task { @MainActor in await StreamEngine.shared.setBitrate(kbps) }
    }

    Function("setOverlayLayers") { (layers: [OverlayLayerRecord]) in
      // Decode PNGs now, on the JS thread: JS deletes the previous capture files right after.
      let data = layers.map { layer in
        OverlayLayerData(
          id: layer.id,
          // An engine-drawn board needs no picture.
          image: layer.board == nil ? OverlayImageLoader.load(layer.uri) : nil,
          x: CGFloat(layer.x), y: CGFloat(layer.y), w: CGFloat(layer.w), h: CGFloat(layer.h),
          visible: layer.visible,
          zIndex: layer.zIndex,
          scrollSpeed: layer.scroll.map { CGFloat($0.speed) },
          board: layer.board?.data
        )
      }
      Task { @MainActor in StreamEngine.shared.setOverlayLayers(data) }
    }

    Function("updateOverlayImage") { (id: String, uri: String) in
      let image = OverlayImageLoader.load(uri)
      Task { @MainActor in StreamEngine.shared.updateOverlayImage(id: id, image: image) }
    }

    Function("updateOverlayBoard") { (id: String, board: BoardRecord) in
      let state = board.data
      Task { @MainActor in StreamEngine.shared.updateOverlayBoard(id: id, state: state) }
    }

    AsyncFunction("renderBoardImage") { (id: String, board: BoardRecord, width: Double) throws -> String in
      try BoardImageFiles.render(id: id, state: board.data, width: CGFloat(width))
    }

    View(EnginePreviewView.self) {}
  }
}
