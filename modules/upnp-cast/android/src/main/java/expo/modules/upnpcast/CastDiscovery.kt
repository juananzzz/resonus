package expo.modules.upnpcast

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.os.Build
import android.util.Log
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.withTimeoutOrNull
import java.net.Inet4Address
import java.net.InetAddress

/** A Cast device on the network, as it announces itself. */
internal data class CastDevice(
  val id: String,
  val name: String,
  val address: String,
  val port: Int,
  val hasScreen: Boolean,
) {
  companion object {
    /** From the announcement's own fields: `id`, `fn` the name given at home, `md` the model, `ca` what it can do. */
    fun from(service: String, fields: Map<String, String>, address: String, port: Int): CastDevice {
      // Bit 0 is "has a screen". Nothing said is taken for a speaker.
      val abilities = fields["ca"]?.toLongOrNull() ?: 0
      return CastDevice(
        id = fields["id"]?.takeIf(String::isNotBlank) ?: service,
        name = listOf(fields["fn"], fields["md"]).firstOrNull { !it.isNullOrBlank() } ?: service,
        address = address,
        port = port,
        hasScreen = abilities and 1L == 1L,
      )
    }
  }
}

/** Finds Cast devices through Android's own mDNS. */
internal object CastDiscovery {
  private const val SERVICE = "_googlecast._tcp"
  private const val RESOLVE_MS = 3_000L

  suspend fun discover(context: Context, timeoutMs: Long): List<CastDevice> {
    val nsd = context.getSystemService(Context.NSD_SERVICE) as? NsdManager ?: return emptyList()
    val found = LinkedHashMap<String, CastDevice>()
    val seen = Channel<NsdServiceInfo>(Channel.UNLIMITED)
    val listener = object : NsdManager.DiscoveryListener {
      override fun onServiceFound(info: NsdServiceInfo) {
        seen.trySend(info)
      }
      override fun onServiceLost(info: NsdServiceInfo) = Unit
      override fun onDiscoveryStarted(type: String) = Unit
      override fun onDiscoveryStopped(type: String) = Unit
      override fun onStartDiscoveryFailed(type: String, code: Int) {
        Log.w(Soap.TAG, "Cast search did not start: $code")
        seen.close()
      }
      override fun onStopDiscoveryFailed(type: String, code: Int) = Unit
    }
    try {
      nsd.discoverServices(SERVICE, NsdManager.PROTOCOL_DNS_SD, listener)
    } catch (e: Exception) {
      Log.w(Soap.TAG, "Cast search did not start", e)
      return emptyList()
    }
    try {
      withTimeoutOrNull(timeoutMs) {
        // One at a time: older Androids refuse a second one at once.
        for (service in seen) {
          resolve(nsd, service)?.let { found[it.id] = it }
        }
      }
    } finally {
      runCatching { nsd.stopServiceDiscovery(listener) }
    }
    return found.values.toList()
  }

  @Suppress("DEPRECATION")
  private suspend fun resolve(nsd: NsdManager, service: NsdServiceInfo): CastDevice? {
    val done = CompletableDeferred<NsdServiceInfo?>()
    try {
      nsd.resolveService(service, object : NsdManager.ResolveListener {
        override fun onServiceResolved(info: NsdServiceInfo) {
          done.complete(info)
        }
        override fun onResolveFailed(info: NsdServiceInfo, code: Int) {
          done.complete(null)
        }
      })
    } catch (_: Exception) {
      return null
    }
    val info = withTimeoutOrNull(RESOLVE_MS) { done.await() } ?: return null
    val address = address(info)?.hostAddress ?: return null
    val fields = info.attributes.mapValues { (_, v) -> v?.toString(Charsets.UTF_8).orEmpty() }
    return CastDevice.from(info.serviceName, fields, address, info.port)
  }

  /** IPv4 when there is one: a link-local IPv6 is no use without its interface. */
  @Suppress("DEPRECATION")
  private fun address(info: NsdServiceInfo): InetAddress? {
    val all = if (Build.VERSION.SDK_INT >= 34) info.hostAddresses else listOfNotNull(info.host)
    return all.firstOrNull { it is Inet4Address } ?: all.firstOrNull()
  }
}
