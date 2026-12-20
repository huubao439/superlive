import CoreGraphics
import CoreImage
import CoreText
import Foundation
import HaishinKit
import ImageIO
import QuartzCore

// The OTSV scoreboard, drawn by the engine itself so the 5 s GOAL animation is part of the video.
// Geometry, timing and colours follow the OTSV package (scoreboard.js and OTSV-Live's
// ScoreboardRenderer.swift); the web mock draws the same board in src/web/otsvBoard.ts.
// Only CoreGraphics / CoreText / ImageIO are used: this runs on HaishinKit's ScreenActor, off the
// main thread.

/// sRGB colour parsed from "#rrggbb".
struct BoardColor: Sendable, Equatable {
  let r: CGFloat
  let g: CGFloat
  let b: CGFloat

  init(hex: String, fallback: UInt32) {
    var text = hex.trimmingCharacters(in: .whitespaces)
    if text.hasPrefix("#") { text.removeFirst() }
    let value = text.count == 6 ? UInt32(text, radix: 16) ?? fallback : fallback
    r = CGFloat((value >> 16) & 0xFF) / 255
    g = CGFloat((value >> 8) & 0xFF) / 255
    b = CGFloat(value & 0xFF) / 255
  }

  init(_ hex: UInt32) {
    self.init(hex: "", fallback: hex)
  }

  private init(r: CGFloat, g: CGFloat, b: CGFloat) {
    self.r = r
    self.g = g
    self.b = b
  }

  var cg: CGColor { CGColor(srgbRed: r, green: g, blue: b, alpha: 1) }
  func cg(alpha: CGFloat) -> CGColor { CGColor(srgbRed: r, green: g, blue: b, alpha: alpha) }

  /// Each channel times `factor` (0.5 = half as bright).
  func scaled(_ factor: CGFloat) -> BoardColor {
    BoardColor(r: r * factor, g: g * factor, b: b * factor)
  }

  /// Moved `amount` of the way towards white.
  func lightened(_ amount: CGFloat) -> BoardColor {
    BoardColor(r: r + (1 - r) * amount, g: g + (1 - g) * amount, b: b + (1 - b) * amount)
  }
}

/// What the app sends for a board (mirrors `BoardState` in SuperliveEngine.types.ts).
struct BoardStateData: Sendable, Equatable {
  var home: Int
  var away: Int
  var homeName: String
  var awayName: String
  var homeColor: BoardColor
  var awayColor: BoardColor
  var awayTextColor: BoardColor
  var clock: String
  var effects: Bool
  /// file:// URI of a custom middle logo; empty = the bundled OTSV logo.
  var logoUri: String

  func score(_ side: GoalTimeline.Side) -> Int { side == .home ? home : away }
}

/// Timing of the GOAL animation (5 s; the away side is the home side mirrored).
struct GoalTimeline: Equatable {
  enum Side: CaseIterable, Sendable {
    case home
    case away
  }

  static let duration: TimeInterval = 5
  static let frameCount = 150

  let time: TimeInterval
  let side: Side

  var isFinished: Bool { time >= Self.duration }
  /// The goal panel covers the score by now, so the new number can appear unseen.
  var showsNewScore: Bool { time >= 1 }
  var frameIndex: Int { min(max(Int(time * 30), 0), Self.frameCount - 1) }

  func sweepX(boardWidth: Double) -> Double {
    let position = time < 2 ? Self.linear(time, 0.2, 0.9) : 1 - Self.linear(time, 4.36, 4.95)
    let x = -540 + (boardWidth + 1060) * position
    return side == .home ? x : boardWidth - x
  }

  var logoShift: Double {
    let amount = Self.smooth(time, 0.35, 0.8) - Self.smooth(time, 4.35, 4.8)
    return side == .home ? -amount : amount
  }

  var logoTurn: Double {
    cos(2 * .pi * (Self.smooth(time, 0.3, 0.85) - Self.smooth(time, 4.3, 4.85)))
  }

  var logoScale: Double { 1 + 0.15 * (Self.smooth(time, 0.3, 0.58) - Self.smooth(time, 0.58, 0.85)) }

