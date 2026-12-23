package expo.modules.discordpresence

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.Process
import com.discord.socialsdk.rpc.IDiscordRpcCallback
import com.discord.socialsdk.rpc.IDiscordRpcConnection
import com.discord.socialsdk.rpc.IDiscordRpcService
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject

/**
 * The song playing, shown on the user's Discord profile through the Discord
 * app on the same phone: the binder service its Social SDK talks to, as worked
 * out by antisocialcord (see THIRD_PARTY_NOTICES.md). No account or token goes
 * through here, only an application id.
 *
 * Connects on the first activity, sends what is pending once Discord says it
 * is ready, and lets go a minute after the activity clears. Everything runs on
 * the main thread; binder callbacks are posted to it.
 */
class DiscordPresenceModule : Module() {
  private val main = Handler(Looper.getMainLooper())
  private var appId: Long? = null
  private var bound = false
  private var ready = false
  private var connection: IDiscordRpcConnection? = null
  /** The latest frame not yet sent: an older one is never worth sending. */
  private var pending: String? = null
  /** The last status sent out, so the same one is not sent twice. */
  private var status: String = "idle"
  private val release = Runnable { disconnect() }
  private val giveUp = Runnable {
    if (!ready) {
      status("noAnswer")
      disconnect()
    }
  }

  private val context: Context?
    get() = appContext.reactContext?.applicationContext

  override fun definition() = ModuleDefinition {
    Name("DiscordPresence")

    // How far this got, for the line in Settings. Everything here either works
    // or does nothing at all, and the one it did was impossible to tell from
    // the outside: a switch turned on and answered by silence is what #369 was
    // reported as, with nothing to say beyond "not working".
    Events("onStatus")

    Function("isInstalled") { context?.let { serviceIntent(it) } != null }

    Function("setActivity") { id: String, activity: Map<String, Any?> ->
      val frame = frame(activity)
      main.post { set(id.toLongOrNull(), frame) }
    }

    Function("clear") {
      main.post { clear() }
    }

    OnDestroy {
      main.post { disconnect() }
    }
  }

  /** Says it once: the same status twice running is not news. */
  private fun status(value: String) {
    if (status == value) return
    status = value
    runCatching { sendEvent("onStatus", mapOf("status" to value)) }
  }

  private fun set(id: Long?, frame: String) {
    if (id == null) {
      status("noId")
      return
    }
    main.removeCallbacks(release)
    if (appId != null && appId != id) disconnect()
    appId = id
    pending = frame
    flush()
  }

  private fun clear() {
    pending = null
    if (ready) send(frame(null))
    // Not keeping Discord bound for nothing while paused.
    main.removeCallbacks(release)
    main.postDelayed(release, RELEASE_AFTER_MS)
  }

  private fun flush() {
    val frame = pending ?: return
    if (ready) {
      if (send(frame)) pending = null
    } else {
      connect()
    }
  }

  private fun send(frame: String): Boolean =
    try {
      connection?.sendFrame(frame)
      connection != null
    } catch (_: Exception) {
      false
    }

  private fun connect() {
    if (bound) return
    val ctx = context ?: return
    // No Discord on the phone to bind to, which is the one cause the person
    // can do something about without being told anything else.
    val intent = serviceIntent(ctx) ?: run {
      status("noDiscord")
      return
    }
    bound =
      try {
        ctx.bindService(intent, service, Context.BIND_AUTO_CREATE)
      } catch (_: SecurityException) {
        false
      }
    if (!bound) {
      status("noDiscord")
      return
    }
    status("connecting")
    main.removeCallbacks(giveUp)
    main.postDelayed(giveUp, CONNECT_TIMEOUT_MS)
  }

  private fun disconnect() {
    main.removeCallbacks(giveUp)
    main.removeCallbacks(release)
    runCatching { connection?.disconnect() }
    connection = null
    ready = false
    if (bound) {
      runCatching { context?.unbindService(service) }
      bound = false
    }
    // Only over a connection that was up or on its way: a disconnect that ends
    // a failure must not overwrite the reason it failed.
    if (status == "connected" || status == "connecting") status("idle")
  }

