package expo.modules.upnpcast

import android.util.Log
import kotlinx.coroutines.delay
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.roundToInt

/**
 * A Google Cast device (Chromecast, Google TV, Nest speakers and groups),
 * spoken to directly, with no Google Play services in between.
 *
 * It plays through the receiver every Cast device has, which is handed an
 * address and fetches it by itself. What comes next is queued on the device,
 * so it goes from one song to the other with the phone asleep.
 */
internal class CastSession(private val address: String, private val port: Int) : Renderer {
  /** The app on the device's screen, ours or not. */
  private data class App(val id: String, val sessionId: String, val transportId: String, val idle: Boolean)

  @Volatile private var channel: CastChannel? = null
  @Volatile private var app: App? = null
  @Volatile private var volume: Int? = null
  @Volatile private var media: JSONObject? = null
  /** The receiver was started here: from then on, another app on screen has taken over. */
  @Volatile private var launched = false
  /** Where the last CONNECT went; a device forgets it with the connection. */
  @Volatile private var joinedTo: String? = null
  private var unanswered = 0

  override suspend fun open(): Boolean = connection() != null

  private suspend fun connection(): CastChannel? {
    channel?.takeUnless { it.closed }?.let { return it }
    joinedTo = null
    val opened = CastChannel.open(address, port, ::onMessage) ?: return null
    channel = opened
    unanswered = 0
    if (!opened.send(CastChannel.RECEIVER, CONNECTION, message("CONNECT"))) return null
    return if (receiverStatus(opened, COMMAND_MS)) opened else null
  }

  private fun drop() {
    channel?.close()
    channel = null
    joinedTo = null
  }

  private fun onMessage(message: CastMessage, json: JSONObject) {
    when (json.optString("type")) {
      "RECEIVER_STATUS" -> readReceiver(json)
      "MEDIA_STATUS" -> readMedia(json)
      // The app this was talking to is gone; who is there now is asked again.
      "CLOSE" -> if (message.source == app?.transportId) forgetApp()
    }
  }

  private fun forgetApp() {
    app = null
    media = null
    joinedTo = null
  }

  private fun readReceiver(json: JSONObject) {
    val status = json.optJSONObject("status") ?: return
    status.optJSONObject("volume")?.let { v ->
      if (v.has("level")) volume = (v.optDouble("level", 0.0) * 100).roundToInt()
    }
    val first = status.optJSONArray("applications")?.optJSONObject(0)
    val now = first?.let {
      App(it.optString("appId"), it.optString("sessionId"), it.optString("transportId"), it.optBoolean("isIdleScreen"))
    }
    if (now?.transportId != app?.transportId) {
      media = null
      joinedTo = null
    }
    app = now
  }

  private fun readMedia(json: JSONObject) {
    val status = json.optJSONArray("status")?.optJSONObject(0)
    val before = media
    // What has not changed is left out of the ones the device sends by itself.
    if (status != null && before != null && before.optInt("mediaSessionId") == status.optInt("mediaSessionId")) {
      for (key in listOf("media", "items", "currentItemId")) {
        if (!status.has(key) && before.has(key)) status.put(key, before.get(key))
      }
    }
    media = status
  }

  private fun message(type: String) = JSONObject().put("type", type)

  /** Counts requests with no answer: after two, the connection is taken for dead. */
  private fun answered(ok: Boolean): Boolean {
    if (ok) unanswered = 0 else if (++unanswered >= 2) drop()
    return ok
  }

  private suspend fun receiverStatus(on: CastChannel, timeoutMs: Long): Boolean =
    answered(on.request(CastChannel.RECEIVER, RECEIVER_NS, message("GET_STATUS"), timeoutMs) != null)

  /** The transport of our receiver app, once told we are there; null when it is not running. */
  private suspend fun joined(on: CastChannel): String? {
    val transport = app?.takeIf { it.id == PLAYER_APP }?.transportId?.takeIf(String::isNotEmpty) ?: return null
    if (joinedTo != transport) {
      if (!on.send(transport, CONNECTION, message("CONNECT"))) return null
      joinedTo = transport
    }
    return transport
  }

