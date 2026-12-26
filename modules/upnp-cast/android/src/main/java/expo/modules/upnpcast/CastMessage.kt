package expo.modules.upnpcast

import java.io.ByteArrayOutputStream
import java.io.DataInputStream
import java.io.IOException
import java.io.InputStream

/**
 * One message of the Cast protocol: a small protobuf (cast_channel.proto)
 * whose text payload is JSON, sent after its length in four bytes. Written out
 * by hand, since it is seven fields that have not changed in ten years.
 */
internal data class CastMessage(
  val source: String,
  val destination: String,
  val namespace: String,
  val payload: String,
) {
  /** The message as it goes on the wire, length first. */
  fun frame(): ByteArray {
    val body = ByteArrayOutputStream()
    body.write(tag(1, VARINT))
    body.write(0) // CASTV2_1_0
    body.text(2, source)
    body.text(3, destination)
    body.text(4, namespace)
    body.write(tag(5, VARINT))
    body.write(0) // STRING
    body.text(6, payload)
    val bytes = body.toByteArray()
    val size = bytes.size
    return byteArrayOf((size ushr 24).toByte(), (size ushr 16).toByte(), (size ushr 8).toByte(), size.toByte()) + bytes
  }

  companion object {
    private const val VARINT = 0
    private const val FIXED64 = 1
    private const val BYTES = 2
    private const val FIXED32 = 5

    /** The protocol's own limit is 64 KiB; some devices go a little past it. */
    private const val MAX_BYTES = 1 shl 20

    private fun tag(field: Int, type: Int) = (field shl 3) or type

    private fun ByteArrayOutputStream.text(field: Int, value: String) {
      val bytes = value.toByteArray(Charsets.UTF_8)
      write(tag(field, BYTES))
      var n = bytes.size
      while (n >= 0x80) {
        write((n and 0x7f) or 0x80)
        n = n ushr 7
      }
      write(n)
      write(bytes, 0, bytes.size)
    }

    /** Reads the next message, blocking until there is one. Throws when the stream ends. */
    fun read(input: InputStream): CastMessage {
      val data = DataInputStream(input)
      val size = data.readInt()
      if (size !in 0..MAX_BYTES) throw IOException("Cast message of $size bytes")
      return parse(ByteArray(size).also(data::readFully))
    }

    fun parse(bytes: ByteArray): CastMessage {
      var at = 0
      fun varint(): Long {
        var value = 0L
        var shift = 0
        while (true) {
          if (at >= bytes.size || shift > 63) throw IOException("Broken Cast message")
          val b = bytes[at++].toInt()
          value = value or ((b and 0x7f).toLong() shl shift)
          if (b and 0x80 == 0) return value
          shift += 7
        }
      }
      val text = HashMap<Int, String>()
      while (at < bytes.size) {
        val key = varint().toInt()
        when (key and 7) {
          VARINT -> varint()
          FIXED64 -> at += 8
          FIXED32 -> at += 4
          BYTES -> {
            val size = varint()
            if (size < 0 || size > bytes.size - at) throw IOException("Broken Cast message")
            text[key ushr 3] = String(bytes, at, size.toInt(), Charsets.UTF_8)
            at += size.toInt()
          }
          else -> throw IOException("Broken Cast message")
        }
      }
      return CastMessage(text[2].orEmpty(), text[3].orEmpty(), text[4].orEmpty(), text[6].orEmpty())
    }
  }
}
