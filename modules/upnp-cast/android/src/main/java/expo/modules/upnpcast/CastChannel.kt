package expo.modules.upnpcast

import android.annotation.SuppressLint
import android.util.Log
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONObject
import java.net.InetSocketAddress
import java.net.Socket
import java.security.SecureRandom
import java.security.cert.X509Certificate
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLSocket
import javax.net.ssl.X509TrustManager
import kotlin.concurrent.thread

/**
 * The open connection to a Cast device: requests out, their answers matched by
 * id, and whatever the device says by itself handed to `onMessage`.
 */
internal class CastChannel private constructor(
  private val socket: SSLSocket,
  private val onMessage: (CastMessage, JSONObject) -> Unit,
) {
  private val waiting = ConcurrentHashMap<Int, CompletableDeferred<JSONObject>>()
  private val nextId = AtomicInteger(1)

  @Volatile
  var closed = false
    private set

  private fun start() {
    thread(isDaemon = true, name = "cast-reader") {
      try {
        val input = socket.inputStream
        while (!closed) receive(CastMessage.read(input))
      } catch (e: Exception) {
        if (!closed) Log.d(Soap.TAG, "Cast connection ended: ${e.message}")
      } finally {
        close()
      }
    }
    // The device drops a sender it has not heard from for a while.
    thread(isDaemon = true, name = "cast-heartbeat") {
      try {
        while (!closed) {
          Thread.sleep(HEARTBEAT_MS)
          write(CastMessage(SENDER, RECEIVER, HEARTBEAT, "{\"type\":\"PING\"}"))
        }
      } catch (_: Exception) {
        close()
      }
    }
  }

  private fun receive(message: CastMessage) {
    if (message.namespace == HEARTBEAT) {
      if (message.payload.contains("PING")) {
        write(CastMessage(SENDER, message.source, HEARTBEAT, "{\"type\":\"PONG\"}"))
      }
      return
    }
    val json = try {
      JSONObject(message.payload)
    } catch (_: Exception) {
      return
    }
    onMessage(message, json)
    // Says a launch is waiting on the TV, not how it went: that comes after,
    // under the same id.
    if (json.optString("type") == "LAUNCH_STATUS") return
    waiting.remove(json.optInt("requestId", 0))?.complete(json)
  }

  @Synchronized
  private fun write(message: CastMessage) {
    socket.outputStream.run {
      write(message.frame())
      flush()
    }
  }

  suspend fun send(destination: String, namespace: String, payload: JSONObject): Boolean =
    withContext(Dispatchers.IO) {
      try {
        write(CastMessage(SENDER, destination, namespace, payload.toString()))
        true
      } catch (_: Exception) {
        close()
        false
      }
    }

  /** Sends a request and waits for its answer; null when there was none. */
  suspend fun request(destination: String, namespace: String, payload: JSONObject, timeoutMs: Long): JSONObject? {
    val id = nextId.getAndIncrement()
    val answer = CompletableDeferred<JSONObject>()
    waiting[id] = answer
    return try {
      if (!send(destination, namespace, payload.put("requestId", id))) return null
      withTimeoutOrNull(timeoutMs) { answer.await() }?.takeIf { it.length() > 0 }
    } finally {
      waiting.remove(id)
    }
  }

  fun close() {
    if (closed) return
    closed = true
    runCatching { socket.close() }
    // Nobody is left to answer these.
    waiting.values.forEach { it.complete(JSONObject()) }
  }

  companion object {
    const val SENDER = "sender-0"
    const val RECEIVER = "receiver-0"
    private const val HEARTBEAT = "urn:x-cast:com.google.cast.tp.heartbeat"
    private const val HEARTBEAT_MS = 5_000L
    private const val CONNECT_MS = 5_000

    /**
     * Cast devices sign their own certificate, a new one every few days, so
     * there is no authority to check it against. Only for this connection.
     */
    @SuppressLint("CustomX509TrustManager", "TrustAllX509TrustManager")
    private object SelfSigned : X509TrustManager {
      override fun checkClientTrusted(chain: Array<X509Certificate>?, authType: String?) = Unit
      override fun checkServerTrusted(chain: Array<X509Certificate>?, authType: String?) = Unit
      override fun getAcceptedIssuers(): Array<X509Certificate> = emptyArray()
    }

    suspend fun open(address: String, port: Int, onMessage: (CastMessage, JSONObject) -> Unit): CastChannel? =
      withContext(Dispatchers.IO) {
        val plain = Socket()
        try {
          plain.connect(InetSocketAddress(address, port), CONNECT_MS)
          plain.soTimeout = CONNECT_MS
          val context = SSLContext.getInstance("TLS").apply { init(null, arrayOf(SelfSigned), SecureRandom()) }
          val socket = context.socketFactory.createSocket(plain, address, port, true) as SSLSocket
          socket.startHandshake()
          socket.soTimeout = 0
          CastChannel(socket, onMessage).apply { start() }
        } catch (e: Exception) {
          Log.w(Soap.TAG, "Could not connect to the Cast device: ${e.message}")
          runCatching { plain.close() }
          null
        }
      }
  }
}
