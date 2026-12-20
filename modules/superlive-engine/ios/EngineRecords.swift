import ExpoModulesCore

// Records are typed JS objects: Expo converts the JS argument into these structs field by field.
// They mirror `VideoConfig` and `OverlayLayer` in src/SuperliveEngine.types.ts.

struct VideoConfigRecord: Record {
  @Field var width: Int = 1280
  @Field var height: Int = 720
  @Field var fps: Int = 30
  @Field var bitrateKbps: Int = 2500
  /// "landscape" | "portrait"
  @Field var orientation: String = "landscape"
  /// "camera" | "testPattern"
  @Field var source: String = "camera"
}

struct ScrollRecord: Record {
  /// Frame widths per second.
  @Field var speed: Double = 0.08
}

struct OverlayLayerRecord: Record {
  @Field var id: String = ""
  /// file:// PNG written by react-native-view-shot (or a data: URI).
  @Field var uri: String = ""
  /// Top-left position and size as fractions (0..1) of the output frame.
  @Field var x: Double = 0
  @Field var y: Double = 0
  @Field var w: Double = 0
  @Field var h: Double = 0
  @Field var visible: Bool = true
  @Field var zIndex: Int = 0
  @Field var scroll: ScrollRecord? = nil
  @Field var board: BoardRecord? = nil
}

/// Mirrors `BoardState`: an engine-drawn scoreboard (OtsvBoard.swift).
struct BoardRecord: Record {
  @Field var design: String = "otsv"
  @Field var home: Int = 0
  @Field var away: Int = 0
  @Field var homeName: String = "OTSV"
  @Field var awayName: String = ""
  @Field var homeColor: String = "#bb0e68"
  @Field var awayColor: String = "#ef0107"
  @Field var awayTextColor: String = "#ffffff"
  @Field var clock: String = "00:00"
  @Field var effects: Bool = true
  @Field var logoUri: String = ""

  var data: BoardStateData {
    BoardStateData(
      home: max(0, min(99, home)),
      away: max(0, min(99, away)),
      homeName: homeName,
      awayName: awayName,
      homeColor: BoardColor(hex: homeColor, fallback: 0xBB0E68),
      awayColor: BoardColor(hex: awayColor, fallback: 0xEF0107),
      awayTextColor: BoardColor(hex: awayTextColor, fallback: 0xFFFFFF),
      clock: clock,
      effects: effects,
      logoUri: logoUri)
  }
}
