package expo.modules.upnpcast

internal object JellyfinSeekUrl {
  fun atPosition(track: Track, positionMs: Long): Track {
    if (!track.supportsStartTimeTicks) return track
    val base = track.url.substringBefore('#')
    val fragment = track.url.substringAfter('#', "").takeIf { '#' in track.url }?.let { "#$it" } ?: ""
    val queryIndex = base.indexOf('?')
    val path = if (queryIndex < 0) base else base.substring(0, queryIndex)
    val query = if (queryIndex < 0) "" else base.substring(queryIndex + 1)
    val parameters = query.split('&').filter { it.isNotEmpty() }
      .filterNot { it.substringBefore('=').equals("StartTimeTicks", ignoreCase = true) }
      .toMutableList()
    val offset = positionMs.coerceAtLeast(0)
    if (offset > 0) {
      val ticks = offset.coerceAtMost(Long.MAX_VALUE / TICKS_PER_MILLISECOND) * TICKS_PER_MILLISECOND
      parameters += "StartTimeTicks=$ticks"
    }
    val url = buildString {
      append(path)
      if (parameters.isNotEmpty()) append('?').append(parameters.joinToString("&"))
      append(fragment)
    }
    return track.copy(url = url, positionOffsetMs = offset)
  }

  private const val TICKS_PER_MILLISECOND = 10_000L
}
