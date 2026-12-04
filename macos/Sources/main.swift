import Cocoa
import WebKit
import UniformTypeIdentifiers

final class AssetHandler: NSObject, WKURLSchemeHandler {
    func webView(_ webView: WKWebView, start task: any WKURLSchemeTask) {
        guard let url = task.request.url else {
            task.didFailWithError(URLError(.badURL))
            return
        }
        let rel = (url.path.removingPercentEncoding ?? url.path)
        let cleaned = rel == "/" || rel.isEmpty ? "/index.html" : rel
        guard !cleaned.contains(".."), cleaned.hasPrefix("/") else {
            fail(task, url, 400)
            return
        }
        let root = Bundle.main.resourceURL!
        let file = root.appendingPathComponent(String(cleaned.dropFirst())).standardizedFileURL
        guard file.path.hasPrefix(root.standardizedFileURL.path),
              let data = try? Data(contentsOf: file) else {
            fail(task, url, 404)
            return
        }
        let headers = [
            "Content-Type": mime(file.pathExtension),
            "Content-Length": String(data.count),
        ]
        let response = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: headers)!
        task.didReceive(response)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: any WKURLSchemeTask) {}

    private func fail(_ task: any WKURLSchemeTask, _ url: URL, _ status: Int) {
        let response = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: nil)!
        task.didReceive(response)
        task.didFinish()
    }

    private func mime(_ ext: String) -> String {
        switch ext.lowercased() {
        case "html": return "text/html; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "js": return "text/javascript; charset=utf-8"
        case "json": return "application/json"
        case "txt": return "text/plain; charset=utf-8"
        case "png": return "image/png"
        default: return "application/octet-stream"
        }
    }
}

final class DragStrip: NSView {
    override func mouseDown(with event: NSEvent) {
        activateOwningApp(window)
        window?.performDrag(with: event)
    }
}

final class ClickWebView: WKWebView {
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }

    override func mouseDown(with event: NSEvent) {
        activateOwningApp(window)
        super.mouseDown(with: event)
    }
}

/// The web view refuses hits while the app is in the background, so those clicks
/// fall through the window. Anything inside the frame focuses myuzik.
final class WindowContent: NSView {
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }

    override func hitTest(_ point: NSPoint) -> NSView? {
        let local = convert(point, from: superview)
        guard bounds.contains(local) else { return nil }
        if let found = super.hitTest(point) { return found }
        return subviews.reversed().first { $0 is WKWebView } ?? self
    }

    override func mouseDown(with event: NSEvent) {
        activateOwningApp(window)
        super.mouseDown(with: event)
    }
}

private func activateOwningApp(_ window: NSWindow?) {
    guard let window else { return }
    window.makeKeyAndOrderFront(nil)
    NSApp.activate(ignoringOtherApps: true)
}

final class AppDelegate: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKUIDelegate {
    let assets = AssetHandler()
    var window: NSWindow!
    var webView: WKWebView!

    func applicationDidFinishLaunching(_ notification: Notification) {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(assets, forURLScheme: "myuzik")
        let userContent = WKUserContentController()
        userContent.addUserScript(WKUserScript(
            source: "document.documentElement.dataset.shell='mac'",
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        ))
        userContent.add(self, name: "myuzik")
        config.userContentController = userContent
        config.defaultWebpagePreferences.allowsContentJavaScript = true
        config.mediaTypesRequiringUserActionForPlayback = []

        webView = ClickWebView(frame: .zero, configuration: config)
        webView.uiDelegate = self
        webView.setValue(false, forKey: "drawsBackground")
        if #available(macOS 12.0, *) {
            webView.underPageBackgroundColor = sidebarColor(light: false)
        }

