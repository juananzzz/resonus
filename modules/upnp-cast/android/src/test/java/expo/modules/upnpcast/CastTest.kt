package expo.modules.upnpcast

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException

class CastTest {
  @Test
  fun writesTheWireFormat() {
    val expected = byteArrayOf(0, 0, 0, 16, 0x08, 0, 0x12, 1, 'a'.code.toByte(), 0x1a, 1, 'b'.code.toByte(), 0x22, 1, 'c'.code.toByte(), 0x28, 0, 0x32, 0)
    // 2 + 3 + 3 + 3 + 2 + 2 bytes of body
    expected[3] = 15
    assertArrayEquals(expected, CastMessage("a", "b", "c", "").frame())
  }

  @Test
  fun readsBackWhatItWrites() {
    // Long enough for a length of two bytes, with letters of two and three.
    val sent = CastMessage("sender-0", "web-1", "urn:x", "{\"t\":\"" + "ñ音".repeat(200) + "\"}")
    val stream = (sent.frame() + sent.frame()).inputStream()
    assertEquals(sent, CastMessage.read(stream))
    assertEquals(sent, CastMessage.read(stream))
  }

  @Test
  fun skipsFieldsItDoesNotKnowAndRefusesBrokenOnes() {
    val body = CastMessage("a", "b", "c", "d").frame().drop(4).toByteArray()
    assertEquals("d", CastMessage.parse(body + byteArrayOf(0x40, 1)).payload)
    assertThrows(IOException::class.java) { CastMessage.parse(body.copyOf(body.size - 1)) }
    assertThrows(IOException::class.java) { CastMessage.read(byteArrayOf(0x7f, 0, 0, 0).inputStream()) }
  }

  @Test
  fun readsAnAnnouncement() {
    val tv = CastDevice.from("Chromecast-1", mapOf("id" to "1", "fn" to "Salón", "md" to "Chromecast", "ca" to "463365"), "10.0.0.2", 8009)
    assertEquals("Salón", tv.name)
    assertTrue(tv.hasScreen)
    val group = CastDevice.from("Group-2", mapOf("md" to "Google Cast Group", "ca" to "2052"), "10.0.0.2", 42000)
    assertEquals("Group-2", group.id)
    assertFalse(group.hasScreen)
  }

  @Test
  fun tellsLoadingTheNextTrackFromAStop() {
    assertEquals(TrackWatch.STOPPED, CastSession.playbackState("IDLE", false))
    assertEquals(TrackWatch.TRANSITIONING, CastSession.playbackState("IDLE", true))
    assertEquals(TrackWatch.TRANSITIONING, CastSession.playbackState("BUFFERING", false))
    assertEquals(TrackWatch.STOPPED, CastSession.playbackState(null, false))
  }
}
