package expo.modules.backgroundbeat

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * A beat every so often, for JS to live by while its own timers are stopped.
 *
 * React Native stops them in the background. While music plays the player's
 * status does the job, but with it paused nothing reaches JS, and a phone in a
 * paused Jam would never hear that it goes on. Events do get through.
 *
 * The wake lock keeps the processor from sleeping between beats. It is only
 * held in between `start` and `stop`, and lets go by itself after `maxMs`.
 */
class BackgroundBeatModule : Module() {
  private val handler = Handler(Looper.getMainLooper())
  private var lock: PowerManager.WakeLock? = null
  private var everyMs = 0L
  private var endsAt = 0L

  private val beat = object : Runnable {
    override fun run() {
      if (System.currentTimeMillis() >= endsAt) {
        stop()
        return
      }
      sendEvent("beat")
      handler.postDelayed(this, everyMs)
    }
  }

  private fun start(every: Long, max: Long) {
    stop()
    everyMs = every.coerceAtLeast(500)
    endsAt = System.currentTimeMillis() + max
    runCatching {
      val pm = appContext.reactContext?.getSystemService(Context.POWER_SERVICE) as? PowerManager
      lock = pm?.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "resonus:jam")?.apply {
        setReferenceCounted(false)
        acquire(max)
      }
    }
    handler.postDelayed(beat, everyMs)
  }

  private fun stop() {
    handler.removeCallbacks(beat)
    runCatching { lock?.takeIf { it.isHeld }?.release() }
    lock = null
  }

  override fun definition() = ModuleDefinition {
    Name("BackgroundBeat")

    Events("beat")

    Function("start") { everyMs: Double, maxMs: Double ->
      handler.post { start(everyMs.toLong(), maxMs.toLong()) }
      Unit
    }

    Function("stop") {
      handler.post { stop() }
      Unit
    }

    OnDestroy {
      handler.post { stop() }
    }
  }
}
