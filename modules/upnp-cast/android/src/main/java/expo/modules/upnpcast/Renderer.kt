package expo.modules.upnpcast

/**
 * What the module drives: a UPnP renderer (`RendererSession`) or a Google Cast
 * device (`CastSession`). The queue, the end of a track and a lost device are
 * worked out above this, the same for both. What only Sonos has answers no by
 * default.
 */
internal interface Renderer {
  enum class NextUriResult { ACCEPTED, UNSUPPORTED, FAILED }

  data class State(
    val playbackState: String,
    val positionMs: Long,
    val durationMs: Long,
    val trackNumber: Int?,
    val playMode: String?,
    val currentUri: String?,
    val volume: Int?,
    /** Another app is on the device now: said by the device, not worked out from what plays. */
    val takenOver: Boolean = false,
  )

  val isSonos: Boolean get() = false
  /** The device's own id for finding it again over UPnP; null when that is no way to find it. */
  val udn: String? get() = null
  val location: String get() = ""

  /** Gets the device ready to take commands. */
  suspend fun open(): Boolean = true
  /** Lets go of the device; `stopPlayback` when it is ours to silence. */
  suspend fun close(stopPlayback: Boolean) {
    if (stopPlayback) stop()
  }
  /** Tries to get a device that stopped answering back, where it was. */
  suspend fun refreshDescription(): Boolean
  suspend fun relocate(newLocation: String, newAddress: String): Boolean = false

  suspend fun load(track: Track): Boolean
  suspend fun loadQueue(tracks: List<Track>, currentIndex: Int, autoplay: Boolean, positionMs: Long, playMode: String?): Boolean
  suspend fun syncQueue(tracks: List<Track>, currentIndex: Int, positionMs: Long, playMode: String?): Boolean = false
  suspend fun setNextUri(track: Track): NextUriResult
  suspend fun clearNextUri(): NextUriResult
  suspend fun play(): Boolean
  suspend fun pause(): Boolean
  suspend fun stop(): Boolean
  suspend fun seek(positionMs: Long): Boolean
  suspend fun getVolume(timeoutMs: Int = Soap.DEFAULT_TIMEOUT_MS): Int?
  suspend fun setVolume(volume: Int): Boolean
  suspend fun state(timeoutMs: Int = Soap.POLL_TIMEOUT_MS, extras: Boolean = true): State?

  /** Why the last load was refused, for a report. */
  val refusal: String? get() = null

  suspend fun setPlayMode(playMode: String): Boolean = false
  suspend fun setCrossfadeMode(enabled: Boolean): Boolean = false
  suspend fun setSleepTimer(durationSeconds: Int): Boolean = false
  suspend fun join(target: Renderer): Boolean = false
  suspend fun ungroup(): Boolean = false
  fun invalidateCoordinatorTarget() {}
  fun resetQueueState() {}
}
