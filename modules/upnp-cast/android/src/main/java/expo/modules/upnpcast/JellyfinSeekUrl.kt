package expo.modules.upnpcast

import java.net.URLDecoder
import java.net.URLEncoder
import java.nio.charset.StandardCharsets

internal object JellyfinSeekUrl {
  fun atPosition(track: Track, positionMs: Long): Track {
    if (!track.supportsStartTimeTicks) return track
    val baseUrl = track.seekBaseUrl ?: track.url
    val base = baseUrl.substringBefore('#')
    val fragment = baseUrl.substringAfter('#', "").takeIf { '#' in baseUrl }?.let { "#$it" } ?: ""
    val queryIndex = base.indexOf('?')
    val path = if (queryIndex < 0) base else base.substring(0, queryIndex)
    val query = if (queryIndex < 0) "" else base.substring(queryIndex + 1)
    val offset = positionMs.coerceAtLeast(0)
    if (offset == 0L) {
      return track.copy(url = baseUrl, positionOffsetMs = 0, seekBaseUrl = null)
    }
    val parameters = query.split('&').filter { it.isNotEmpty() }
      .filterNot { it.substringBefore('=').equals("StartTimeTicks", ignoreCase = true) }
      .toMutableList()
    if (!track.isTranscoded && !track.sourceContainer.isNullOrBlank()) {
      forceStreamCopy(parameters, track.sourceContainer)
    }
    val ticks = offset.coerceAtMost(Long.MAX_VALUE / TICKS_PER_MILLISECOND) * TICKS_PER_MILLISECOND
    parameters += "StartTimeTicks=$ticks"
    val url = buildString {
      append(path)
      if (parameters.isNotEmpty()) append('?').append(parameters.joinToString("&"))
      append(fragment)
    }
    return track.copy(
      url = url,
      positionOffsetMs = offset,
      seekBaseUrl = track.seekBaseUrl ?: track.url,
    )
  }

  private fun forceStreamCopy(parameters: MutableList<String>, sourceContainer: String) {
    // Without direct-play profiles Jellyfin uses the offset in its audio pipeline
    // instead of returning the original static file, and stream-copy avoids re-encoding.
    parameters.removeAll { decode(it.substringBefore('=')).equals("Container", ignoreCase = true) }
    setParameter(parameters, "TranscodingContainer", sourceContainer.removePrefix(".").lowercase())
    setParameter(parameters, "AudioCodec", "copy")
  }

  private fun setParameter(parameters: MutableList<String>, key: String, value: String) {
    val index = parameters.indexOfFirst {
      decode(it.substringBefore('=')).equals(key, ignoreCase = true)
    }
    val parameter = "${if (index >= 0) parameters[index].substringBefore('=') else key}=${encode(value)}"
    if (index >= 0) parameters[index] = parameter else parameters += parameter
  }

  private fun decode(value: String): String = URLDecoder.decode(value, StandardCharsets.UTF_8.name())

  private fun encode(value: String): String = URLEncoder.encode(value, StandardCharsets.UTF_8.name())

  private const val TICKS_PER_MILLISECOND = 10_000L
}
