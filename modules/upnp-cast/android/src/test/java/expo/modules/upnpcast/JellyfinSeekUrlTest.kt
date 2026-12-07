package expo.modules.upnpcast

import org.junit.Assert.assertEquals
import org.junit.Test

class JellyfinSeekUrlTest {
  private val track = Track(
    url = "http://jellyfin.test/Audio/track/universal?ApiKey=token&dlnaheaders=true",
    mime = "audio/mpeg",
    title = "Track",
    artist = null,
    albumArtist = null,
    album = null,
    artworkUrl = null,
    durationSeconds = 300,
    supportsStartTimeTicks = true,
  )

  @Test
  fun addsStartTimeTicksAndTracksTheOffset() {
    val result = JellyfinSeekUrl.atPosition(track, 12_345)

    assertEquals(
      "http://jellyfin.test/Audio/track/universal?ApiKey=token&dlnaheaders=true&StartTimeTicks=123450000",
      result.url,
    )
    assertEquals(12_345L, result.positionOffsetMs)
  }

  @Test
  fun replacesAnExistingOffsetAndRemovesItAtTheBeginning() {
    val offset = JellyfinSeekUrl.atPosition(track, 20_000)
    val replaced = JellyfinSeekUrl.atPosition(offset, 30_000)
    val beginning = JellyfinSeekUrl.atPosition(replaced, 0)

    assertEquals(1, Regex("StartTimeTicks=").findAll(replaced.url).count())
    assertEquals(track.url, beginning.url)
    assertEquals(0L, beginning.positionOffsetMs)
  }
}