        window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1180, height: 760),
            styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
            backing: .buffered,
            defer: false
        )
        window.title = "myuzik"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.titlebarSeparatorStyle = .none
        window.minSize = NSSize(width: 960, height: 640)
        window.appearance = NSAppearance(named: .darkAqua)
        window.backgroundColor = sidebarColor(light: false)
        window.isOpaque = true
        let container = WindowContent(frame: NSRect(x: 0, y: 0, width: 1180, height: 760))
        webView.frame = container.bounds
        webView.autoresizingMask = [.width, .height]
        container.addSubview(webView)
        let drag = DragStrip()
        drag.translatesAutoresizingMaskIntoConstraints = false
        container.addSubview(drag)
        NSLayoutConstraint.activate([
            drag.topAnchor.constraint(equalTo: container.topAnchor),
            drag.leadingAnchor.constraint(equalTo: container.leadingAnchor, constant: 74),
            drag.trailingAnchor.constraint(equalTo: container.trailingAnchor),
            drag.heightAnchor.constraint(equalToConstant: 38),
        ])
        window.contentView = container
        window.center()
        window.makeKeyAndOrderFront(nil)
        installMenus()
        hideMenuBar()
        NotificationCenter.default.addObserver(forName: NSWindow.didUpdateNotification, object: window, queue: .main) { [weak self] _ in
            guard let window = self?.window, !window.isMiniaturized else { return }
            window.standardWindowButton(.miniaturizeButton)?.isEnabled = true
        }
        NSApp.activate(ignoringOtherApps: true)
        webView.load(URLRequest(url: URL(string: "myuzik://app/index.html")!))
    }

    func applicationDidBecomeActive(_ notification: Notification) { hideMenuBar() }

    func applicationDidResignActive(_ notification: Notification) { NSMenu.setMenuBarVisible(true) }

    func applicationWillTerminate(_ notification: Notification) { NSMenu.setMenuBarVisible(true) }

    private func hideMenuBar() { NSMenu.setMenuBarVisible(false) }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let action = body["action"] as? String else { return }
        switch action {
        case "open": openDocument(nil)
        case "save":
            saveDocument(name: body["name"] as? String ?? "untitled.txt", text: body["text"] as? String ?? "")
        case "title":
            let title = (body["title"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)
            window.title = (title?.isEmpty == false) ? title! : "myuzik"
        case "theme":
            applyChrome(body["theme"] as? String)
        default:
            break
        }
    }

    private func sidebarColor(light: Bool) -> NSColor {
        if light {
            return NSColor(srgbRed: 236.0 / 255.0, green: 236.0 / 255.0, blue: 241.0 / 255.0, alpha: 1)
        }
        return NSColor(srgbRed: 42.0 / 255.0, green: 42.0 / 255.0, blue: 44.0 / 255.0, alpha: 1)
    }

    private func applyChrome(_ theme: String?) {
        let light = theme == "light"
        window.appearance = NSAppearance(named: light ? .aqua : .darkAqua)
        window.backgroundColor = sidebarColor(light: light)
        if #available(macOS 12.0, *) {
            webView.underPageBackgroundColor = window.backgroundColor
        }
    }

    private func installMenus() {
        let main = NSMenu()
        let appItem = NSMenuItem()
        main.addItem(appItem)
        let appMenu = NSMenu()
        appItem.submenu = appMenu
        appMenu.addItem(withTitle: "About myuzik", action: #selector(showAbout), keyEquivalent: "")
        appMenu.addItem(.separator())
        let settings = appMenu.addItem(withTitle: "Settings…", action: #selector(showSettings), keyEquivalent: ",")
        settings.keyEquivalentModifierMask = .command
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "Hide myuzik", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        let hideOthers = appMenu.addItem(withTitle: "Hide Others", action: #selector(NSApplication.hideOtherApplications(_:)), keyEquivalent: "h")
        hideOthers.keyEquivalentModifierMask = [.command, .option]
        appMenu.addItem(withTitle: "Show All", action: #selector(NSApplication.unhideAllApplications(_:)), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "Quit myuzik", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")

        let fileItem = NSMenuItem()
        main.addItem(fileItem)
        let file = NSMenu(title: "File")
        fileItem.submenu = file
        file.addItem(withTitle: "New Song", action: #selector(newSong), keyEquivalent: "n")
        file.addItem(withTitle: "Open…", action: #selector(openDocument(_:)), keyEquivalent: "o")
        file.addItem(withTitle: "Export…", action: #selector(exportSong), keyEquivalent: "s")
        file.addItem(withTitle: "Print…", action: #selector(printSong), keyEquivalent: "p")
        file.addItem(.separator())
        file.addItem(withTitle: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")

        let editItem = NSMenuItem()
        main.addItem(editItem)
        let edit = NSMenu(title: "Edit")
        editItem.submenu = edit
        edit.addItem(menuItem("Undo", "undo:", "z"))
        edit.addItem(menuItem("Redo", "redo:", "Z"))
        edit.addItem(.separator())
        edit.addItem(menuItem("Cut", "cut:", "x"))
        edit.addItem(menuItem("Copy", "copy:", "c"))
        edit.addItem(menuItem("Paste", "paste:", "v"))
        edit.addItem(menuItem("Select All", "selectAll:", "a"))

        let windowItem = NSMenuItem()
        main.addItem(windowItem)
        let windowMenu = NSMenu(title: "Window")
        windowItem.submenu = windowMenu
        windowMenu.addItem(withTitle: "Minimize", action: #selector(NSWindow.miniaturize(_:)), keyEquivalent: "m")
        windowMenu.addItem(withTitle: "Zoom", action: #selector(NSWindow.zoom(_:)), keyEquivalent: "")

        NSApp.mainMenu = main
        NSApp.windowsMenu = windowMenu
    }

    private func menuItem(_ title: String, _ action: String, _ key: String) -> NSMenuItem {
        let item = NSMenuItem(title: title, action: Selector(action), keyEquivalent: key)
        item.keyEquivalentModifierMask = .command
        return item
    }

    @objc func showAbout() {
        NSApp.orderFrontStandardAboutPanel(options: [
            .applicationName: "myuzik",
            .applicationVersion: "1.0",
            .credits: NSAttributedString(string: "Write lyrics with rhymes, syllables, and a beat. Works offline."),
        ])
    }

    @objc func showSettings() {
        webView.evaluateJavaScript("window.myuzikHost && window.myuzikHost.openSettings()")
    }

    @objc func newSong() {
        webView.evaluateJavaScript("window.myuzikHost && window.myuzikHost.newSong()")
    }

    @objc func exportSong() {
        webView.evaluateJavaScript("window.myuzikHost && window.myuzikHost.exportSong()")
    }

    @objc func printSong() {
        webView.evaluateJavaScript("window.myuzikHost && window.myuzikHost.printSong()")
    }

    @objc func openDocument(_ sender: Any?) {
        let panel = NSOpenPanel()
        panel.title = "Open a Song"
        panel.prompt = "Open"
        panel.canChooseFiles = true
        panel.canChooseDirectories = false
        panel.allowsMultipleSelection = false
        panel.allowedContentTypes = [.plainText, .text]
        panel.beginSheetModal(for: window) { [weak self] response in
            guard response == .OK, let url = panel.url, let self else { return }
            let text = (try? String(contentsOf: url, encoding: .utf8)) ?? ""
            self.deliverImport(name: url.lastPathComponent, text: text)
        }
    }

    private func saveDocument(name: String, text: String) {
        let panel = NSSavePanel()
        panel.title = "Export Song"
        panel.prompt = "Export"
        panel.allowedContentTypes = [.plainText]
        panel.canCreateDirectories = true
        panel.nameFieldStringValue = name
        panel.beginSheetModal(for: window) { response in
            guard response == .OK, let url = panel.url else { return }
            try? text.write(to: url, atomically: true, encoding: .utf8)
        }
    }

    private func deliverImport(name: String, text: String) {
        let payload = jsObject(["name": name, "text": text])
        webView.evaluateJavaScript("window.myuzikHost && window.myuzikHost.importPayload(\(payload))")
    }

    private func jsObject(_ object: [String: String]) -> String {
        let data = try! JSONSerialization.data(withJSONObject: object)
        var raw = String(data: data, encoding: .utf8)!
        raw = raw.replacingOccurrences(of: "\u{2028}", with: "\\u2028")
        raw = raw.replacingOccurrences(of: "\u{2029}", with: "\\u2029")
        return raw
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
