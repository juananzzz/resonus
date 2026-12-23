package expo.modules.saftree

import android.content.Context
import android.net.Uri
import android.provider.DocumentsContract
import android.provider.DocumentsContract.Document
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.Callable
import java.util.concurrent.Executors
import java.util.concurrent.Future

/**
 * Lists a whole folder tree picked through SAF, in one call (#402).
 *
 * Going folder by folder from JS costs a trip over the bridge each, and the
 * date of each file another one. Here each folder is one query that brings
 * type and date of everything in it, as Auxio does, and the folders are
 * read a few at a time.
 *
 * The URIs are built the way `DocumentFile` builds them, which is what
 * expo-file-system lists with, so a song keeps the id it had.
 */
class SafTreeModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext)

  override fun definition() = ModuleDefinition {
    Name("SafTree")

    AsyncFunction("list") { treeUri: String, maxDepth: Int ->
      list(Uri.parse(treeUri), maxDepth)
    }
  }

  private class Child(val uri: String, val isDir: Boolean, val mtime: Double)

  private fun children(dirUri: Uri): List<Child> {
    val docId = DocumentsContract.getDocumentId(dirUri)
    val childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(dirUri, docId)
    val out = ArrayList<Child>()
    context.contentResolver.query(childrenUri, PROJECTION, null, null, null)?.use { c ->
      while (c.moveToNext()) {
        val id = c.getString(0) ?: continue
        out.add(
          Child(
            uri = DocumentsContract.buildDocumentUriUsingTree(dirUri, id).toString(),
            isDir = c.getString(1) == Document.MIME_TYPE_DIR,
            mtime = if (c.isNull(2)) 0.0 else c.getLong(2).toDouble(),
          )
        )
      }
    }
    return out
  }

  /**
   * Every folder under the tree, each with what lies in it. Folders come as
   * `dirs[i]`, their contents as the entries whose `parent` is `i`; the root
   * is `dirs[0]`, keyed by the URI it was asked with.
   */
  private fun list(treeUri: Uri, maxDepth: Int): Map<String, Any> {
    var rootId = DocumentsContract.getTreeDocumentId(treeUri)
    if (DocumentsContract.isDocumentUri(context, treeUri)) rootId = DocumentsContract.getDocumentId(treeUri)
    val root = DocumentsContract.buildDocumentUriUsingTree(treeUri, rootId)

    val dirs = arrayListOf(treeUri.toString())
    val parent = ArrayList<Int>()
    val uris = ArrayList<String>()
    val mtimes = ArrayList<Double>()

    val pool = Executors.newFixedThreadPool(THREADS)
    try {
      // One level at a time, its folders queried side by side.
      var level: List<Pair<Int, Uri>> = listOf(0 to root)
      var depth = 0
      while (level.isNotEmpty() && depth <= maxDepth) {
        val futures: List<Future<List<Child>>> = level.map { (_, uri) ->
          pool.submit(Callable { runCatching { children(uri) }.getOrDefault(emptyList()) })
        }
        val next = ArrayList<Pair<Int, Uri>>()
        for ((k, f) in futures.withIndex()) {
          val p = level[k].first
          for (child in f.get()) {
            parent.add(p)
            uris.add(child.uri)
            mtimes.add(child.mtime)
            if (child.isDir) {
              dirs.add(child.uri)
              next.add(dirs.size - 1 to Uri.parse(child.uri))
            }
          }
        }
        level = next
        depth++
      }
    } finally {
      pool.shutdown()
    }
    return mapOf(
      "dirs" to dirs,
      "parent" to parent,
      "uris" to uris,
      "mtimes" to mtimes,
    )
  }

  companion object {
    private const val THREADS = 4
    private val PROJECTION = arrayOf(
      Document.COLUMN_DOCUMENT_ID,
      Document.COLUMN_MIME_TYPE,
      Document.COLUMN_LAST_MODIFIED,
    )
  }
}