  var scoreScale: Double { 1 + 0.06 * (Self.linear(time, 4.7, 4.8) - Self.linear(time, 4.8, 4.95)) }

  private static func linear(_ t: Double, _ a: Double, _ b: Double) -> Double {
    min(max((t - a) / (b - a), 0), 1)
  }

  private static func smooth(_ t: Double, _ a: Double, _ b: Double) -> Double {
    let x = linear(t, a, b)
    return x * x * x * (x * (x * 6 - 15) + 10)
  }
}

/// Logo, GOAL sprite sheets (resource bundle "SuperliveOTSV") and the optional board font.
enum OtsvAssets {
  private final class Token {}

  private static let bundle: Bundle = {
    for candidate in [Bundle.main, Bundle(for: Token.self)] {
      if let url = candidate.url(forResource: "SuperliveOTSV", withExtension: "bundle"),
        let resources = Bundle(url: url)
      {
        return resources
      }
    }
    return Bundle.main
  }()

  static let logo: CGImage? = image("otsv-logo", "png")
  // The GOAL artwork is pink (home) / red (away). It is kept as brightness only, lifted so the
  // panel sits near mid grey; the painter blends it over the scoring team's colour (hard light),
  // so the panel takes the team colour while the white GOAL text and the ball stay white.
  static let homeSheet: CGImage? = image("otsv-goal-home", "jpg").flatMap { OtsvAssets.greyForTint($0) }
  static let awaySheet: CGImage? = image("otsv-goal-away", "jpg").flatMap { OtsvAssets.greyForTint($0) }

  static func sheet(_ side: GoalTimeline.Side) -> CGImage? {
    side == .home ? homeSheet : awaySheet
  }

  private static func greyForTint(_ source: CGImage) -> CGImage? {
    let w = source.width
    let h = source.height
    guard
      let context = CGContext(
        data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w,
        space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue),
      let data = context.data
    else { return nil }
    context.draw(source, in: CGRect(x: 0, y: 0, width: w, height: h))
    let pixels = data.bindMemory(to: UInt8.self, capacity: w * h)
    var total = 0
    for i in stride(from: 0, to: w * h, by: 7) { total += Int(pixels[i]) }
    let mean = Double(total) / Double((w * h + 6) / 7) / 255
    let gain = min(max(0.5 / max(mean, 0.01), 1), 2.2)
    var table = [UInt8](repeating: 0, count: 256)
    for v in 0..<256 { table[v] = UInt8(min(255, Double(v) * gain)) }
    for i in 0..<(w * h) { pixels[i] = table[Int(pixels[i])] }
    return context.makeImage()
  }

  /// The licensed board font is not in the repo: scripts/build-ios.ps1 adds otsv-board.otf to the
  /// app bundle when the owner has it locally. Without it the board uses Avenir Next Bold.
  static let font: CTFontDescriptor? = {
    for candidate in [Bundle.main, bundle] {
      if let url = candidate.url(forResource: "otsv-board", withExtension: "otf"),
        let data = try? Data(contentsOf: url),
        let descriptor = CTFontManagerCreateFontDescriptorFromData(data as CFData)
      {
        return descriptor
      }
    }
    return nil
  }()

  /// Decodes the sheets in the background so the first GOAL does not stall a frame.
  static func preload() {
    Task.detached(priority: .utility) {
      _ = logo
      _ = homeSheet
      _ = awaySheet
      _ = font
    }
  }

  /// Decoded right away (kCGImageSourceShouldCacheImmediately) so cropping frames is cheap.
  private static func image(_ name: String, _ ext: String) -> CGImage? {
    guard let url = bundle.url(forResource: name, withExtension: ext),
      let source = CGImageSourceCreateWithURL(url as CFURL, nil)
    else {
      NSLog("[SuperLive] OTSV asset missing: %@.%@", name, ext)
      return nil
    }
    let options = [kCGImageSourceShouldCacheImmediately: true] as CFDictionary
    return CGImageSourceCreateImageAtIndex(source, 0, options)
  }
}