  private suspend fun launch(on: CastChannel): String? {
    joined(on)?.let {
      launched = true
      return it
    }
    val reply = on.request(CastChannel.RECEIVER, RECEIVER_NS, message("LAUNCH").put("appId", PLAYER_APP), LAUNCH_MS)
    if (reply == null || reply.optString("type") == "LAUNCH_ERROR") {
      Log.w(Soap.TAG, "Cast receiver did not start: ${reply?.optString("reason")}")
      return null
    }
    // A TV that was asleep can answer before the app is there to talk to.
    repeat(LAUNCH_CHECKS) {
      joined(on)?.let { transport ->
        launched = true
        return transport
      }
      delay(LAUNCH_CHECK_MS)
      receiverStatus(on, COMMAND_MS)
    }
    return null
  }

  private fun mediaFor(track: Track): JSONObject {
    val hls = track.url.substringBefore('?').endsWith(".m3u8", ignoreCase = true)
    val metadata = JSONObject().put("metadataType", MUSIC_TRACK).put("title", track.title)
    track.artist?.let { metadata.put("artist", it) }
    track.albumArtist?.let { metadata.put("albumArtist", it) }
    track.album?.let { metadata.put("albumName", it) }
    track.artworkUrl?.let { metadata.put("images", JSONArray().put(JSONObject().put("url", it))) }
    val media = JSONObject()
      .put("contentId", track.url)
      .put("contentUrl", track.url)
      .put("contentType", if (hls) "application/x-mpegURL" else track.mime)
      .put("streamType", if (track.durationSeconds > 0) "BUFFERED" else "LIVE")
      .put("metadata", metadata)
    if (track.durationSeconds > 0) media.put("duration", track.durationSeconds)
    return media
  }

  override suspend fun load(track: Track): Boolean = loadQueue(listOf(track), 0, true, 0, null)

  override suspend fun loadQueue(
    tracks: List<Track>,
    currentIndex: Int,
    autoplay: Boolean,
    positionMs: Long,
    playMode: String?,
  ): Boolean {
    val track = tracks.getOrNull(currentIndex) ?: return false
    val on = connection() ?: return false
    val transport = launch(on) ?: return false
    val reply = on.request(
      transport,
      MEDIA_NS,
      message("LOAD")
        .put("media", mediaFor(track))
        .put("autoplay", autoplay)
        .put("currentTime", positionMs / 1000.0),
      LOAD_MS,
    )
    val ok = reply?.optString("type") == "MEDIA_STATUS" &&
      !(media?.optString("playerState") == "IDLE" && media?.optString("idleReason") == "ERROR")
    if (!ok) Log.w(Soap.TAG, "Cast device refused the track: ${reply?.optString("type")}")
    return ok
  }

  /** A command for what is playing now; the answer's type tells how it went. */
  private suspend fun mediaCommand(type: String, fill: JSONObject.() -> Unit = {}): String? {
    val on = connection() ?: return null
    val transport = joined(on) ?: return null
    val session = media?.optInt("mediaSessionId", -1)?.takeIf { it >= 0 } ?: return null
    val request = message(type).put("mediaSessionId", session).apply(fill)
    val reply = on.request(transport, MEDIA_NS, request, COMMAND_MS)
    answered(reply != null)
    return reply?.optString("type")
  }

  override suspend fun setNextUri(track: Track): Renderer.NextUriResult {
    if (!dropQueued()) return Renderer.NextUriResult.FAILED
    val item = JSONObject().put("media", mediaFor(track)).put("autoplay", true).put("preloadTime", PRELOAD_SEC)
    return result(mediaCommand("QUEUE_INSERT") { put("items", JSONArray().put(item)) })
  }

  override suspend fun clearNextUri(): Renderer.NextUriResult =
    if (dropQueued()) Renderer.NextUriResult.ACCEPTED else Renderer.NextUriResult.FAILED

  private fun result(reply: String?) = when (reply) {
    "MEDIA_STATUS" -> Renderer.NextUriResult.ACCEPTED
    "INVALID_REQUEST" -> Renderer.NextUriResult.UNSUPPORTED
    else -> Renderer.NextUriResult.FAILED
  }

  /** Takes what is queued after the current track off the device. */
  private suspend fun dropQueued(): Boolean {
    val now = media ?: return false
    val items = now.optJSONArray("items") ?: return true
    val ids = (0 until items.length()).mapNotNull { items.optJSONObject(it)?.optInt("itemId", -1) }
    val after = ids.drop(ids.indexOf(now.optInt("currentItemId", -1)) + 1)
    if (after.isEmpty()) return true
    return mediaCommand("QUEUE_REMOVE") { put("itemIds", JSONArray(after)) } == "MEDIA_STATUS"
  }

