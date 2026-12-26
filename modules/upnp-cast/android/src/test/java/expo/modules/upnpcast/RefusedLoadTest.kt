package expo.modules.upnpcast

import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.util.Collections
import kotlin.concurrent.thread

/** A renderer that says no, and what is tried with it (#375). */
class RefusedLoadTest {
  private val calls = Collections.synchronizedList(mutableListOf<String>())
  private var server: ServerSocket? = null

  /** `answer` gives the UPnP error for an action and its body, or null to accept it. */
  private fun renderer(answer: (action: String, body: String) -> String?): RendererSession {
    val socket = ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"))
    server = socket
    thread(isDaemon = true) {
      while (!socket.isClosed) {
        val client = runCatching { socket.accept() }.getOrNull() ?: break
        client.use { reply(it, answer) }
      }
    }
    val base = "http://127.0.0.1:${socket.localPort}/"
    return RendererSession(
      "fake", "127.0.0.1", base,
      DeviceDescription(
        "LSX", null, null, "fake", null, base,
        listOf(DeviceDescription.Service(Services.AV_TRANSPORT, "/control"))
      )
    )
  }

  private fun reply(client: Socket, answer: (String, String) -> String?) {
    val input = client.getInputStream().bufferedReader(Charsets.ISO_8859_1)
    var action = ""
    var length = 0
    while (true) {
      val line = input.readLine() ?: return
      if (line.isEmpty()) break
      if (line.startsWith("SOAPAction", ignoreCase = true)) action = line.substringAfter('#').trim('"')
      if (line.startsWith("Content-Length", ignoreCase = true)) length = line.substringAfter(':').trim().toInt()
    }
    val body = CharArray(length)
    var read = 0
    while (read < length) read += input.read(body, read, length - read)
    calls += action
    val code = answer(action, String(body))
    val text = if (code == null) "<ok/>" else "<u:errorCode>$code</u:errorCode>"
    client.getOutputStream().write(
      "HTTP/1.1 ${if (code == null) "200 OK" else "500 Error"}\r\nContent-Length: ${text.length}\r\nConnection: close\r\n\r\n$text"
        .toByteArray()
    )
  }

  @After fun stop() { server?.close() }

  private val track = Track("http://server/rest/stream.view?id=1", "audio/flac", "Song", null, null, null, null, 180)

  private fun load(session: RendererSession) =
    runBlocking { session.loadQueue(listOf(track), 0, autoplay = true, positionMs = 0, playMode = null) }

  @Test fun aRendererThatTakesItSeesNothingNew() {
    val session = renderer { _, body -> if (body.contains("DLNA.ORG")) "716" else null }
    assertTrue(load(session))
    assertEquals(listOf("SetAVTransportURI", "Play"), calls)
    assertNull(session.refusal)
  }

  @Test fun oneThatWantsTheDlnaDetailsGetsThemAndKeepsGettingThem() {
    val session = renderer { action, body ->
      if (action == "SetAVTransportURI" && !body.contains("DLNA.ORG_OP=01")) "714" else null
    }
    assertTrue(load(session))
    calls.clear()
    assertTrue(load(session))
    assertEquals(listOf("SetAVTransportURI", "Play"), calls)
  }

  @Test fun playIsTriedAgainWhileItIsBusy() {
    var plays = 0
    val session = renderer { action, _ -> if (action == "Play" && ++plays < 3) "701" else null }
    assertTrue(load(session))
    assertEquals(3, plays)
  }

  @Test fun aRefusalSaysWhatWasTried() {
    val address = renderer { action, _ -> if (action == "SetAVTransportURI") "716" else null }
    assertFalse(load(address))
    assertEquals("address (plain 716, plain 716, dlna 716, none 716)", address.refusal)
    server?.close()
    val play = renderer { action, _ -> if (action == "Play") "704" else null }
    assertFalse(load(play))
    assertEquals("play (704)", play.refusal)
  }
}
