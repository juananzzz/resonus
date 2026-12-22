package expo.modules.upnpcast

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class DidlTest {
  private fun track(art: String?) = Track(
    url = "http://server/rest/stream.view?id=1",
    mime = "audio/flac",
    title = "Song",
    artist = "Artist",
    albumArtist = null,
    album = "Album",
    artworkUrl = art,
    durationSeconds = 180
  )

  @Test
  fun coverCarriesTheDlnaProfileAndItsNamespace() {
    val didl = Didl.forTrack(track("http://server/rest/getCoverArt.view?id=1&size=600"))
    assertTrue(didl.contains("xmlns:dlna=\"urn:schemas-dlna-org:metadata-1-0/\""))
    assertTrue(
      didl.contains(
        "<upnp:albumArtURI dlna:profileID=\"JPEG_TN\">" +
          "http://server/rest/getCoverArt.view?id=1&amp;size=600</upnp:albumArtURI>"
      )
    )
  }

  @Test
  fun noCoverWithoutAnHttpAddress() {
    assertFalse(Didl.forTrack(track(null)).contains("albumArtURI"))
    assertFalse(Didl.forTrack(track("file:///cover.jpg")).contains("albumArtURI"))
  }
}
