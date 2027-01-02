import Capacitor
import SohbaKit
import UIKit
import WebKit

/// The web app's screen, and the few things around it that only iOS can do.
final class SohbaViewController: CAPBridgeViewController {
    private var watching: NSKeyValueObservation?
    private var full = false
    private var upright: [Int]?
    private let kept = Shelf<[String: String]>("kept")

    override func capacitorDidLoad() {
        // these plugins live in this app, so they are registered here
        bridge?.registerPluginInstance(AdhanPlugin())
        bridge?.registerPluginInstance(PhonePlugin())
        guard let webView else { return }
        // there is no back button on an iPhone: a swipe from the edge goes back
        webView.allowsBackForwardNavigationGestures = true
        // the clock and the battery stay readable on the page's own colour
        watching = webView.observe(\.themeColor, options: [.initial, .new]) { [weak self] view, _ in
            MainActor.assumeIsolated {
                var white: CGFloat = 0
                guard let self, view.themeColor?.getWhite(&white, alpha: nil) == true else { return }
                self.setStatusBarStyle(white > 0.5 ? .darkContent : .lightContent)
            }
        }
        keepCopy(webView)
    }

    /// iOS may empty a WebView's storage when the phone is full. keep.js sends a copy
    /// of what he saved here, and puts it back before the page's first script
    private func keepCopy(_ webView: WKWebView) {
        guard let file = Bundle.main.url(forResource: "keep", withExtension: "js"),
              let script = try? String(contentsOf: file, encoding: .utf8) else { return }
        let saved = kept.load().flatMap { try? JSONEncoder().encode($0) }.flatMap { String(data: $0, encoding: .utf8) } ?? "null"
        let content = webView.configuration.userContentController
        content.addUserScript(WKUserScript(source: script.replacingOccurrences(of: "__SAVED__", with: saved), injectionTime: .atDocumentStart, forMainFrameOnly: true))
        content.add(KeepHandler(kept), name: "sohbaKeep")
    }

    /// landscape without the status bar, and back
    func fill(_ on: Bool) {
        guard on != full else { return }
        full = on
        if on { upright = supportedOrientations }
        supportedOrientations = on ? [UIInterfaceOrientation.landscapeLeft.rawValue, UIInterfaceOrientation.landscapeRight.rawValue] : (upright ?? supportedOrientations)
        setStatusBarVisible(!on)
        setNeedsUpdateOfSupportedInterfaceOrientations()
        view.window?.windowScene?.requestGeometryUpdate(.iOS(interfaceOrientations: on ? .landscape : .portrait))
    }
}

private final class KeepHandler: NSObject, WKScriptMessageHandler {
    private let kept: Shelf<[String: String]>
    init(_ kept: Shelf<[String: String]>) { self.kept = kept }

    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.frameInfo.securityOrigin.protocol == "capacitor",
              let data = message.body as? [String: String] else { return }
        do { try kept.save(data) } catch { CAPLog.print("sohba: the copy was not kept: \(error)") }
    }
}