  private val service =
    object : ServiceConnection {
      override fun onServiceConnected(name: ComponentName?, binder: IBinder?) {
        main.post {
          val id = appId
          val rpc = IDiscordRpcService.Stub.asInterface(binder)
          connection = if (id == null) null else runCatching { rpc.connect(id, RPC_VERSION, callback) }.getOrNull()
          if (connection == null) {
            // Discord is there and took the bind, but would not open a session
            // for this application id. From the outside that is the same as
            // never answering, and it reads the same in Settings.
            status("noAnswer")
            disconnect()
          }
        }
      }

      override fun onServiceDisconnected(name: ComponentName?) {
        // Still bound: Android brings it back and Discord says READY again.
        main.post {
          connection = null
          ready = false
        }
      }
    }

  private val callback =
    object : IDiscordRpcCallback.Stub() {
      override fun onFrame(str: String?) {
        val json = runCatching { JSONObject(str ?: return) }.getOrNull() ?: return
        if (json.optString("cmd") == "DISPATCH" && json.optString("evt") == "READY") {
          main.post {
            ready = true
            main.removeCallbacks(giveUp)
            status("connected")
            flush()
          }
        }
      }

      override fun onClose(i: Int, str: String?) {
        main.post { disconnect() }
      }
    }

  private fun serviceIntent(ctx: Context): Intent? =
    DISCORD_PACKAGES.map { Intent(SERVICE_ACTION).setPackage(it) }
      .firstOrNull { ctx.packageManager.resolveService(it, 0) != null }

  /** A SET_ACTIVITY frame; a null activity clears it. */
  private fun frame(a: Map<String, Any?>?): String {
    val activity =
      a?.let {
        JSONObject().apply {
          put("name", field(it["name"]) ?: "Resonus")
          put("type", LISTENING)
          // What the member list says beside the name: "Listening to <title>",
          // "<artist>", or the app's own name. The title is `details` and the
          // artist `state` below, so these pick between lines already sent.
          put(
            "status_display_type",
            when (it["display"] as? String) {
              "artist" -> DISPLAY_STATE
              "app" -> DISPLAY_NAME
              else -> DISPLAY_DETAILS
            },
          )
          field(it["title"])?.let { v -> put("details", v) }
          field(it["artist"])?.let { v -> put("state", v) }
          val start = (it["start"] as? Number)?.toLong()
          val end = (it["end"] as? Number)?.toLong()
          if (start != null && end != null) put("timestamps", JSONObject().put("start", start).put("end", end))
          val image = imageField(it["image"])
          val album = field(it["album"])
          if (image != null || album != null) {
            put(
              "assets",
              JSONObject().apply {
                image?.let { v -> put("large_image", v) }
                album?.let { v -> put("large_text", v) }
              },
            )
          }
        }
      }
    val args = JSONObject().put("pid", Process.myPid()).put("activity", activity ?: JSONObject.NULL)
    return JSONObject().put("cmd", "SET_ACTIVITY").put("args", args).toString()
  }

  /** Discord takes 2 to 128 characters. */
  private fun field(v: Any?): String? {
    val s = (v as? String)?.trim().orEmpty()
    if (s.isEmpty()) return null
    return s.padEnd(2, ' ').take(128)
  }

  /** Discord takes image URLs up to 300 characters; a cut one never loads, so it goes. */
  private fun imageField(v: Any?): String? {
    val s = (v as? String)?.trim().orEmpty()
    return s.takeIf { it.isNotEmpty() && it.length <= MAX_IMAGE_URL }
  }

  private companion object {
    const val SERVICE_ACTION = "com.discord.socialsdk.rpc.IDiscordRpcService"
    /** The official app first, then the client mods antisocialcord knows of. */
    val DISCORD_PACKAGES = listOf("com.discord", "app.revenge", "cocobo1.pupu.app")
    const val RPC_VERSION = "1"
    const val MAX_IMAGE_URL = 300
    const val LISTENING = 2
    /** Discord's `status_display_type`: which line names the activity. */
    const val DISPLAY_NAME = 0
    const val DISPLAY_STATE = 1
    const val DISPLAY_DETAILS = 2
    const val CONNECT_TIMEOUT_MS = 15_000L
    const val RELEASE_AFTER_MS = 60_000L
  }
}