/// Custom middle logos, decoded once per file (at most 512 px) and kept for later frames.
enum OtsvLogos {
  private static let lock = NSLock()
  private static var cache: [String: CGImage] = [:]
  private static var failed: Set<String> = []

  static func image(for uri: String) -> CGImage? {
    guard !uri.isEmpty else { return nil }
    lock.lock()
    if let hit = cache[uri] {
      lock.unlock()
      return hit
    }
    let knownBad = failed.contains(uri)
    lock.unlock()
    if knownBad { return nil }
    let url = uri.hasPrefix("/") ? URL(fileURLWithPath: uri) : URL(string: uri)
    var decoded: CGImage?
    if let url, let source = CGImageSourceCreateWithURL(url as CFURL, nil) {
      let options: [CFString: Any] = [
        kCGImageSourceCreateThumbnailFromImageAlways: true,
        kCGImageSourceCreateThumbnailWithTransform: true,
        kCGImageSourceThumbnailMaxPixelSize: 512,
        kCGImageSourceShouldCacheImmediately: true,
      ]
      decoded = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary)
    }
    lock.lock()
    if let decoded {
      if cache.count > 8 { cache.removeAll() }
      cache[uri] = decoded
    } else {
      failed.insert(uri)
      NSLog("[SuperLive] board logo could not be read: %@", uri)
    }
    lock.unlock()
    return decoded
  }
}

/// Draws one frame of the board, `width` x `height` pixels (design 1504 x 298, left-aligned).
enum OtsvBoardRenderer {
  static let designWidth: CGFloat = 1504
  static let designHeight: CGFloat = 298

  struct Frame {
    var state: BoardStateData
    var homeScore: Int
    var awayScore: Int
    /// 0 = one-digit scores, 1 = fully stretched for two digits (already eased).
    var stretch: CGFloat
    var goal: GoalTimeline?
  }

  static func makeImage(_ frame: Frame, width: CGFloat, height: CGFloat) -> CGImage? {
    let w = Int(width.rounded(.up))
    let h = Int(height.rounded(.up))
    guard w > 0, h > 0, let space = CGColorSpace(name: CGColorSpace.sRGB),
      let context = CGContext(
        data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: space,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
    else { return nil }
    // Top-left origin, y down, in design units.
    context.translateBy(x: 0, y: CGFloat(h))
    context.scaleBy(x: 1, y: -1)
    let scale = CGFloat(w) / designWidth
    context.scaleBy(x: scale, y: scale)
    context.textMatrix = CGAffineTransform(scaleX: 1, y: -1)
    context.interpolationQuality = .high
    Painter(context: context, frame: frame).draw()
    return context.makeImage()
  }

  /// Writes a board at rest to a PNG file.
  static func writePNG(_ state: BoardStateData, width: CGFloat, to url: URL) -> Bool {
    let stretch: CGFloat = max(state.home, state.away) > 9 ? 1 : 0
    let frame = Frame(
      state: state, homeScore: state.home, awayScore: state.away, stretch: stretch, goal: nil)
    guard
      let image = makeImage(frame, width: width, height: width * designHeight / designWidth),
      let destination = CGImageDestinationCreateWithURL(
        url as CFURL, "public.png" as CFString, 1, nil)
    else { return false }
    CGImageDestinationAddImage(destination, image, nil)
    return CGImageDestinationFinalize(destination)
  }
}

/// Horizontal layout; both sides stretch equally so the logo stays centred.
private struct BoardLayout {
  static let homeTip: CGFloat = 441
  static let logoWidth: CGFloat = 172

  let logoX: CGFloat
  let awayTip: CGFloat
  let scoreMaxWidth: CGFloat
  let goalSlide: CGFloat

  init(stretch: CGFloat) {
    let zone = 143 + 82 * stretch
    logoX = Self.homeTip + zone
    awayTip = logoX + Self.logoWidth + zone
    scoreMaxWidth = zone - 5
    goalSlide = 84 + 64 * stretch
  }

