import AVFoundation
import Foundation
import HaishinKit
import RTMPHaishinKit
import UIKit
import VideoToolbox

/// The iOS streaming engine (HaishinKit 2.3).
///
/// Pipeline: camera (or test signal) → MediaMixer in *offscreen* mode, where HaishinKit's `Screen`
/// composites the camera and our overlay images on the GPU → H.264/AAC encoders → RTMP(S).
/// The preview view is just another output of the mixer, so it shows exactly what is encoded.
///
/// Lives on the main actor (UI work, idle timer); HaishinKit's own actors are awaited.
@MainActor
final class StreamEngine {
  static let shared = StreamEngine()

  enum EngineError: LocalizedError {
    case alreadyStreaming
    case invalidURL(String)
    case notPreviewing

    var errorDescription: String? {
      switch self {
      case .alreadyStreaming: return "Already streaming"
      case .invalidURL(let url): return "Invalid RTMP URL: \(url)"
      case .notPreviewing: return "Start the preview first"
      }
    }
  }

  /// Sends a JS event ("onStreamStatus" / "onStreamStats"). Set by the module.
  var emit: ((String, [String: Any]) -> Void)?

  private let mixer = MediaMixer()
  private let compositor: OverlayCompositor
  private var config: VideoConfigRecord?
  private var isRunning = false
  private var cameraPosition: AVCaptureDevice.Position = .back
  private var isMuted = false
  private var videoSettings = VideoCodecSettings()
  private weak var previewView: EnginePreviewView?

  private var connection: RTMPConnection?
  private var stream: RTMPStream?
  private var streamStartedAt: Date?
  private var isStopping = false
  private var statsTask: Task<Void, Never>?
  private var statusTask: Task<Void, Never>?

  private init() {
    compositor = OverlayCompositor()
    Task { @ScreenActor [mixer, compositor] in
      compositor.attach(to: mixer.screen)
    }
  }

  // MARK: Preview

  func attach(previewView view: EnginePreviewView) async {
    if let old = previewView, old !== view {
      await mixer.removeOutput(old.hkView)
    }
    previewView = view
    await mixer.addOutput(view.hkView)
  }

  func detach(previewView view: EnginePreviewView) async {
    guard previewView === view else { return }
    await mixer.removeOutput(view.hkView)
    previewView = nil
  }

  func startPreview(_ newConfig: VideoConfigRecord) async throws {
    let previous = config
    config = newConfig
    let size = CGSize(width: newConfig.width, height: newConfig.height)

    if !isRunning {
      // Ask up front so the first frame does not wait on the system prompt. If denied, HaishinKit
      // simply gets no camera frames; the test signal still works.
      _ = await AVCaptureDevice.requestAccess(for: .video)
      _ = await AVCaptureDevice.requestAccess(for: .audio)
      configureAudioSession()
      // Offscreen mode: HaishinKit composites camera + screen objects into each frame.
      var settings = await mixer.videoMixerSettings
      settings.mode = .offscreen
      await mixer.setVideoMixerSettings(settings)
    }

    try await mixer.setFrameRate(Float64(newConfig.fps))
    await mixer.setSessionPreset(min(newConfig.width, newConfig.height) >= 1080 ? .hd1920x1080 : .hd1280x720)
    await mixer.setVideoOrientation(newConfig.orientation == "portrait" ? .portrait : .landscapeRight)

    let useCamera = newConfig.source == "camera"
    if !isRunning || previous?.source != newConfig.source {
      if useCamera {
        try await attachCamera()
      } else {
        try await mixer.attachVideo(nil, track: 0)
      }
    }
    if !isRunning {
      try await mixer.attachAudio(AVCaptureDevice.default(for: .audio))
    }
    await Task { @ScreenActor [mixer, compositor] in
      compositor.setFrameSize(size, screen: mixer.screen)
      compositor.setTestSignal(!useCamera, screen: mixer.screen)
    }.value

    videoSettings = makeVideoSettings(newConfig)
    if let stream {
      try? await stream.setVideoSettings(videoSettings)
    }

    if !isRunning {
      await mixer.startRunning()
      isRunning = true
    }
  }

  func stopPreview() async {
    // The camera keeps running while a stream is live (Home screen calls this on focus).
    guard isRunning, stream == nil else { return }
    await mixer.stopRunning()
    try? await mixer.attachVideo(nil, track: 0)
    try? await mixer.attachAudio(nil)
    isRunning = false
  }

  // MARK: Streaming

  func startStream(url: String, key: String) async throws {
    guard stream == nil else { throw EngineError.alreadyStreaming }
    guard isRunning else { throw EngineError.notPreviewing }
    guard let scheme = URL(string: url)?.scheme?.lowercased(), RTMPConnection.supportedProtocols.contains(scheme) else {
      sendStatus("failed", "Invalid RTMP URL: \(url)")
      throw EngineError.invalidURL(url)
    }

    sendStatus("connecting", url)
    let connection = RTMPConnection()
    let stream = RTMPStream(connection: connection)
    self.connection = connection
    self.stream = stream
    isStopping = false

    do {
      try await stream.setVideoSettings(videoSettings)
      // AAC 128 kbps; sampleRate 0 = follow the microphone (44.1 or 48 kHz).
      try await stream.setAudioSettings(AudioCodecSettings(bitRate: 128_000))
      await mixer.addOutput(stream)
      _ = try await connection.connect(url)
      _ = try await stream.publish(key)
    } catch {
      await teardownStream()
      let message = describe(error)
      sendStatus("failed", message)
      throw NSError(domain: "SuperliveEngine", code: 1, userInfo: [NSLocalizedDescriptionKey: message])
    }

    streamStartedAt = Date()
    UIApplication.shared.isIdleTimerDisabled = true  // keep the screen awake while live
    sendStatus("live", nil)
    observe(connection: connection)
    startStats()
  }

