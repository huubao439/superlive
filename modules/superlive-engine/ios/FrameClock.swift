import AVFoundation
import CoreMedia
import HaishinKit
import QuartzCore

/// A mixer output that only notes when the last video frame went by. StreamEngine's preview
/// watchdog uses two: track 0 receives the raw camera frames, track 255 (UInt8.max) the finished
/// frames from the offscreen compositor (what the preview and the stream get).
final class FrameClock: MediaMixerOutput, @unchecked Sendable {
  private let track: UInt8
  private let lock = NSLock()
  private var last: CFTimeInterval = CACurrentMediaTime()

  init(track: UInt8) {
    self.track = track
  }

  /// Seconds since the last frame (or since `reset`).
  var age: CFTimeInterval {
    lock.lock()
    defer { lock.unlock() }
    return CACurrentMediaTime() - last
  }

  /// Starts the wait over, e.g. after the camera was (re)started on purpose.
  func reset() {
    lock.lock()
    last = CACurrentMediaTime()
    lock.unlock()
  }

  // MARK: MediaMixerOutput

  var videoTrackId: UInt8? { track }
  var audioTrackId: UInt8? { nil }

  func mixer(_ mixer: MediaMixer, didOutput sampleBuffer: CMSampleBuffer) {
    reset()
  }

  func mixer(_ mixer: MediaMixer, didOutput buffer: AVAudioPCMBuffer, when: AVAudioTime) {}

  func selectTrack(_ id: UInt8?, mediaType: CMFormatDescription.MediaType) async {}
}
