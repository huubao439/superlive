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
}
