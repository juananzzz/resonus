import ExpoModulesCore
import UIKit
import UniformTypeIdentifiers

/**
 * A folder of the Files app as a music source, the iOS side of what SAF does
 * on Android (#450). iOS lends a picked folder to the app until it closes: a
 * bookmark is what gets it back on the next launch, so each picked folder
 * leaves one and all of them are opened again when the app starts.
 */
public class SafTreeModule: Module {
  private static let bookmarksKey = "resonus.folderBookmarks"
  /// The folders open in this run, by the address JS knows them by.
  private var folders: [String: URL] = [:]
  private let lock = NSLock()
  private var picker: FolderPicker?

  public func definition() -> ModuleDefinition {
    Name("SafTree")

    OnCreate {
      self.reopen()
    }

    // The folder's address, or null when nothing was picked.
    AsyncFunction("pick") { (promise: Promise) in
      guard let screen = self.appContext?.utilities?.currentViewController() else {
        promise.reject("ERR_NO_SCREEN", "There is no screen to show the picker on")
        return
      }
      self.picker?.finish(nil)
      let picker = FolderPicker { [weak self] url in
        self?.picker = nil
        guard let self, let url else {
          promise.resolve(nil)
          return
        }
        promise.resolve(self.keep(url))
      }
      self.picker = picker
      let controller = UIDocumentPickerViewController(forOpeningContentTypes: [.folder])
      controller.delegate = picker
      controller.presentationController?.delegate = picker
      screen.present(controller, animated: true)
    }.runOnQueue(.main)

    AsyncFunction("list") { (treeUri: String, maxDepth: Int) -> [String: Any] in
      try self.list(treeUri, maxDepth)
    }
  }

  /// With no slash at the end, so a folder's name is the last piece of it.
  private static func address(_ url: URL) -> String {
    let text = url.absoluteString
    return text.hasSuffix("/") ? String(text.dropLast()) : text
  }

  private func keep(_ url: URL) -> String {
    _ = url.startAccessingSecurityScopedResource()
    let address = Self.address(url)
    lock.lock()
    folders[address] = url
    lock.unlock()
    if let data = try? url.bookmarkData() {
      var saved = UserDefaults.standard.dictionary(forKey: Self.bookmarksKey) ?? [:]
      saved[address] = data
      UserDefaults.standard.set(saved, forKey: Self.bookmarksKey)
    }
    return address
  }

  private func reopen() {
    let saved = UserDefaults.standard.dictionary(forKey: Self.bookmarksKey) ?? [:]
    for (address, value) in saved {
      guard let data = value as? Data else { continue }
      var stale = false
      guard let url = try? URL(resolvingBookmarkData: data, options: [.withoutUI], relativeTo: nil, bookmarkDataIsStale: &stale),
            url.startAccessingSecurityScopedResource() else { continue }
      lock.lock()
      folders[address] = url
      lock.unlock()
    }
  }

  /**
   * Every folder under the tree, in the shape the Android side gives:
   * folders come as `dirs[i]`, their contents as the entries whose `parent`
   * is `i`, and the root is `dirs[0]`, by the address it was asked with.
   */
  private func list(_ treeUri: String, _ maxDepth: Int) throws -> [String: Any] {
    lock.lock()
    let known = folders[treeUri]
    lock.unlock()
    guard let root = known ?? URL(string: treeUri) else {
      throw Exception(name: "ERR_FOLDER", description: "Not a folder: \(treeUri)")
    }
    let keys: [URLResourceKey] = [.isDirectoryKey, .contentModificationDateKey]
    var dirs = [treeUri]
    var urls = [root]
    var depths = [0]
    var parent: [Int] = []
    var uris: [String] = []
    var mtimes: [Double] = []
    var i = 0
    while i < urls.count {
      let entries = (try? FileManager.default.contentsOfDirectory(
        at: urls[i], includingPropertiesForKeys: keys, options: [.skipsHiddenFiles]
      )) ?? []
      for entry in entries {
        let values = try? entry.resourceValues(forKeys: Set(keys))
        let isDir = values?.isDirectory ?? false
        // Built on the root rather than taken from the listing, which can
        // answer with another spelling of the same path (/private/var).
        let url = urls[i].appendingPathComponent(entry.lastPathComponent, isDirectory: isDir)
        let address = Self.address(url)
        parent.append(i)
        uris.append(address)
        mtimes.append(((values?.contentModificationDate?.timeIntervalSince1970 ?? 0) * 1000).rounded(.down))
        if isDir && depths[i] < maxDepth {
          dirs.append(address)
          urls.append(url)
          depths.append(depths[i] + 1)
        }
      }
      i += 1
    }
    return ["dirs": dirs, "parent": parent, "uris": uris, "mtimes": mtimes]
  }
}

/// Answers once, whichever way the picker goes away.
private class FolderPicker: NSObject, UIDocumentPickerDelegate, UIAdaptivePresentationControllerDelegate {
  private var done: ((URL?) -> Void)?

  init(_ done: @escaping (URL?) -> Void) {
    self.done = done
  }

  func finish(_ url: URL?) {
    let answer = done
    done = nil
    answer?(url)
  }

  func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
    finish(urls.first)
  }

  func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
    finish(nil)
  }

  func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
    finish(nil)
  }
}
