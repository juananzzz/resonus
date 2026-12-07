package expo.modules.upnpcast

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class DidlTest {
  private fun track(isTranscoded: Boolean = false) = Track(
    url = "https://server.example/audio",
    mime = "audio/mpeg",
    title = "Test",
    artist = null,
    albumArtist = null,
    album = null,
    artworkUrl = null,
    durationSeconds = 180,
    isTranscoded = isTranscoded
  )

  @Test
  fun directMp3AdvertisesDlnaProfileAndByteSeeking() {
    val expected = "DLNA.ORG_PN=MP3;DLNA.ORG_OP=01;DLNA.ORG_CI=0;" +
      "DLNA.ORG_FLAGS=01700000000000000000000000000000"

    assertEquals(expected, Didl.audioContentFeatures(track()))
    assertTrue(Didl.forTrack(track()).contains("protocolInfo=\"http-get:*:audio/mpeg:$expected\""))
  }

  @Test
  fun transcodedMp3AdvertisesTranscodingAndTimeSeeking() {
    val expected = "DLNA.ORG_PN=MP3;DLNA.ORG_OP=10;DLNA.ORG_CI=1;" +
      "DLNA.ORG_FLAGS=01700000000000000000000000000000"

    assertEquals(expected, Didl.audioContentFeatures(track(isTranscoded = true)))
  }

  @Test
  fun unknownDurationDoesNotAdvertiseSeeking() {
    val withoutDuration = track().copy(durationSeconds = 0)

    assertTrue(Didl.audioContentFeatures(withoutDuration).contains("DLNA.ORG_OP=00;"))
  }
}