  var width: CGFloat { awayTip + Self.homeTip }
  var center: CGFloat { logoX + Self.logoWidth / 2 }
  var homeScoreX: CGFloat { (Self.homeTip + logoX) / 2 }
  var awayScoreX: CGFloat { (logoX + Self.logoWidth + awayTip) / 2 }
}

private struct Painter {
  let context: CGContext
  let frame: Frame
  let layout: BoardLayout

  typealias Frame = OtsvBoardRenderer.Frame

  private static let white = BoardColor(0xFFFFFF)

  init(context: CGContext, frame: Frame) {
    self.context = context
    self.frame = frame
    layout = BoardLayout(stretch: frame.stretch)
  }

  private var state: BoardStateData { frame.state }

  func draw() {
    if let goal = frame.goal {
      drawGoal(goal)
      return
    }
    context.saveGState()
    clipBar()
    drawBar()
    drawHomeScore()
    drawAwayScore()
    context.restoreGState()
    drawClockBox()
    drawLogo(at: layout.center)
  }

  // MARK: GOAL

  private func drawGoal(_ goal: GoalTimeline) {
    let isHome = goal.side == .home
    let teamColor = isHome ? state.homeColor : state.awayColor
    let width = layout.width
    let sweepX = CGFloat(goal.sweepX(boardWidth: Double(width)))
    let logoX = layout.center + layout.goalSlide * CGFloat(goal.logoShift)
    let left = isHome ? logoX : max(sweepX, 0)
    let right = isHome ? min(sweepX, width) : logoX

    context.saveGState()
    clipBar()
    drawBar()
    let scoreX = isHome ? layout.homeScoreX : layout.awayScoreX
    if isHome ? sweepX < scoreX : sweepX > scoreX {
      context.saveGState()
      scale(around: CGPoint(x: scoreX, y: 111), x: CGFloat(goal.scoreScale), y: CGFloat(goal.scoreScale))
      if isHome { drawHomeScore() } else { drawAwayScore() }
      context.restoreGState()
    }
    if isHome { drawAwayScore() } else { drawHomeScore() }
    if right - left > 2, let sheet = OtsvAssets.sheet(goal.side) {
      // Sprite sheet: 150 frames, 10 columns x 15 rows, 30 frames per second.
      let cellW = sheet.width / 10
      let cellH = sheet.height / 15
      let index = goal.frameIndex
      let cell = CGRect(x: index % 10 * cellW, y: index / 10 * cellH, width: cellW, height: cellH)
      if let image = sheet.cropping(to: cell) {
        let target = CGRect(x: isHome ? logoX : logoX - 900, y: 44, width: 900, height: 135)
        context.saveGState()
        context.clip(to: CGRect(x: left, y: 44, width: right - left, height: 135))
        context.setFillColor(teamColor.cg)
        context.fill(target)
        context.setBlendMode(.hardLight)
        drawImage(image, in: target)
        context.restoreGState()
      }
    }
    drawSweep(centerX: sweepX, color: teamColor.lightened(0.3))
    context.restoreGState()
    drawClockBox()

    context.saveGState()
    let size = CGFloat(goal.logoScale)
    scale(around: CGPoint(x: logoX, y: 111), x: size * CGFloat(goal.logoTurn), y: size)
    drawLogo(at: logoX)
    context.restoreGState()
  }

  private func drawSweep(centerX: CGFloat, color: BoardColor) {
    let reach: CGFloat = 500
    let left = max(0, centerX - reach)
    let right = min(layout.width, centerX + reach)
    guard right > left else { return }
    let colors =
      [
        color.cg(alpha: 0), color.cg(alpha: 0.6), color.cg, Self.white.cg, color.cg,
        color.cg(alpha: 0.6), color.cg(alpha: 0),
      ] as CFArray
    let locations: [CGFloat] = [0, 0.15, 0.3, 0.5, 0.7, 0.85, 1]
    guard
      let gradient = CGGradient(
        colorsSpace: CGColorSpace(name: CGColorSpace.sRGB), colors: colors, locations: locations)
    else { return }
    context.saveGState()
    context.clip(to: CGRect(x: left, y: 44, width: right - left, height: 135))
    context.drawLinearGradient(
      gradient, start: CGPoint(x: centerX - reach, y: 0), end: CGPoint(x: centerX + reach, y: 0),
      options: [])
    context.restoreGState()
  }

