package expo.modules.superliveengine

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Expo Modules DSL: `definition()` describes what JS can call.
// `Function` runs synchronously on the JS thread; `AsyncFunction` returns a Promise
// and runs on a background thread by default.
class SuperliveEngineModule : Module() {
  override fun definition() = ModuleDefinition {
    // JS loads this with requireNativeModule('SuperliveEngine').
    Name("SuperliveEngine")

    Events("onStreamStatus", "onStreamStats", "onDeviceStatus")

    Function("hello") {
      "hello from Kotlin"
    }

    AsyncFunction("ping") {
      sendEvent(
        "onStreamStatus",
        mapOf("status" to "idle", "message" to "pong from Kotlin")
      )
      "pong"
    }
  }
}
