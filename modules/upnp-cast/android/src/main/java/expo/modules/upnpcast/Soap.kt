package expo.modules.upnpcast

import android.util.Log
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.net.HttpURLConnection
import java.net.URL

object Services {
  const val AV_TRANSPORT = "urn:schemas-upnp-org:service:AVTransport:1"
  const val RENDERING_CONTROL = "urn:schemas-upnp-org:service:RenderingControl:1"
  const val QUEUE = "urn:schemas-sonos-com:service:Queue:1"
  const val ZONE_GROUP_TOPOLOGY = "urn:schemas-upnp-org:service:ZoneGroupTopology:1"
}

object Soap {
  const val TAG = "UpnpCast"

  private val PREFIXED_ERROR_CODE =
    Regex("<(?:[A-Za-z0-9_.-]+:)?errorCode\\b[^>]*>([^<]*)</(?:[A-Za-z0-9_.-]+:)?errorCode>")

  data class Result(val body: String?, val fault: String?, val failure: String? = null) {
    val ok: Boolean get() = body != null

    /** Why it was not done, for a report: the UPnP code, else what went wrong getting an answer. */
    val reason: String get() = errorCode ?: failure ?: "no code"

    /** UPnP error 701 "Transition not available": not now, while it is still busy with something. */
    val busy: Boolean get() = errorCode == "701"

    /**
     * Raw UPnP error code from the SOAP fault body, if any.
     *
     * The UPnP control namespace puts <u:errorCode> inside <u:UPnPError>, so the
     * element is normally namespace-prefixed and [Soap.argument] (which matches a
     * bare tag name) does not find it. Accept an optional prefix here.
     */
    val errorCode: String?
      get() = fault?.let { body ->
        PREFIXED_ERROR_CODE.find(body)?.groupValues?.get(1)?.let { Soap.unescape(it).trim() }
      }

    /** UPnP error 401 is Invalid Action: the service does not implement it. */
    val unsupportedAction: Boolean
      get() = errorCode == "401"

    /**
     * UPnP error 710 "Seek mode not supported": the renderer refuses this seek mode.
     * Several DLNA renderers (notably Yamaha MusicCast devices such as the WX-021)
     * only accept REL_TIME/ABS_TIME seeks once the transport is PLAYING, and answer
     * 710 to a seek issued right after SetAVTransportURI.
     */
    val seekModeUnsupported: Boolean
      get() = errorCode == "710"
  }

  suspend fun call(
    controlUrl: String,
    service: String,
    action: String,
    arguments: String = "",
    timeoutMs: Int = DEFAULT_TIMEOUT_MS
  ): Result = withContext(Dispatchers.IO) {
    val envelope = buildString {
      append("<?xml version=\"1.0\" encoding=\"utf-8\"?>")
      append("<s:Envelope xmlns:s=\"http://schemas.xmlsoap.org/soap/envelope/\" ")
      append("s:encodingStyle=\"http://schemas.xmlsoap.org/soap/encoding/\">")
      append("<s:Body><u:").append(action).append(" xmlns:u=\"").append(service).append("\">")
      append(arguments)
      append("</u:").append(action).append("></s:Body></s:Envelope>")
    }.toByteArray(Charsets.UTF_8)

    var connection: HttpURLConnection? = null
    try {
      connection = (URL(controlUrl).openConnection() as HttpURLConnection).apply {
        requestMethod = "POST"
        setRequestProperty("Content-Type", "text/xml; charset=\"utf-8\"")
        setRequestProperty("SOAPAction", "\"$service#$action\"")
        setRequestProperty("Connection", "close")
        connectTimeout = timeoutMs
        readTimeout = timeoutMs
        doOutput = true
        setFixedLengthStreamingMode(envelope.size)
      }
      connection.outputStream.use { it.write(envelope) }
      if (connection.responseCode == HttpURLConnection.HTTP_OK) {
        Result(connection.inputStream.bufferedReader().use { it.readText() }, null)
      } else {
        val fault = runCatching {
          connection.errorStream?.bufferedReader()?.use { it.readText() }
        }.getOrNull()
        Log.w(TAG, "$action refused (${connection.responseCode}): ${fault?.take(FAULT_LOG_CHARS)}")
        Result(null, fault, "HTTP ${connection.responseCode}")
      }
    } catch (e: Exception) {
      Log.w(TAG, "$action failed: ${e.javaClass.simpleName}: ${e.message}")
      Result(null, null, e.javaClass.simpleName)
    } finally {
      connection?.disconnect()
    }
  }

  suspend fun fetch(url: String, timeoutMs: Int = DEFAULT_TIMEOUT_MS): String? = withContext(Dispatchers.IO) {
    var connection: HttpURLConnection? = null
    try {
      connection = (URL(url).openConnection() as HttpURLConnection).apply {
        connectTimeout = timeoutMs
        readTimeout = timeoutMs
      }
      if (connection.responseCode != HttpURLConnection.HTTP_OK) null
      else connection.inputStream.bufferedReader().use { it.readText() }
    } catch (_: Exception) {
      null
    } finally {
      connection?.disconnect()
    }
  }

  fun argument(body: String?, name: String): String? {
    if (body == null) return null
    val open = Regex("<$name[^>]*>").find(body) ?: return null
    val start = open.range.last + 1
    val end = body.indexOf("</$name>", start)
    if (end < 0) return null
    return unescape(body.substring(start, end)).trim()
  }

  fun escape(text: String): String = buildString(text.length) {
    for (c in text) {
      when (c) {
        '&' -> append("&amp;")
        '<' -> append("&lt;")
        '>' -> append("&gt;")
        '"' -> append("&quot;")
        '\'' -> append("&apos;")
        else -> append(c)
      }
    }
  }

  fun unescape(text: String): String = text
    .replace("&lt;", "<")
    .replace("&gt;", ">")
    .replace("&quot;", "\"")
    .replace("&apos;", "'")
    .replace("&amp;", "&")

  const val DEFAULT_TIMEOUT_MS = 5000

  /** Longer than a command's: some renderers open the address before they answer. */
  const val LOAD_TIMEOUT_MS = 10_000

  /** Shorter than a command's: a poll that cannot get through should say so soon. */
  const val POLL_TIMEOUT_MS = 3000
  private const val FAULT_LOG_CHARS = 400
}
