import CoreImage
import CoreMedia
import Foundation
import HaishinKit
import UIKit

/// One overlay layer ready for the screen: decoded image plus geometry in fractions.
struct OverlayLayerData: Sendable {
  let id: String
  let image: CIImage?
  let x: CGFloat
  let y: CGFloat
  let w: CGFloat
  let h: CGFloat
  let visible: Bool
  let zIndex: Int
  let scrollSpeed: CGFloat?
  /// Engine-drawn scoreboard (OtsvBoard.swift); `image` is ignored when set.
  var board: BoardStateData? = nil
}

enum OverlayImageLoader {
  /// Decodes a file:// or data: URI into memory right away. view-shot deletes the previous PNG
  /// after handing us a new one, so the image must not be read lazily from disk later.
  /// A bare path (/var/...) is accepted too: URL(string:) would make it a scheme-less URL that
  /// Data(contentsOf:) cannot read, which once left every captured overlay silently empty.
  static func load(_ uri: String) -> CIImage? {
    let data: Data?
    if uri.hasPrefix("data:") {
      guard let range = uri.range(of: "base64,") else { return nil }
      data = Data(base64Encoded: String(uri[range.upperBound...]))
    } else if uri.hasPrefix("/") {
      data = try? Data(contentsOf: URL(fileURLWithPath: uri))
    } else if let url = URL(string: uri), url.isFileURL {
      data = try? Data(contentsOf: url)
    } else {
      NSLog("[SuperLive] overlay image URI not understood: %@", String(uri.prefix(80)))
      return nil
    }
    guard let data, let image = CIImage(data: data) else {
      NSLog("[SuperLive] overlay image could not be decoded: %@", String(uri.prefix(80)))
      return nil
    }
    return image
  }
}

/// Ticker strip: tiles the captured text image horizontally and scrolls it right-to-left.
/// HaishinKit caches each object's image until its layout is invalidated, so the compositor
/// invalidates this object on every frame (see `screen(_:willLayout:)`).
@ScreenActor
final class TickerScreenObject: ScreenObject {
  var tile: CIImage? {
    didSet { invalidateLayout() }
  }
  /// Frame widths per second.
  var speed: CGFloat = 0.08

  override func makeImage(_ renderer: some ScreenRenderer) -> CIImage? {
    guard let tile, !bounds.isEmpty, tile.extent.height > 0 else { return nil }
    let extent = tile.extent
    let scale = bounds.height / extent.height
    let tileW = extent.width * scale
    guard tileW > 1 else { return nil }
    let scaled = tile
      .transformed(by: .init(translationX: -extent.minX, y: -extent.minY))
      .transformed(by: .init(scaleX: scale, y: scale))
    let seconds = renderer.presentationTimeStamp.seconds
    let travelled = (seconds.isFinite ? seconds : 0) * speed * renderer.bounds.width
    let offset = CGFloat(travelled).truncatingRemainder(dividingBy: tileW)
    var output = CIImage.empty()
    var x = -offset
    while x < bounds.width {
      output = scaled.transformed(by: .init(translationX: x, y: 0)).composited(over: output)
      x += tileW
    }
    // Local coordinates: the renderer places this image at `bounds`.
    return output.cropped(to: CGRect(origin: .zero, size: bounds.size))
  }
}

/// Owns the overlay screen objects on HaishinKit's offscreen `Screen`. Everything here runs on
/// `ScreenActor`, the actor HaishinKit renders on, so changes never race with a frame.
@ScreenActor
final class OverlayCompositor {
  private var objects: [String: ScreenObject] = [:]
  private var order: [String] = []
  private var testSignal: TestSignalScreenObject?
  private var frameSize = CGSize(width: 1280, height: 720)
  private var layers: [OverlayLayerData] = []
  /// Full-frame "Be right back" card shown while the app leaves the foreground; always on top.
  private var beRightBack: ImageScreenObject?

  /// Created on the main actor by StreamEngine; all other work happens on ScreenActor.
  nonisolated init() {}

  func attach(to screen: Screen) {
    screen.delegate = self
  }

  /// Takes the overlays to a new mixer's screen (StreamEngine.retireMixer), as they are.
  func move(from old: Screen, to new: Screen) {
    old.delegate = nil
    let extras: [ScreenObject?] = [testSignal, beRightBack]
    for object in extras.compactMap({ $0 }) + Array(objects.values) {
      old.removeChild(object)
      object.invalidateLayout()
    }
    new.delegate = self
    new.size = frameSize
    if let testSignal { try? new.addChild(testSignal) }
    reorder(screen: new, force: true)
  }

  /// Output frame size in pixels; overlay geometry is relative to it.
  func setFrameSize(_ size: CGSize, screen: Screen) {
    frameSize = size
    screen.size = size
    testSignal?.size = size
    beRightBack?.size = size
    apply(layers, screen: screen)
  }

  /// Shows (image) or removes (nil) the full-frame "Be right back" card above everything.
  func setBeRightBack(_ image: CIImage?, screen: Screen) {
    if let image {
      let card = beRightBack ?? ImageScreenObject(id: "superlive.beRightBack")
      card.size = frameSize
      card.ciImage = image
      beRightBack = card
      raiseBeRightBack(screen: screen)
    } else if let card = beRightBack {
      screen.removeChild(card)
      beRightBack = nil
    }
  }

