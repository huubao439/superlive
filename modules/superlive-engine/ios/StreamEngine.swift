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
/// Reliability (M4), same policy as the web mock (src/policy.ts):
/// - A dropped connection is retried with backoff for 60 s while the camera keeps running.
/// - Adaptive bitrate follows HaishinKit's network monitor (AdaptiveBitRateStrategy).
/// - Leaving the app shows a "Be right back" card; iOS stops the camera in the background, so on
///   return the stream continues, or reconnects if the connection died meanwhile.
/// - Heat and battery are reported to JS as `onDeviceStatus`.
///
/// Lives on the main actor (UI work, notifications, idle timer); HaishinKit's actors are awaited.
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

  /// Sends a JS event ("onStreamStatus" / "onStreamStats" / "onDeviceStatus"). Set by the module.
  var emit: ((String, [String: Any]) -> Void)?

  /// Replaced by a new one each time the preview stops or has to be rebuilt; see `retireMixer`.
  private var mixer = MediaMixer()
  private let compositor: OverlayCompositor
  private var config: VideoConfigRecord?
  private var isRunning = false
  /// A start is under way; still true when the next one begins only if it hung.
  private var isStarting = false
  /// The camera could not be started again (e.g. another app holds it): the watchdog keeps trying.
  private var rebuildFailed = false
  /// The last queued start / stop / restart: they run one at a time, in order.
  private var previewQueue: Task<Void, Never>?
  private var micMuted = false
  private var zoom = 1.0
  private var cameraPosition: AVCaptureDevice.Position = .back
  private var torchOn = false
  private var videoSettings = VideoCodecSettings()
  /// The quality preset's bitrate; adaptive bitrate stays at or below it.
  private var maxKbps = 2500
  private weak var previewView: EnginePreviewView?

  // Current RTMP session (replaced on every reconnect).
  private var connection: RTMPConnection?
  private var stream: RTMPStream?
  private var strategy: AdaptiveBitRateStrategy?
  /// Where we publish; kept in memory only, for reconnecting.
  private var target: (url: String, key: String)?
  private var streamStartedAt: Date?
  private var isStopping = false
  private var statsTask: Task<Void, Never>?
  private var statusTask: Task<Void, Never>?
  private var reconnectTask: Task<Void, Never>?

  // Preview watchdog: notices when camera frames or finished frames stop and restarts the camera.
  private var outputFrames = FrameClock(track: UInt8.max)
  private var cameraFrames = FrameClock(track: 0)
  /// Microphone level for the mic button ("onAudioLevel").
  private let audioMeter = AudioMeter()
  private var watchdogTask: Task<Void, Never>?
  private var stallAttempts = 0
  private var isRecovering = false
  private var previewState = "ok"

  // App lifecycle.
  private var isInBackground = false
  private var backgroundTask: UIBackgroundTaskIdentifier = .invalid
  private var observers: [NSObjectProtocol] = []

  private init() {
    compositor = OverlayCompositor()
    Task { @ScreenActor [mixer, compositor] in
      compositor.attach(to: mixer.screen)
    }
    audioMeter.setOnLevel { level in
      Task { @MainActor in StreamEngine.shared.emit?("onAudioLevel", ["level": level]) }
    }
    Task { @MainActor in await self.connectOutputs() }
    observeLifecycle()
    observeDevice()
  }

  /// True from startStream until stopStream or a final failure (including while reconnecting).
  private var isStreamActive: Bool { target != nil }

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
    emitDeviceStatus()
    // Ask before queueing (the first launch may wait long on the prompts). If denied, HaishinKit
    // simply gets no camera frames; the test signal still works.
    _ = await AVCaptureDevice.requestAccess(for: .video)
    _ = await AVCaptureDevice.requestAccess(for: .audio)
    try await enqueue { try await self.startPreviewNow(newConfig) }
  }

  func stopPreview() async {
    try? await enqueue { await self.stopPreviewNow() }
  }

  /// Runs `work` after the previous start / stop / restart. Without this, Home's stop and the live
  /// screen's start could interleave and leave the camera off. A call that hangs is not waited for
  /// longer than 4 s.
  private func enqueue(_ work: @escaping @MainActor () async throws -> Void) async throws {
    let before = previewQueue
    let task = Task { @MainActor in
      if let before { _ = await Self.finishes(before, within: 4) }
      try await work()
    }
    previewQueue = Task { _ = await task.result }
    try await task.value
  }

  /// True when `work` ended in time; it keeps running otherwise.
  private static func finishes(_ work: Task<Void, Never>, within seconds: Double) async -> Bool {
    await withCheckedContinuation { continuation in
      let once = ResumeOnce(continuation)
      Task { @MainActor in
        await work.value
        once.resume(true)
      }
      Task { @MainActor in
        try? await Task.sleep(nanoseconds: UInt64(seconds * 1_000_000_000))
        once.resume(false)
      }
    }
  }

  private func startPreviewNow(_ newConfig: VideoConfigRecord) async throws {
    let previous = config
    if isRunning, let previous, Self.same(previous, newConfig) {
      // Screens call this on every focus. Nothing to do, unless the picture is stuck: opening the
      // live screen again must bring the camera back.
      if previewState == "failed" || (!isInBackground && stalledFor > 2) {
        try await rebuildPreview()
      }
      return
    }
    // The previous start never finished: leave its mixer behind.
    if !isRunning, isStarting { await retireMixer() }
    // A new camera mode (720p / 1080p / 4K capture) or frame rate is applied from a clean start,
    // as reopening the app did: switching the preset and frame rate on a running session once left
    // the camera stuck after trying 2K 60 fps, until the app was restarted. Not while streaming.
    if isRunning, !isStreamActive, let previous,
      Self.capturePreset(previous) != Self.capturePreset(newConfig) || previous.fps != newConfig.fps
    {
      await stopPreviewNow()
    }
    config = newConfig
    let mixer = self.mixer
    isStarting = true
    defer { if mixer === self.mixer { isStarting = false } }
    let size = CGSize(width: newConfig.width, height: newConfig.height)

    if !isRunning {
      configureAudioSession()
      // Offscreen mode: HaishinKit composites camera + screen objects into each frame.
      var settings = await mixer.videoMixerSettings
      settings.mode = .offscreen
      await mixer.setVideoMixerSettings(settings)
      if micMuted { await setMicMuted(true) }
    }

    try await mixer.setFrameRate(Float64(newConfig.fps))
    await mixer.setSessionPreset(Self.capturePreset(newConfig))
    await mixer.setVideoOrientation(newConfig.orientation == "portrait" ? .portrait : .landscapeRight)

    let useCamera = newConfig.source == "camera"
    // Re-attach the camera when the frame rate changes so the device runs at the new rate.
    if !isRunning || previous?.source != newConfig.source || previous?.fps != newConfig.fps {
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

    maxKbps = newConfig.bitrateKbps
    videoSettings = makeVideoSettings(newConfig)
    if stream != nil {
      await applyMaxBitrate()
    }

    if !isRunning {
      await mixer.startRunning()
      // A restart gave up on this start and has its own mixer by now.
      guard mixer === self.mixer else {
        Task { await Self.release(mixer) }
        throw CancellationError()
      }
      isRunning = true
      rebuildFailed = false
    }
    resetWatch()
    startWatchdog()
  }

  private func stopPreviewNow() async {
    // The camera keeps running while a stream is active (Home screen calls this on focus).
    guard isRunning || rebuildFailed, !isStreamActive else { return }
    watchdogTask?.cancel()
    watchdogTask = nil
    rebuildFailed = false
    zoom = 1
    stallAttempts = 0
    await retireMixer()
    if previewState != "ok" { sendPreview("ok", nil) }
  }

  /// Turns the camera off and puts a new mixer in place, so every start is as clean as reopening
  /// the app.
  ///
  /// Reusing a stopped MediaMixer can leave the picture black (HaishinKit 2.3.3, Screen.swift): when
  /// the first camera frame after a restart arrives before the first display tick, its latency is
  /// measured against the tick from before the stop. One frame then gets a time as far in the future
  /// as the camera had been off, and `makeSampleBuffer` drops every later frame until the clock
  /// catches up. Stop and start do not reset that time; only a new Screen does.
  private func retireMixer() async {
    let old = mixer
    isRunning = false
    // A camera session that hangs must not block the new one.
    let release = Task { await Self.release(old) }
    if !(await Self.finishes(release, within: 3)) {
      NSLog("[SuperLive] the old camera session did not stop in time")
    }
    let fresh = MediaMixer()
    mixer = fresh
    isStarting = false
    outputFrames = FrameClock(track: UInt8.max)
    cameraFrames = FrameClock(track: 0)
    await Task { @ScreenActor [compositor] in
      compositor.move(from: old.screen, to: fresh.screen)
    }.value
    await connectOutputs()
  }

  private nonisolated static func release(_ mixer: MediaMixer) async {
    await mixer.stopRunning()
    try? await mixer.attachVideo(nil, track: 0)
    try? await mixer.attachAudio(nil)
  }

  /// Everything that listens to the mixer except the RTMP stream (openSession adds that).
  private func connectOutputs() async {
    let mixer = self.mixer
    await mixer.addOutput(outputFrames)
    await mixer.addOutput(cameraFrames)
    await mixer.addOutput(audioMeter)
    if let view = previewView { await mixer.addOutput(view.hkView) }
  }

  /// New mixer, new camera session, same settings. While live, the stream reconnects with it: the
  /// frame times start over, so the encoder has to as well (viewers see a short pause).
  private func rebuildPreview() async throws {
    guard let config else { return }
    let keepZoom = zoom
    await retireMixer()
    do {
      try await startPreviewNow(config)
    } catch {
      // Not when a newer start took over: that one has its own result.
      if !isRunning, !(error is CancellationError) { rebuildFailed = true }
      throw error
    }
    if keepZoom != 1 { await setZoom(keepZoom) }
    guard isStreamActive else { return }
    if streamStartedAt != nil, reconnectTask == nil, !isStopping {
      reconnectTask = Task { [weak self] in
        await self?.reconnectLoop(reason: "camera restarted")
      }
    } else if let stream {
      await mixer.addOutput(stream)  // still connecting: it only needs the new picture
    }
  }

  // MARK: Streaming

  func startStream(url: String, key: String) async throws {
    guard !isStreamActive else { throw EngineError.alreadyStreaming }
    guard isRunning else { throw EngineError.notPreviewing }
    guard let scheme = URL(string: url)?.scheme?.lowercased(), RTMPConnection.supportedProtocols.contains(scheme) else {
      sendStatus("failed", "Invalid RTMP URL: \(url)")
      throw EngineError.invalidURL(url)
    }

    sendStatus("connecting", url)
    target = (url, key)
    isStopping = false
    strategy = nil
    do {
      try await openSession(url: url, key: key)
    } catch {
      // The first connection fails fast (wrong key, no network): no reconnect loop.
      await teardownStream()
      let message = describe(error)
      sendStatus("failed", message)
      throw NSError(domain: "SuperliveEngine", code: 1, userInfo: [NSLocalizedDescriptionKey: message])
    }

    streamStartedAt = Date()
    UIApplication.shared.isIdleTimerDisabled = true  // keep the screen awake while live
    sendStatus("live", nil)
    startStats()
  }

  func stopStream() async {
    isStopping = true
    reconnectTask?.cancel()
    reconnectTask = nil
    await teardownStream()
    sendStatus("stopped", nil)
  }

  // MARK: Controls

  func switchCamera() async throws {
    cameraPosition = cameraPosition == .back ? .front : .back
    guard config?.source == "camera" else { return }
    try await attachCamera()
    resetWatch()
  }

  /// "Restart camera" on the live screen: always a new camera session and mixer.
  func restartPreview() async throws {
    guard config != nil else { return }
    stallAttempts = 0
    sendPreview("restarting", "Restarting the camera…")
    isRecovering = true
    defer { isRecovering = false }
    try await enqueue { try await self.rebuildPreview() }
    resetWatch()
  }

  // MARK: Preview watchdog

  private func resetWatch() {
    outputFrames.reset()
    cameraFrames.reset()
  }

  private func startWatchdog() {
    guard watchdogTask == nil else { return }
    watchdogTask = Task { [weak self] in
      while !Task.isCancelled {
        try? await Task.sleep(nanoseconds: 1_000_000_000)
        guard let self, !Task.isCancelled else { return }
        await self.checkFrames()
      }
    }
  }

  private var usesCamera: Bool {
    config?.source == "camera" && AVCaptureDevice.authorizationStatus(for: .video) == .authorized
  }

  /// Seconds without a camera frame or a finished frame, whichever is longer.
  private var stalledFor: Double {
    max(outputFrames.age, usesCamera ? cameraFrames.age : 0)
  }

  /// Camera frames must keep coming (when the camera is the source and allowed), and so must the
  /// finished frames. After 3 s without them the preview is rebuilt. While live, a camera that
  /// stopped is first re-attached, which keeps the stream connected. After three tries the live
  /// screen shows "Restart camera", and the engine still tries again every 15 s by itself.
  private func checkFrames() async {
    guard isRunning || rebuildFailed, !isInBackground, !isRecovering,
      UIApplication.shared.applicationState == .active
    else {
      resetWatch()
      return
    }
    let stalled = stalledFor
    let gaveUp = stallAttempts >= 3
    guard stalled > 3 else {
      if rebuildFailed { return }
      // After giving up, resetWatch alone must not look like a recovery: wait for real frames.
      if previewState != "ok", stalled < 0.5 {
        stallAttempts = 0
        sendPreview("ok", nil)
      }
      return
    }
    if gaveUp, previewState != "failed" {
      sendPreview("failed", "The camera stopped. Tap Restart camera, or close and reopen the app.")
    }
    guard !gaveUp || stalled > 15 else { return }
    let outputStalled = outputFrames.age > 3
    // Re-attaching cannot help when the finished frames stopped; while live, rebuild once at most
    // for a camera that stays dead, as every rebuild makes the stream reconnect.
    let rebuild = !isStreamActive || outputStalled || rebuildFailed || stallAttempts == 1
    stallAttempts += 1
    NSLog(
      "[SuperLive] preview stalled (camera %.1f s, output %.1f s), attempt %ld, %@",
      cameraFrames.age, outputFrames.age, stallAttempts, rebuild ? "rebuild" : "re-attach")
    if !gaveUp { sendPreview("restarting", "The camera froze. Restarting it…") }
    isRecovering = true
    defer { isRecovering = false }
    let restart = Task { @MainActor [weak self] in
      guard let self else { return }
      do {
        try await self.enqueue {
          if rebuild { try await self.rebuildPreview() } else { try await self.reattachCamera() }
        }
      } catch {
        NSLog("[SuperLive] camera restart failed: %@", error.localizedDescription)
      }
    }
    _ = await Self.finishes(restart, within: 12)
    resetWatch()
  }

  private func reattachCamera() async throws {
    if config?.source == "camera" {
      try await mixer.attachVideo(nil, track: 0)
      try await attachCamera()
    }
    await mixer.startCapturing()
  }

  private func sendPreview(_ state: String, _ message: String?) {
    previewState = state
    var body: [String: Any] = ["state": state]
    if let message { body["message"] = message }
    emit?("onPreviewStatus", body)
  }

  func setMicMuted(_ muted: Bool) async {
    micMuted = muted
    var settings = await mixer.audioMixerSettings
    settings.isMuted = muted
    await mixer.setAudioMixerSettings(settings)
  }

  func setZoom(_ level: Double) async {
    zoom = level
    try? await mixer.configuration(video: 0) { unit in
      guard let device = unit.device else { return }
      try device.lockForConfiguration()
      device.videoZoomFactor = max(1, min(CGFloat(level), device.activeFormat.videoMaxZoomFactor))
      device.unlockForConfiguration()
    }
  }

  /// Tap to focus: focus and exposure follow the point (x, y: 0...1 of the frame as shown, top-left
  /// origin). AVFoundation's point of interest is in sensor coordinates: (0,0) top-left with the
  /// phone in landscape, home button on the right, so a portrait frame is rotated, and the front
  /// camera's picture is shown mirrored.
  func setFocusPoint(x: Double, y: Double) async {
    let portrait = config?.orientation == "portrait"
    let front = cameraPosition == .front
    let sx = front ? 1 - x : x
    let point = portrait ? CGPoint(x: y, y: 1 - sx) : CGPoint(x: sx, y: y)
    try? await mixer.configuration(video: 0) { unit in
      guard let device = unit.device else { return }
      try device.lockForConfiguration()
      if device.isFocusPointOfInterestSupported {
        device.focusPointOfInterest = point
        if device.isFocusModeSupported(.continuousAutoFocus) {
          device.focusMode = .continuousAutoFocus
        } else if device.isFocusModeSupported(.autoFocus) {
          device.focusMode = .autoFocus
        }
      }
      if device.isExposurePointOfInterestSupported {
        device.exposurePointOfInterest = point
        if device.isExposureModeSupported(.continuousAutoExposure) {
          device.exposureMode = .continuousAutoExposure
        }
      }
      device.unlockForConfiguration()
    }
  }

  /// Continuous flash light on the current camera (front cameras have none: ignored).
  func setTorch(_ on: Bool) async {
    torchOn = on
    try? await mixer.configuration(video: 0) { unit in
      guard let device = unit.device, device.hasTorch, device.isTorchModeSupported(on ? .on : .off)
      else { return }
      try device.lockForConfiguration()
      device.torchMode = on ? .on : .off
      device.unlockForConfiguration()
    }
  }

  func setBitrate(_ kbps: Int) async {
    maxKbps = kbps
    await applyMaxBitrate()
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

  func updateOverlayBoard(id: String, state: BoardStateData) {
    Task { @ScreenActor [compositor] in
      compositor.updateBoard(id: id, state: state)
    }
  }

  // MARK: Session

  /// Connects and publishes a fresh RTMP session. On reconnect the adaptive bitrate continues
  /// from where it was rather than jumping back to the preset.
  private func openSession(url: String, key: String) async throws {
    let currentKbps = await strategy?.targetKbps ?? maxKbps
    let connection = RTMPConnection()
    let stream = RTMPStream(connection: connection)
    self.connection = connection
    self.stream = stream

    var settings = videoSettings
    settings.bitRate = currentKbps * 1000
    try await stream.setVideoSettings(settings)
    // AAC 128 kbps at 44.1 kHz (what YouTube and Facebook recommend).
    try await stream.setAudioSettings(AudioCodecSettings(bitRate: 128_000, sampleRate: 44_100))
    let strategy = AdaptiveBitRateStrategy(maxKbps: maxKbps, targetKbps: currentKbps)
    self.strategy = strategy
    await stream.setBitRateStrategy(strategy)
    await mixer.addOutput(stream)
    _ = try await connection.connect(url)
    _ = try await stream.publish(key)
    observe(connection: connection)
  }

  /// Closes the current RTMP session (if any) but keeps the camera, target and timers.
  private func closeSession() async {
    statusTask?.cancel()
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
  }

  private func teardownStream() async {
    statsTask?.cancel()
    statsTask = nil
    await closeSession()
    target = nil
    strategy = nil
    streamStartedAt = nil
    UIApplication.shared.isIdleTimerDisabled = false
    setBeRightBack(false)
    endBackgroundTask()
  }

  private func observe(connection: RTMPConnection) {
    statusTask?.cancel()
    statusTask = Task { [weak self] in
      for await status in await connection.status {
        guard let self, !Task.isCancelled else { return }
        let lost = status.code == RTMPConnection.Code.connectClosed.rawValue
          || status.code == RTMPConnection.Code.connectFailed.rawValue
          || status.code == RTMPConnection.Code.connectIdleTimeOut.rawValue
        if lost {
          self.connectionLost(connection, reason: status.code)
          return
        }
      }
      // The status stream ended without a close code: the socket is gone.
      guard let self, !Task.isCancelled else { return }
      self.connectionLost(connection, reason: "socket closed")
    }
  }

  private func connectionLost(_ lost: RTMPConnection, reason: String) {
    guard !isStopping, isStreamActive, connection === lost, reconnectTask == nil else { return }
    reconnectTask = Task { [weak self] in
      await self?.reconnectLoop(reason: reason)
    }
  }

  /// Retries with backoff (1, 2, 4, 8, then every 10 s) for up to 60 s. While the app is in the
  /// background nothing is attempted and the 60 s window starts over when it returns.
  private func reconnectLoop(reason: String) async {
    await closeSession()
    var startedAt = Date()
    var attempt = 0
    while !Task.isCancelled, let target {
      if isInBackground {
        startedAt = Date()
        attempt = 0
        try? await Task.sleep(nanoseconds: 1_000_000_000)
        continue
      }
      attempt += 1
      let elapsed = Date().timeIntervalSince(startedAt)
      if elapsed >= ReliabilityPolicy.reconnectWindow {
        reconnectTask = nil
        await teardownStream()
        sendStatus("failed", "Connection lost: could not reconnect within 60 s (\(reason))")
        return
      }
      sendStatus(
        "reconnecting", "Attempt \(attempt)",
        extra: [
          "attempt": attempt,
          "secondsLeft": Int((ReliabilityPolicy.reconnectWindow - elapsed).rounded(.up)),
        ])
      let delay = ReliabilityPolicy.reconnectDelay(attempt: attempt)
      try? await Task.sleep(nanoseconds: UInt64(delay * 1_000_000_000))
      if Task.isCancelled { return }
      if isInBackground { continue }
      do {
        try await openSession(url: target.url, key: target.key)
        if Task.isCancelled || isStopping {
          await closeSession()  // stopStream ran while we were connecting
          return
        }
        reconnectTask = nil
        sendStatus("live", "Reconnected")
        startStats()
        return
      } catch {
        await closeSession()
      }
    }
  }

  /// Applies a new preset bitrate: a fresh strategy capped at it, keeping the current level if lower.
  private func applyMaxBitrate() async {
    videoSettings.bitRate = maxKbps * 1000
    guard let stream else { return }
    let current = min(await strategy?.targetKbps ?? maxKbps, maxKbps)
    let strategy = AdaptiveBitRateStrategy(maxKbps: maxKbps, targetKbps: current)
    self.strategy = strategy
    await stream.setBitRateStrategy(strategy)
    var settings = videoSettings
    settings.bitRate = current * 1000
    try? await stream.setVideoSettings(settings)
  }

  private func startStats() {
    statsTask?.cancel()
    statsTask = Task { [weak self] in
      while !Task.isCancelled {
        try? await Task.sleep(nanoseconds: 1_000_000_000)
        guard let self, !Task.isCancelled, let stream = self.stream else { return }
        let info = await stream.info
        let fps = await self.mixer.frameRate
        let target = await self.strategy?.targetKbps ?? self.maxKbps
        let duration = self.streamStartedAt.map { Int(Date().timeIntervalSince($0)) } ?? 0
        self.emit?("onStreamStats", [
          "bitrateKbps": info.currentBytesPerSecond * 8 / 1000,
          "targetBitrateKbps": target,
          "fps": Int(fps),
          "droppedFrames": 0,
          "durationSec": duration,
        ])
      }
    }
  }

  // MARK: App lifecycle

  private func observeLifecycle() {
    let center = NotificationCenter.default
    let add = { (name: Notification.Name, handler: @escaping @MainActor () -> Void) in
      self.observers.append(center.addObserver(forName: name, object: nil, queue: .main) { _ in
        MainActor.assumeIsolated { handler() }
      })
    }
    // willResignActive (not didEnterBackground): the display link still runs here, so the card
    // gets encoded and sent before iOS stops the camera. It also fires for Control Center or a call
    // banner, which pause us too.
    add(UIApplication.willResignActiveNotification) { [weak self] in
      guard let self, self.isStreamActive else { return }
      self.setBeRightBack(true)
      self.beginBackgroundTask()
    }
    add(UIApplication.didEnterBackgroundNotification) { [weak self] in
      self?.isInBackground = true
    }
    add(UIApplication.didBecomeActiveNotification) { [weak self] in
      guard let self else { return }
      let wasInBackground = self.isInBackground
      self.isInBackground = false
      self.resetWatch()  // the camera needs a moment to come back
      // The display clock stood still while away, which can cause the black picture described at
      // retireMixer. While live the watchdog decides, so a good stream is not interrupted.
      if wasInBackground, self.isRunning, !self.isStreamActive {
        Task { @MainActor in
          try? await self.enqueue {
            if self.isRunning, !self.isStreamActive { try await self.rebuildPreview() }
          }
        }
      }
      try? AVAudioSession.sharedInstance().setActive(true)
      self.setBeRightBack(false)
      self.endBackgroundTask()
    }
  }

  /// Asks iOS for extra time after leaving so the card and the RTMP connection survive a short trip
  /// out of the app. If iOS suspends us anyway, the reconnect loop takes over on return.
  private func beginBackgroundTask() {
    guard backgroundTask == .invalid else { return }
    backgroundTask = UIApplication.shared.beginBackgroundTask(withName: "SuperLive stream") { [weak self] in
      MainActor.assumeIsolated { self?.endBackgroundTask() }
    }
  }

  private func endBackgroundTask() {
    guard backgroundTask != .invalid else { return }
    UIApplication.shared.endBackgroundTask(backgroundTask)
    backgroundTask = .invalid
  }

  private func setBeRightBack(_ show: Bool) {
    let size = CGSize(width: config?.width ?? 1280, height: config?.height ?? 720)
    let image = show ? Self.makeBeRightBackImage(size: size) : nil
    Task { @ScreenActor [mixer, compositor] in
      compositor.setBeRightBack(image, screen: mixer.screen)
    }
  }

  /// Same card as the web mock: dark background, "BE RIGHT BACK", "Quay lại ngay".
  private static func makeBeRightBackImage(size: CGSize) -> CIImage? {
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    let side = min(size.width, size.height)
    let image = UIGraphicsImageRenderer(size: size, format: format).image { context in
      UIColor(red: 11 / 255, green: 18 / 255, blue: 32 / 255, alpha: 1).setFill()
      context.fill(CGRect(origin: .zero, size: size))
      func draw(_ text: String, font: UIFont, color: UIColor, centerY: CGFloat) {
        let attributed = NSAttributedString(string: text, attributes: [.font: font, .foregroundColor: color])
        let box = attributed.size()
        attributed.draw(at: CGPoint(x: (size.width - box.width) / 2, y: centerY - box.height / 2))
      }
      draw("BE RIGHT BACK", font: .systemFont(ofSize: side * 0.12, weight: .black), color: .white, centerY: size.height * 0.45)
      draw(
        "Quay lại ngay", font: .systemFont(ofSize: side * 0.06, weight: .semibold),
        color: UIColor(red: 147 / 255, green: 161 / 255, blue: 188 / 255, alpha: 1), centerY: size.height * 0.58)
    }
    return image.cgImage.map { CIImage(cgImage: $0) }
  }

  // MARK: Device status

  private func observeDevice() {
    UIDevice.current.isBatteryMonitoringEnabled = true
    let center = NotificationCenter.default
    for name in [
      UIDevice.batteryLevelDidChangeNotification,
      UIDevice.batteryStateDidChangeNotification,
      ProcessInfo.thermalStateDidChangeNotification,
    ] {
      // Thermal notifications arrive on any thread; deliver everything on main.
      observers.append(center.addObserver(forName: name, object: nil, queue: .main) { [weak self] _ in
        MainActor.assumeIsolated { self?.emitDeviceStatus() }
      })
    }
  }

  private func emitDeviceStatus() {
    let thermal: String
    switch ProcessInfo.processInfo.thermalState {
    case .nominal: thermal = "nominal"
    case .fair: thermal = "fair"
    case .serious: thermal = "serious"
    case .critical: thermal = "critical"
    @unknown default: thermal = "nominal"
    }
    let device = UIDevice.current
    let level = device.batteryLevel  // -1 when unknown (simulator)
    emit?("onDeviceStatus", [
      "thermal": thermal,
      "batteryLevel": level < 0 ? NSNull() as Any : Double(level) as Any,
      "charging": device.batteryState == .charging || device.batteryState == .full,
    ])
  }

  // MARK: Helpers

  private func attachCamera() async throws {
    let position = cameraPosition
    let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: position)
    let fps = Float64(config?.fps ?? 30)
    let torch = torchOn
    try await mixer.attachVideo(device, track: 0) { unit in
      unit.isVideoMirrored = position == .front
      // A new device starts with the light off; keep the user's flash choice.
      // Setting torchMode without holding the lock raises an exception, so only on success.
      if torch, let d = unit.device, d.hasTorch, d.isTorchModeSupported(.on),
        (try? d.lockForConfiguration()) != nil
      {
        d.torchMode = .on
        d.unlockForConfiguration()
      }
      // Offscreen mode only paces the output; the camera itself must run at the chosen rate too.
      // Unsupported rates (e.g. 60 fps on an old camera format) keep the device default.
      try? unit.setFrameRate(fps)
    }
    // Re-apply orientation to the newly attached device.
    if let config {
      await mixer.setVideoOrientation(config.orientation == "portrait" ? .portrait : .landscapeRight)
    }
  }

  /// Capture at least the output size: 1440p comes from the 4K preset, scaled down by the mixer.
  private static func capturePreset(_ config: VideoConfigRecord) -> AVCaptureSession.Preset {
    let shortSide = min(config.width, config.height)
    return shortSide > 1080 ? .hd4K3840x2160 : shortSide >= 1080 ? .hd1920x1080 : .hd1280x720
  }

  private static func same(_ a: VideoConfigRecord, _ b: VideoConfigRecord) -> Bool {
    a.width == b.width && a.height == b.height && a.fps == b.fps && a.bitrateKbps == b.bitrateKbps
      && a.orientation == b.orientation && a.source == b.source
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

  private func sendStatus(_ status: String, _ message: String?, extra: [String: Any] = [:]) {
    var body: [String: Any] = ["status": status]
    if let message { body["message"] = message }
    body.merge(extra) { _, new in new }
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

/// Resumes a continuation with whichever result comes first.
@MainActor
private final class ResumeOnce {
  private var continuation: CheckedContinuation<Bool, Never>?

  init(_ continuation: CheckedContinuation<Bool, Never>) {
    self.continuation = continuation
  }

  func resume(_ value: Bool) {
    continuation?.resume(returning: value)
    continuation = nil
  }
}
