package expo.modules.upnpcast

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class JellyfinSeekUrlTest {
  private val track = Track(
    url = "http://jellyfin.test/Audio/track/universal?ApiKey=token&Container=opus%2Cwebm%7Copus%2Cmp3%2Cflac%2Cwav&TranscodingContainer=mp3&AudioCodec=mp3&dlnaheaders=true",
    mime = "audio/mpeg",
    title = "Track",
    artist = null,
    albumArtist = null,
    album = null,
    artworkUrl = null,
    durationSeconds = 300,
    isTranscoded = true,
    supportsStartTimeTicks = true,
    sourceContainer = "flac",
  )

  @Test
  fun addsStartTimeTicksAndTracksTheOffset() {
    val result = JellyfinSeekUrl.atPosition(track, 12_345)

    assertEquals(
      "http://jellyfin.test/Audio/track/universal?ApiKey=token&Container=opus%2Cwebm%7Copus%2Cmp3%2Cflac%2Cwav&TranscodingContainer=mp3&AudioCodec=mp3&dlnaheaders=true&StartTimeTicks=123450000",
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

  @Test
  fun directSourceOffsetsUseStreamCopyInTheSourceContainer() {
    for (container in listOf("flac", "mp3", "wav", "m4a")) {
      val directTrack = track.copy(isTranscoded = false, sourceContainer = container)
      val result = JellyfinSeekUrl.atPosition(directTrack, 30_000)

      assertFalse(Regex("[?&]Container=").containsMatchIn(result.url))
      assertTrue(result.url.contains("TranscodingContainer=$container"))
      assertTrue(result.url.contains("AudioCodec=copy"))
      assertTrue(result.url.contains("StartTimeTicks=300000000"))
    }
  }

  @Test
  fun returningToTheBeginningRestoresTheOriginalDirectUrl() {
    val directTrack = track.copy(isTranscoded = false, sourceContainer = "flac")
    val offsetTrack = JellyfinSeekUrl.atPosition(directTrack, 30_000)

    assertEquals(directTrack.url, JellyfinSeekUrl.atPosition(offsetTrack, 0).url)
  }
}