  /// Shows HaishinKit's moving test signal instead of the camera.
  func setTestSignal(_ enabled: Bool, screen: Screen) {
    if enabled, testSignal == nil {
      let signal = TestSignalScreenObject(id: "superlive.testSignal")
      signal.size = frameSize
      try? screen.addChild(signal)
      testSignal = signal
      // Overlays must stay above the test signal: re-add them on top.
      reorder(screen: screen, force: true)
    } else if !enabled, let signal = testSignal {
      screen.removeChild(signal)
      testSignal = nil
    }
  }

  /// Full replace of the overlay layers.
  func apply(_ newLayers: [OverlayLayerData], screen: Screen) {
    layers = newLayers
    let ids = Set(newLayers.map(\.id))
    for (id, object) in objects where !ids.contains(id) {
      screen.removeChild(object)
      objects[id] = nil
    }
    for layer in newLayers {
      // A scoreboard switched between a picture and an engine-drawn board needs a new object.
      if let existing = objects[layer.id], (existing is BoardScreenObject) != (layer.board != nil) {
        screen.removeChild(existing)
        objects[layer.id] = nil
      }
      let object = objects[layer.id] ?? makeObject(for: layer)
      configure(object, with: layer)
      objects[layer.id] = object
    }
    reorder(screen: screen, force: false)
  }

  /// Fast path for the clock tick: swap one layer's image only.
  func updateImage(id: String, image: CIImage?, screen: Screen) {
    guard let image else { return }
    if let index = layers.firstIndex(where: { $0.id == id }) {
      let old = layers[index]
      layers[index] = OverlayLayerData(
        id: old.id, image: image, x: old.x, y: old.y, w: old.w, h: old.h,
        visible: old.visible, zIndex: old.zIndex, scrollSpeed: old.scrollSpeed, board: old.board)
    }
    switch objects[id] {
    case let ticker as TickerScreenObject: ticker.tile = image
    case let picture as ImageScreenObject: picture.ciImage = image
    default: break
    }
  }

  /// Fast path for an engine-drawn scoreboard: new score / names / clock (may start a GOAL).
  func updateBoard(id: String, state: BoardStateData) {
    if let index = layers.firstIndex(where: { $0.id == id }) {
      layers[index].board = state
    }
    (objects[id] as? BoardScreenObject)?.update(state)
  }

  // MARK: Private

  private func makeObject(for layer: OverlayLayerData) -> ScreenObject {
    if let board = layer.board {
      return BoardScreenObject(id: "superlive.\(layer.id)", state: board)
    }
    return layer.scrollSpeed != nil
      ? TickerScreenObject(id: "superlive.\(layer.id)")
      : ImageScreenObject(id: "superlive.\(layer.id)")
  }

  private func configure(_ object: ScreenObject, with layer: OverlayLayerData) {
    // Absolute placement: top-left alignment + margins, explicit size, in output pixels.
    object.horizontalAlignment = .left
    object.verticalAlignment = .top
    object.layoutMargin = UIEdgeInsets(
      top: layer.y * frameSize.height, left: layer.x * frameSize.width, bottom: 0, right: 0)
    object.size = CGSize(width: layer.w * frameSize.width, height: layer.h * frameSize.height)
    // HaishinKit treats a zero size as "fill the parent": never let an empty layer cover the frame.
    object.isVisible = layer.visible && layer.w > 0 && layer.h > 0
    if let board = object as? BoardScreenObject, let state = layer.board {
      board.update(state)
    } else if let ticker = object as? TickerScreenObject {
      ticker.speed = layer.scrollSpeed ?? 0.08
      ticker.tile = layer.image
    } else if let picture = object as? ImageScreenObject {
      picture.ciImage = layer.image
    }
    object.invalidateLayout()
  }

  /// Keeps children in zIndex order (the screen draws children in insertion order).
  private func reorder(screen: Screen, force: Bool) {
    let sorted = layers.sorted { $0.zIndex < $1.zIndex }.map(\.id)
    guard force || sorted != order else {
      // Same order: make sure every object is on the screen.
      for id in sorted where objects[id]?.parent == nil {
        try? screen.addChild(objects[id])
      }
      raiseBeRightBack(screen: screen)
      return
    }
    for id in sorted {
      if let object = objects[id], object.parent != nil { screen.removeChild(object) }
    }
    for id in sorted {
      try? screen.addChild(objects[id])
    }
    order = sorted
    raiseBeRightBack(screen: screen)
  }

  private func raiseBeRightBack(screen: Screen) {
    guard let card = beRightBack else { return }
    if card.parent != nil { screen.removeChild(card) }
    try? screen.addChild(card)
  }
}

// HaishinKit's ScreenDelegate is not actor-annotated, but Screen calls it from ScreenActor while
// rendering each frame; @preconcurrency lets the ScreenActor-isolated method satisfy it (with a
// runtime isolation check).
extension OverlayCompositor: @preconcurrency ScreenDelegate {
  func screen(_ screen: Screen, willLayout time: CMTime) {
    // Re-render scrolling tickers every frame, and scoreboards while they animate.
    for object in objects.values where object.isVisible {
      if object is TickerScreenObject {
        object.invalidateLayout()
      } else if let board = object as? BoardScreenObject, board.isAnimating {
        board.invalidateLayout()
      }
    }
  }
}
