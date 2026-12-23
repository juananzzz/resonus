package expo.modules.upnpcast

/**
 * What one track has done on an ordinary renderer, poll after poll, and what
 * that adds up to: still going, ended, or stopped halfway.
 *
 * UPnP has no "track ended" event and no state for it. A renderer that reaches
 * the end of a song stops, or unloads it, or pauses on the last second, or
 * keeps saying PLAYING with the clock stuck at the end (#285). So the end is
 * read off the clock as much as off the state: a stop near the end, or a clock
 * that has not moved for a while near the end, whatever the state says.
 */
internal class TrackWatch(private val clock: () -> Long = System::currentTimeMillis) {
  enum class Verdict {
    /** Playing, paused, between tracks, or stopped by us: nothing to do. */
    NONE,
    /** The track is over and the next one is due. */
    ENDED,
    /** Stopped halfway, by nobody here: the renderer gave up on the stream or was told to stop by someone else. */
    INTERRUPTED,
  }

  /** PLAYING has been seen since the track was loaded: only then can it end. */
  var observedPlaying = false
    private set
  var lastPositionMs = 0L
    private set
  var lastDurationMs = 0L
    private set
  /** Consecutive polls that found the renderer stopped. */
  var stoppedPolls = 0
    private set

  /** The furthest the clock has got since it was last seen moving on. */
  private var peakPositionMs = -1L
  private var lastSeenPlayback = ""
  private var frozenSinceMs = 0L
  private var playingSeenAtMs = 0L
  /** How far the track can have got by the first poll that found it stopped. */
  private var reachedMs = 0L
  private var pastEndSinceMs = 0L

  fun reset(positionMs: Long = 0) {
    playingSeenAtMs = 0
    pastEndSinceMs = 0
    reachedMs = 0
    observedPlaying = false
    lastPositionMs = positionMs.coerceAtLeast(0)
    lastDurationMs = 0
    stoppedPolls = 0
    peakPositionMs = -1
    lastSeenPlayback = ""
    frozenSinceMs = 0
  }

  /** Takes one poll; `playback` is PLAYING, PAUSED, TRANSITIONING or STOPPED. */
  fun observe(playback: String, positionMs: Long, durationMs: Long) {
    if (positionMs > 0) lastPositionMs = positionMs
    if (durationMs > 0) lastDurationMs = durationMs
    if (playback == PLAYING) observedPlaying = true
    if (playback == STOPPED) stoppedPolls++ else if (playback != TRANSITIONING) stoppedPolls = 0

    // Polls can be missing for a long while (Wi-Fi napping, phone dozing), and
    // the last position seen then says nothing about where the stop happened.
    if (playback == STOPPED && stoppedPolls == 1) {
      reachedMs = lastPositionMs + if (playingSeenAtMs > 0) clock() - playingSeenAtMs else 0
    }
    if (playback != STOPPED) playingSeenAtMs = if (playback == PLAYING) clock() else 0

    // The clock is stuck for as long as it gets no further than it has been.
    // A clock that wobbles a second either way at the end, or a renderer that
    // goes back and forth between playing and loading there, is as stuck as
    // one that stands still, and counting either as moving kept the queue
    // there for good (#285). A jump back is a seek, and starts afresh.
    // Paused and sounding are told apart: a pause near the end, played again,
    // is not a track that has been over for as long as it was paused.
    val sounding = if (playback == PAUSED) PAUSED else PLAYING
    val movedOn = positionMs > peakPositionMs || positionMs < peakPositionMs - SEEK_BACK_MS
    if (playback == STOPPED || movedOn || sounding != lastSeenPlayback) {
      frozenSinceMs = 0
      peakPositionMs = positionMs
    } else if (frozenSinceMs == 0L) {
      frozenSinceMs = clock()
    }
    lastSeenPlayback = sounding
  }

  /** Forgets that the track was ever played, so the same stop is not acted on twice. */
  fun settle() {
    observedPlaying = false
    stoppedPolls = 0
    frozenSinceMs = 0
    pastEndSinceMs = 0
  }

  fun verdict(playback: String, expectedDurationMs: Long, stoppedByController: Boolean): Verdict {
    if (!observedPlaying || stoppedByController) return Verdict.NONE
    if (playback == STOPPED) {
      if (GenericQueueProgression.isNearEnd(maxOf(lastPositionMs, reachedMs), lastDurationMs, expectedDurationMs)) {
        endReason = "stop near the end"
        return Verdict.ENDED
      }
      return if (stoppedPolls >= INTERRUPTED_POLLS) Verdict.INTERRUPTED else Verdict.NONE
    }
    // Not stopped, yet the clock has stood still near the end for longer than
    // what is left to play: whatever the renderer says, the song is over. A
    // clock that is not known to be near any end is a stream buffering, and
    // is left alone.
    val reference = GenericQueueProgression.referenceDurationMs(lastDurationMs, expectedDurationMs)
    if (reference <= 0) return Verdict.NONE
    val sounding = playback != PAUSED
    // A clock that runs on past the song's own length: the server's, since a
    // renderer can guess one shorter than what it plays.
    val songMs = if (expectedDurationMs > 0) expectedDurationMs else lastDurationMs
    // For a while: the first polls after a load can still carry the last
    // song's clock.
    if (sounding && lastPositionMs >= songMs + PAST_END_MS) {
      if (pastEndSinceMs == 0L) pastEndSinceMs = clock()
      if (clock() - pastEndSinceMs >= STALLED_MS) {
        endReason = "clock past the end"
        return Verdict.ENDED
      }
    } else {
      pastEndSinceMs = 0
    }
    val frozenFor = if (frozenSinceMs == 0L) 0L else clock() - frozenSinceMs
    if (frozenFor < STALLED_MS) return Verdict.NONE
    if (lastPositionMs >= reference - STALLED_WINDOW_MS) {
      endReason = "clock stuck at the end"
      return Verdict.ENDED
    }
    // Stuck short of the window, for long enough that the song would be over
    // had the clock kept going. Not for a pause: one from the TV's own remote
    // can last any time.
    if (sounding && lastPositionMs + frozenFor >= reference + OVERDUE_MS) {
      endReason = "clock stuck short of the end"
      return Verdict.ENDED
    }
    return Verdict.NONE
  }

  /** How the last ENDED off the clock was read, for the diagnostics. */
  var endReason = ""
    private set

  companion object {
    const val PLAYING = "PLAYING"
    const val PAUSED = "PAUSED"
    const val TRANSITIONING = "TRANSITIONING"
    const val STOPPED = "STOPPED"

    /** Polls a stop in the middle of a song has to last before it counts. */
    const val INTERRUPTED_POLLS = 3

    /** How long a clock stuck near the end takes to count as the end. */
    const val STALLED_MS = 6_000L

    /** How near the end a stuck clock has to be. */
    const val STALLED_WINDOW_MS = 5_000L

    /** How far past the song's length a running clock has to get. */
    const val PAST_END_MS = 10_000L

    /** How long past the end a clock stuck short of it would have had to run. */
    const val OVERDUE_MS = 20_000L

    /** How far back the clock has to go to count as a seek rather than a wobble. */
    const val SEEK_BACK_MS = 2_500L

    /** The renderer's own words for its state, in the four above. */
    fun normalize(rendererState: String): String {
      val state = rendererState.trim().uppercase()
      return when {
        state == PLAYING -> PLAYING
        state == TRANSITIONING -> TRANSITIONING
        state.startsWith("PAUSED") -> PAUSED
        // A renderer that unloads the track when it ends reports no media
        // rather than stopped; for telling an end apart they are the same.
        else -> STOPPED
      }
    }
  }
}
