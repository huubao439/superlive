import ExpoModulesCore
import HaishinKit
import RTMPHaishinKit

// Expo Modules DSL: `definition()` describes what JS can call.
// `Function` runs synchronously on the JS thread; `AsyncFunction` returns a Promise
// and runs on a background queue by default.
//
// M3 build spike: this only proves HaishinKit links into the Expo app. The engine API follows.
public class SuperliveEngineModule: Module {
  public func definition() -> ModuleDefinition {
    // JS loads this with requireNativeModule('SuperliveEngine').
    Name("SuperliveEngine")

    Events("onStreamStatus", "onStreamStats")

    Function("hello") {
      // Touch both HaishinKit modules so a missing link shows up at build time.
      let protocols = RTMPConnection.supportedProtocols.sorted().joined(separator: "/")
      return "hello from Swift + HaishinKit (\(String(describing: MediaMixer.self)), \(protocols))"
    }

    AsyncFunction("ping") { () -> String in
      self.sendEvent("onStreamStatus", [
        "status": "idle",
        "message": "pong from Swift"
      ])
      return "pong"
    }
  }
}
