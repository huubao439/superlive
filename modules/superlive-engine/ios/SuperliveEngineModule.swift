import ExpoModulesCore

// Expo Modules DSL: `definition()` describes what JS can call.
// `Function` runs synchronously on the JS thread; `AsyncFunction` returns a Promise
// and runs on a background queue by default.
public class SuperliveEngineModule: Module {
  public func definition() -> ModuleDefinition {
    // JS loads this with requireNativeModule('SuperliveEngine').
    Name("SuperliveEngine")

    Events("onStreamStatus", "onStreamStats")

    Function("hello") {
      return "hello from Swift"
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
