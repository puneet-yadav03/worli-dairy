package expo.modules.monotonicclock

import android.os.SystemClock
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class MonotonicClockModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("MonotonicClock")

    Function("getElapsedRealtimeMs") {
      SystemClock.elapsedRealtime().toDouble()
    }
  }
}
