import AVFoundation
import CoreMedia
import HaishinKit
import QuartzCore

/// A mixer output that measures the microphone (the mixed audio, track 255 = what the stream
/// gets) for the live screen's mic button. Calls `onLevel` about 10 times a second with 0...1,
/// on HaishinKit's audio thread. Muted audio measures 0. Same scale as the web mock
/// (`levelFromRms` in src/web/audioMeter.ts): -50 dB ... 0 dB.
final class AudioMeter: MediaMixerOutput, @unchecked Sendable {
  private let lock = NSLock()
  private var lastSent: CFTimeInterval = 0
  private var peak: Float = 0
  private var onLevel: (@Sendable (Double) -> Void)?

  func setOnLevel(_ handler: @escaping @Sendable (Double) -> Void) {
    lock.lock()
    onLevel = handler
    lock.unlock()
  }

  // MARK: MediaMixerOutput

  var videoTrackId: UInt8? { nil }
  var audioTrackId: UInt8? { UInt8.max }

  func mixer(_ mixer: MediaMixer, didOutput sampleBuffer: CMSampleBuffer) {}

  func mixer(_ mixer: MediaMixer, didOutput buffer: AVAudioPCMBuffer, when: AVAudioTime) {
    let rms = Self.rms(buffer)
    lock.lock()
    peak = max(peak, rms)
    let now = CACurrentMediaTime()
    guard now - lastSent >= 0.1, let send = onLevel else {
      lock.unlock()
      return
    }
    let value = peak
    peak = 0
    lastSent = now
    lock.unlock()
    send(Self.level(value))
  }

  func selectTrack(_ id: UInt8?, mediaType: CMFormatDescription.MediaType) async {}

  // MARK: Level

  /// Root mean square of the first channel (float or 16-bit samples).
  static func rms(_ buffer: AVAudioPCMBuffer) -> Float {
    let frames = Int(buffer.frameLength)
    guard frames > 0 else { return 0 }
    var sum: Float = 0
    if let channels = buffer.floatChannelData {
      let samples = channels[0]
      for i in 0..<frames {
        let s = samples[i]
        sum += s * s
      }
    } else if let channels = buffer.int16ChannelData {
      let samples = channels[0]
      let stride = buffer.stride
      for i in 0..<frames {
        let s = Float(samples[i * stride]) / 32768
        sum += s * s
      }
    } else {
      return 0
    }
    return (sum / Float(frames)).squareRoot()
  }

  static func level(_ rms: Float) -> Double {
    guard rms > 0 else { return 0 }
    let db = 20 * log10(rms)
    return Double(max(0, min(1, (db + 50) / 50)))
  }
}