  private func scale(around center: CGPoint, x: CGFloat, y: CGFloat) {
    context.translateBy(x: center.x, y: center.y)
    // A zero width breaks drawing: keep a thin sliver.
    context.scaleBy(x: abs(x) < 0.02 ? 0.02 : x, y: y)
    context.translateBy(x: -center.x, y: -center.y)
  }

  // MARK: Board at rest

  /// Clips to the bar: rounded top corners (radius 22), square bottom.
  private func clipBar() {
    let path = CGMutablePath()
    let x: CGFloat = 0
    let y: CGFloat = 44
    let w = layout.width
    let h: CGFloat = 135
    let r: CGFloat = 22
    path.move(to: CGPoint(x: x + r, y: y))
    path.addArc(tangent1End: CGPoint(x: x + w, y: y), tangent2End: CGPoint(x: x + w, y: y + h), radius: r)
    path.addLine(to: CGPoint(x: x + w, y: y + h))
    path.addLine(to: CGPoint(x: x, y: y + h))
    path.addArc(tangent1End: CGPoint(x: x, y: y), tangent2End: CGPoint(x: x + w, y: y), radius: r)
    path.closeSubpath()
    context.addPath(path)
    context.clip()
  }

  private func drawBar() {
    let tip = layout.awayTip
    // Middle: black to grey to dark navy.
    let middle = CGRect(x: 370, y: 44, width: tip - 300, height: 135)
    let colors = [BoardColor(0x000000).cg, BoardColor(0x6E6E78).cg, BoardColor(0x001437).cg] as CFArray
    if let gradient = CGGradient(
      colorsSpace: CGColorSpace(name: CGColorSpace.sRGB), colors: colors, locations: [0.12, 0.5, 0.88])
    {
      context.saveGState()
      context.clip(to: middle)
      context.drawLinearGradient(
        gradient, start: CGPoint(x: 370, y: 0), end: CGPoint(x: tip + 70, y: 0), options: [])
      context.restoreGState()
    }
    polygon(
      state.homeColor,
      [(0, 179), (0, 44), (381, 44), (441, 111), (381, 111), (441, 179)])
    let right = layout.width
    polygon(
      state.awayColor,
      [(right, 179), (right, 44), (tip + 60, 44), (tip, 111), (tip + 60, 111), (tip, 179)])
    drawText(state.homeName, center: CGPoint(x: 187, y: 111), capHeight: 90, maxWidth: 320, color: Self.white)
    drawText(
      state.awayName, center: CGPoint(x: right - 190, y: 111), capHeight: 90, maxWidth: 330,
      color: state.awayTextColor)
  }

  private func polygon(_ color: BoardColor, _ points: [(CGFloat, CGFloat)]) {
    guard let first = points.first else { return }
    context.setFillColor(color.cg)
    context.beginPath()
    context.move(to: CGPoint(x: first.0, y: first.1))
    for point in points.dropFirst() { context.addLine(to: CGPoint(x: point.0, y: point.1)) }
    context.closePath()
    context.fillPath()
  }

  private func drawClockBox() {
    let rect = CGRect(x: layout.center - 242, y: 179, width: 484, height: 118)
    let r: CGFloat = 20
    let path = CGMutablePath()
    path.move(to: CGPoint(x: rect.minX, y: rect.minY))
    path.addLine(to: CGPoint(x: rect.maxX, y: rect.minY))
    path.addArc(
      tangent1End: CGPoint(x: rect.maxX, y: rect.maxY), tangent2End: CGPoint(x: rect.minX, y: rect.maxY),
      radius: r)
    path.addArc(
      tangent1End: CGPoint(x: rect.minX, y: rect.maxY), tangent2End: CGPoint(x: rect.minX, y: rect.minY),
      radius: r)
    path.closeSubpath()
    // A darker shade of team 1's colour (the default pink gives the OTSV maroon).
    context.setFillColor(state.homeColor.scaled(0.5).cg)
    context.addPath(path)
    context.fillPath()
    drawClock(state.clock, center: CGPoint(x: layout.center, y: 249), capHeight: 62)
  }