  func stopStream() async {
    guard stream != nil else {
      sendStatus("stopped", nil)
      return
    }
    isStopping = true
    await teardownStream()
    sendStatus("stopped", nil)
  }

  // MARK: Controls

  func switchCamera() async throws {
    cameraPosition = cameraPosition == .back ? .front : .back
    guard config?.source == "camera" else { return }
    try await attachCamera()
  }

  func setMicMuted(_ muted: Bool) async {
    isMuted = muted
    var settings = await mixer.audioMixerSettings
    settings.isMuted = muted
    await mixer.setAudioMixerSettings(settings)
  }

  func setZoom(_ level: Double) async {
    try? await mixer.configuration(video: 0) { unit in
      guard let device = unit.device else { return }
      try device.lockForConfiguration()
      device.videoZoomFactor = max(1, min(CGFloat(level), device.activeFormat.videoMaxZoomFactor))
      device.unlockForConfiguration()
    }
  }

  func setBitrate(_ kbps: Int) async {
    videoSettings.bitRate = kbps * 1000
    if let stream {
      try? await stream.setVideoSettings(videoSettings)
    }
  }

  func setOverlayLayers(_ layers: [OverlayLayerData]) {
    Task { @ScreenActor [mixer, compositor] in
      compositor.apply(layers, screen: mixer.screen)
    }
  }

  func updateOverlayImage(id: String, image: CIImage?) {
    Task { @ScreenActor [mixer, compositor] in
      compositor.updateImage(id: id, image: image, screen: mixer.screen)
    }
  }

  // MARK: Private

  private func attachCamera() async throws {
    let position = cameraPosition
    let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: position)
    try await mixer.attachVideo(device, track: 0) { unit in
      unit.isVideoMirrored = position == .front
    }
    // Re-apply orientation to the newly attached device.
    if let config {
      await mixer.setVideoOrientation(config.orientation == "portrait" ? .portrait : .landscapeRight)
    }
  }

  private func makeVideoSettings(_ config: VideoConfigRecord) -> VideoCodecSettings {
    VideoCodecSettings(
      videoSize: CGSize(width: config.width, height: config.height),
      bitRate: config.bitrateKbps * 1000,
      profileLevel: kVTProfileLevel_H264_Main_AutoLevel as String,
      maxKeyFrameIntervalDuration: 2,  // YouTube/Facebook want a keyframe every 2 s
      expectedFrameRate: Double(config.fps)
    )
  }

  /// AVAudioSession as HaishinKit's README recommends for capture + playback.
  private func configureAudioSession() {
    let session = AVAudioSession.sharedInstance()
    do {
      try session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetooth])
      try session.setActive(true)
    } catch {
      sendStatus("idle", "Audio session error: \(error.localizedDescription)")
    }
  }

  private func observe(connection: RTMPConnection) {
    statusTask?.cancel()
    statusTask = Task { [weak self] in
      for await status in await connection.status {
        guard let self else { return }
        let closed = status.code == RTMPConnection.Code.connectClosed.rawValue
          || status.code == RTMPConnection.Code.connectFailed.rawValue
          || status.code == RTMPConnection.Code.connectIdleTimeOut.rawValue
        if closed && !self.isStopping {
          // M4 adds automatic reconnect; for now report the drop.
          await self.teardownStream()
          self.sendStatus("failed", "Connection lost (\(status.code))")
          return
        }
      }
    }
  }

  private func startStats() {
    statsTask?.cancel()
    statsTask = Task { [weak self] in
      while !Task.isCancelled {
        try? await Task.sleep(nanoseconds: 1_000_000_000)
        guard let self, let stream = self.stream else { return }
        let info = await stream.info
        let fps = await self.mixer.frameRate
        let duration = self.streamStartedAt.map { Int(Date().timeIntervalSince($0)) } ?? 0
        self.emit?("onStreamStats", [
          "bitrateKbps": info.currentBytesPerSecond * 8 / 1000,
          "fps": Int(fps),
          "droppedFrames": 0,
          "durationSec": duration,
        ])
      }
    }
  }

  private func teardownStream() async {
    statsTask?.cancel()
    statusTask?.cancel()
    statsTask = nil
    statusTask = nil
    if let stream {
      _ = try? await stream.close()
      await mixer.removeOutput(stream)
    }
    if let connection {
      try? await connection.close()
    }
    stream = nil
    connection = nil
    streamStartedAt = nil
    UIApplication.shared.isIdleTimerDisabled = false
  }

  private func sendStatus(_ status: String, _ message: String?) {
    var body: [String: Any] = ["status": status]
    if let message { body["message"] = message }
    emit?("onStreamStatus", body)
  }

  private func describe(_ error: Error) -> String {
    if let e = error as? RTMPConnection.Error {
      switch e {
      case .requestFailed(let response): return "Server refused the connection (\(response.status?.code ?? "unknown"))"
      case .connectionTimedOut: return "Connection timed out"
      case .socketErrorOccurred(let underlying): return "Network error: \(underlying?.localizedDescription ?? "socket")"
      default: return "RTMP error: \(e)"
      }
    }
    if let e = error as? RTMPStream.Error {
      return "Publish failed: \(e)"
    }
    return error.localizedDescription
  }
}