  override suspend fun play(): Boolean = mediaCommand("PLAY") == "MEDIA_STATUS"

  override suspend fun pause(): Boolean = mediaCommand("PAUSE") == "MEDIA_STATUS"

  override suspend fun stop(): Boolean = mediaCommand("STOP") == "MEDIA_STATUS"

  override suspend fun seek(positionMs: Long): Boolean =
    mediaCommand("SEEK") { put("currentTime", positionMs / 1000.0) } == "MEDIA_STATUS"

  override suspend fun getVolume(timeoutMs: Int): Int? = volume

  override suspend fun setVolume(volume: Int): Boolean {
    val on = connection() ?: return false
    val level = JSONObject().put("level", volume.coerceIn(0, 100) / 100.0)
    return on.request(CastChannel.RECEIVER, RECEIVER_NS, message("SET_VOLUME").put("volume", level), COMMAND_MS)
      ?.optString("type") == "RECEIVER_STATUS"
  }

  override suspend fun state(timeoutMs: Int, extras: Boolean): Renderer.State? {
    val on = connection() ?: return null
    if ((extras || app == null) && !receiverStatus(on, timeoutMs.toLong())) return null
    val current = app
    if (launched && current != null && current.id != PLAYER_APP && !current.idle) {
      return Renderer.State("STOPPED", 0, 0, null, null, null, volume, takenOver = true)
    }
    // The receiver closes by itself after a while with nothing to play. Not a
    // session lost: Play starts it again where it was.
    val transport = joined(on) ?: return Renderer.State("STOPPED", 0, 0, null, null, null, volume)
    if (!answered(on.request(transport, MEDIA_NS, message("GET_STATUS"), timeoutMs.toLong()) != null)) return null
    val now = media
    val info = now?.optJSONObject("media")
    return Renderer.State(
      playbackState = playbackState(now?.optString("playerState"), now?.has("loadingItemId") == true),
      positionMs = ((now?.optDouble("currentTime", 0.0) ?: 0.0) * 1000).toLong(),
      durationMs = ((info?.optDouble("duration", 0.0)?.takeIf { it.isFinite() } ?: 0.0) * 1000).toLong(),
      trackNumber = null,
      playMode = null,
      currentUri = info?.optString("contentId")?.takeIf(String::isNotEmpty),
      volume = volume,
    )
  }

  override suspend fun refreshDescription(): Boolean {
    drop()
    return connection() != null
  }

  override suspend fun close(stopPlayback: Boolean) {
    val on = channel?.takeUnless { it.closed }
    val ours = app?.takeIf { it.id == PLAYER_APP }
    if (stopPlayback && launched && on != null && ours != null) {
      on.request(CastChannel.RECEIVER, RECEIVER_NS, message("STOP").put("sessionId", ours.sessionId), COMMAND_MS)
    }
    launched = false
    forgetApp()
    drop()
  }

  companion object {
    /** The Default Media Receiver, on every Cast device and open to any app. */
    private const val PLAYER_APP = "CC1AD845"
    private const val CONNECTION = "urn:x-cast:com.google.cast.tp.connection"
    private const val RECEIVER_NS = "urn:x-cast:com.google.cast.receiver"
    private const val MEDIA_NS = "urn:x-cast:com.google.cast.media"
    private const val MUSIC_TRACK = 3
    private const val PRELOAD_SEC = 20

    private const val COMMAND_MS = 5_000L
    private const val LOAD_MS = 15_000L
    private const val LAUNCH_MS = 20_000L
    private const val LAUNCH_CHECKS = 10
    private const val LAUNCH_CHECK_MS = 500L

    /** The device's word for its state, in the ones `TrackWatch` reads. */
    fun playbackState(playerState: String?, loadingNext: Boolean): String = when (playerState) {
      "PLAYING" -> TrackWatch.PLAYING
      "PAUSED" -> TrackWatch.PAUSED
      "BUFFERING", "LOADING" -> TrackWatch.TRANSITIONING
      else -> if (loadingNext) TrackWatch.TRANSITIONING else TrackWatch.STOPPED
    }
  }
}
