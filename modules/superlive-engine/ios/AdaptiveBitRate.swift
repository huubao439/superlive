import Foundation
import HaishinKit

/// Reliability numbers shared with the web mock. Keep in sync with src/policy.ts.
enum ReliabilityPolicy {
  static let reconnectWindow: TimeInterval = 60
  static let recoverTicks = 5

  /// 1 s, 2 s, 4 s, 8 s, then every 10 s (attempt is 1-based).
  static func reconnectDelay(attempt: Int) -> TimeInterval {
    min(pow(2, Double(max(0, attempt - 1))), 10)
  }

  static func floorKbps(_ maxKbps: Int) -> Int {
    max(300, Int((Double(maxKbps) * 0.2).rounded()))
  }
}

/// Adaptive bitrate driven by HaishinKit's network monitor, which reports once a second and
/// raises `publishInsufficientBWOccured` when the RTMP send queue keeps growing.
/// Congested: drop to 70% of the target (or 90% of what got through, if lower), never below the
/// floor. Clear for `recoverTicks` seconds: step up by 10% of the preset, never above it.
final actor AdaptiveBitRateStrategy: StreamBitRateStrategy {
  nonisolated let mamimumVideoBitRate: Int
  nonisolated let mamimumAudioBitRate: Int = 0

  private let maxKbps: Int
  private(set) var targetKbps: Int
  private var goodTicks = 0

  /// `targetKbps` lets a new strategy (after setBitrate or a reconnect) keep the current level.
  init(maxKbps: Int, targetKbps: Int? = nil) {
    self.maxKbps = maxKbps
    self.mamimumVideoBitRate = maxKbps * 1000
    self.targetKbps = min(targetKbps ?? maxKbps, maxKbps)
  }

  func adjustBitrate(_ event: NetworkMonitorEvent, stream: some StreamConvertible) async {
    let previous = targetKbps
    switch event {
    case .status(let report):
      step(congested: false, sentKbps: report.currentBytesOutPerSecond * 8 / 1000)
    case .publishInsufficientBWOccured(let report):
      step(congested: true, sentKbps: report.currentBytesOutPerSecond * 8 / 1000)
    case .reset:
      targetKbps = maxKbps
      goodTicks = 0
    }
    guard targetKbps != previous else { return }
    var settings = await stream.videoSettings
    settings.bitRate = targetKbps * 1000
    try? await stream.setVideoSettings(settings)
  }

  private func step(congested: Bool, sentKbps: Int) {
    let floor = ReliabilityPolicy.floorKbps(maxKbps)
    if congested {
      let measured = sentKbps > 0 ? Double(sentKbps) * 0.9 : Double(targetKbps) * 0.7
      targetKbps = max(floor, Int(min(Double(targetKbps) * 0.7, measured).rounded()))
      goodTicks = 0
      return
    }
    guard targetKbps < maxKbps else {
      goodTicks = 0
      return
    }
    goodTicks += 1
    guard goodTicks >= ReliabilityPolicy.recoverTicks else { return }
    targetKbps = min(maxKbps, targetKbps + Int((Double(maxKbps) * 0.1).rounded()))
    goodTicks = 0
  }
}