  private func drawLogo(at centerX: CGFloat) {
    guard let logo = OtsvLogos.image(for: state.logoUri) ?? OtsvAssets.logo else { return }
    let size = BoardLayout.logoWidth
    drawImage(logo, in: CGRect(x: centerX - size / 2, y: 25, width: size, height: size))
  }

  private func drawHomeScore() {
    drawText(
      String(frame.homeScore), center: CGPoint(x: layout.homeScoreX, y: 111), capHeight: 120,
      maxWidth: layout.scoreMaxWidth, color: Self.white)
  }

  private func drawAwayScore() {
    drawText(
      String(frame.awayScore), center: CGPoint(x: layout.awayScoreX, y: 111), capHeight: 120,
      maxWidth: layout.scoreMaxWidth, color: Self.white)
  }

  /// CGImage draws bottom-up: flip locally inside the y-down context.
  private func drawImage(_ image: CGImage, in rect: CGRect) {
    context.saveGState()
    context.translateBy(x: rect.minX, y: rect.maxY)
    context.scaleBy(x: 1, y: -1)
    context.draw(image, in: CGRect(x: 0, y: 0, width: rect.width, height: rect.height))
    context.restoreGState()
  }

  // MARK: Text

  private static func font(size: CGFloat) -> CTFont {
    if let descriptor = OtsvAssets.font {
      return CTFontCreateWithFontDescriptor(descriptor, size, nil)
    }
    return CTFontCreateWithName("AvenirNext-Bold" as CFString, size, nil)
  }

  private static func font(capHeight: CGFloat) -> CTFont {
    let reference = CTFontGetCapHeight(font(size: 100))
    return font(size: reference > 0 ? 100 * capHeight / reference : capHeight * 1.4)
  }

  private static func line(_ text: String, font: CTFont, color: BoardColor) -> CTLine {
    let attributes: [NSAttributedString.Key: Any] = [
      NSAttributedString.Key(kCTFontAttributeName as String): font,
      NSAttributedString.Key(kCTForegroundColorAttributeName as String): color.cg,
    ]
    return CTLineCreateWithAttributedString(
      NSAttributedString(string: text, attributes: attributes) as CFAttributedString)
  }

  private static func width(_ line: CTLine) -> CGFloat {
    CGFloat(CTLineGetTypographicBounds(line, nil, nil, nil))
  }

  /// Centred on the cap height; text that is too wide shrinks to fit.
  private func drawText(_ text: String, center: CGPoint, capHeight: CGFloat, maxWidth: CGFloat, color: BoardColor) {
    var font = Self.font(capHeight: capHeight)
    var line = Self.line(text, font: font, color: color)
    let full = Self.width(line)
    if full > maxWidth, full > 0 {
      font = Self.font(size: CTFontGetSize(font) * maxWidth / full)
      line = Self.line(text, font: font, color: color)
    }
    let width = Self.width(line)
    context.textPosition = CGPoint(x: center.x - width / 2, y: center.y + CTFontGetCapHeight(font) / 2)
    CTLineDraw(line, context)
  }

  /// Every digit sits in a cell of the same width so the clock does not jitter sideways.
  private func drawClock(_ text: String, center: CGPoint, capHeight: CGFloat) {
    let font = Self.font(capHeight: capHeight)
    let white = Self.white
    let digitCell = (0...9).map { Self.width(Self.line(String($0), font: font, color: white)) }.max() ?? 0
    let cells = text.map { ch -> (CTLine, CGFloat) in
      let line = Self.line(String(ch), font: font, color: white)
      return (line, ch.isNumber ? digitCell : Self.width(line))
    }
    var x = center.x - cells.reduce(0) { $0 + $1.1 } / 2
    let baseline = center.y + CTFontGetCapHeight(font) / 2
    for (line, cell) in cells {
      context.textPosition = CGPoint(x: x + (cell - Self.width(line)) / 2, y: baseline)
      CTLineDraw(line, context)
      x += cell
    }
  }
}

/// A board layer on HaishinKit's screen. Redrawn when its state changes, and on every frame
/// while it moves (the compositor invalidates it from `screen(_:willLayout:)`).
@ScreenActor
final class BoardScreenObject: ScreenObject {
  private(set) var state: BoardStateData
  private var goal: (side: GoalTimeline.Side, startedAt: CFTimeInterval, oldScore: Int)?
  private var stretch: CGFloat
  private var lastFrame: CFTimeInterval = 0

  init(id: String, state: BoardStateData) {
    self.state = state
    stretch = max(state.home, state.away) > 9 ? 1 : 0
    super.init(id: id)
    OtsvAssets.preload()
  }

  /// New totals: a higher score starts the GOAL animation, a lower one stops it.
  func update(_ next: BoardStateData) {
    let now = CACurrentMediaTime()
    for side in GoalTimeline.Side.allCases {
      let old = state.score(side)
      let new = next.score(side)
      if new > old, next.effects, goal == nil, OtsvAssets.sheet(side) != nil {
        goal = (side, now, old)
      } else if new < old, goal?.side == side {
        goal = nil
      }
    }
    guard next != state || goal != nil else { return }
    state = next
    invalidateLayout()
  }

  private var targetStretch: CGFloat {
    var home = state.home
    var away = state.away
    if let goal, CACurrentMediaTime() - goal.startedAt < 1 {
      if goal.side == .home { home = goal.oldScore } else { away = goal.oldScore }
    }
    return max(home, away) > 9 ? 1 : 0
  }

  var isAnimating: Bool { goal != nil || stretch != targetStretch }

  override func makeImage(_ renderer: some ScreenRenderer) -> CIImage? {
    guard !bounds.isEmpty else { return nil }
    let now = CACurrentMediaTime()
    let step = lastFrame > 0 ? min(now - lastFrame, 0.1) : 0
    lastFrame = now

    var timeline: GoalTimeline?
    var home = state.home
    var away = state.away
    if let goal {
      let t = GoalTimeline(time: max(0, now - goal.startedAt), side: goal.side)
      if t.isFinished {
        self.goal = nil
      } else {
        timeline = t
        if !t.showsNewScore {
          if goal.side == .home { home = goal.oldScore } else { away = goal.oldScore }
        }
      }
    }
    // The stretch to two-digit scores takes 0.4 s.
    let target: CGFloat = max(home, away) > 9 ? 1 : 0
    stretch =
      target > stretch
      ? min(stretch + CGFloat(step) / 0.4, 1) : max(stretch - CGFloat(step) / 0.4, target)
    let eased = stretch * stretch * (3 - 2 * stretch)

    let frame = OtsvBoardRenderer.Frame(
      state: state, homeScore: home, awayScore: away, stretch: eased, goal: timeline)
    guard
      let image = OtsvBoardRenderer.makeImage(frame, width: bounds.width, height: bounds.height)
    else { return nil }
    // Local coordinates: the renderer places this image at `bounds`.
    let ci = CIImage(cgImage: image)
    let extent = ci.extent
    return ci.transformed(
      by: .init(scaleX: bounds.width / extent.width, y: bounds.height / extent.height))
  }
}

/// PNGs of boards at rest for the editor: one file per layer id, the previous one is deleted.
enum BoardImageFiles {
  private static let lock = NSLock()
  private static var current: [String: URL] = [:]

  struct RenderError: LocalizedError {
    var errorDescription: String? { "Could not draw the scoreboard image" }
  }

  static func render(id: String, state: BoardStateData, width: CGFloat) throws -> String {
    let safe = id.filter { $0.isLetter || $0.isNumber || $0 == "-" || $0 == "_" }
    let url = FileManager.default.temporaryDirectory
      .appendingPathComponent("superlive-board-\(safe)-\(UUID().uuidString).png")
    guard OtsvBoardRenderer.writePNG(state, width: max(16, width), to: url) else {
      throw RenderError()
    }
    lock.lock()
    let previous = current[id]
    current[id] = url
    lock.unlock()
    if let previous { try? FileManager.default.removeItem(at: previous) }
    return url.absoluteString
  }
}
