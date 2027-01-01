import Capacitor
import SohbaKit
import UIKit

/// The same plugin as android's PhonePlugin.kt, for lib/phone.ts
@objc(PhonePlugin)
final class PhonePlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "PhonePlugin"
    let jsName = "SohbaPhone"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "share", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "save", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "print", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "fullscreen", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "askPermissions", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "locate", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSettings", returnType: CAPPluginReturnPromise),
    ]

    @MainActor private lazy var papers = Papers()
    @MainActor private lazy var whereabouts = Whereabouts()

    private static func file(_ o: JSObject) -> Papers.File? {
        Papers.File(name: o["name"] as? String ?? "", base64: o["data"] as? String ?? "")
    }

    @objc func share(_ call: CAPPluginCall) {
        let files = call.getArray("files", JSObject.self)
        let text = call.getString("text") ?? ""
        Task { @MainActor in
            guard let host = bridge?.viewController else { return call.reject("no screen") }
            do {
                if let files, !files.isEmpty {
                    let ready = files.compactMap(Self.file)
                    guard ready.count == files.count else { return call.reject("cannot share: a file is not readable") }
                    try papers.share(files: ready, from: host)
                } else {
                    papers.share(text: text, from: host)
                }
                call.resolve()
            } catch {
                call.reject("cannot share: \(error.localizedDescription)")
            }
        }
    }

    @objc func save(_ call: CAPPluginCall) {
        let file = Papers.File(name: call.getString("name") ?? "", base64: call.getString("data") ?? "")
        Task { @MainActor in
            guard let host = bridge?.viewController, let file else { return call.reject("cannot save: nothing to write") }
            do {
                call.resolve(["saved": try await papers.save(file, from: host)])
            } catch {
                call.reject("cannot save: \(error.localizedDescription)")
            }
        }
    }

    @objc func print(_ call: CAPPluginCall) {
        let name = call.getString("name") ?? "sohba"
        let a5 = call.getString("paper") == "A5"
        Task { @MainActor in
            guard let page = bridge?.webView else { return call.reject("no page") }
            do {
                try papers.print(page, name: name, a5: a5)
                call.resolve()
            } catch {
                call.reject("cannot print: \(error.localizedDescription)")
            }
        }
    }

    @objc func fullscreen(_ call: CAPPluginCall) {
        let on = call.getBool("on") ?? false
        Task { @MainActor in
            (bridge?.viewController as? SohbaViewController)?.fill(on)
            call.resolve()
        }
    }

    /// the first open: iOS shows its own two questions, one after the other
    @objc func askPermissions(_ call: CAPPluginCall) {
        Task { @MainActor in
            let notifications = await AdhanScheduler.ask()
            let asked = whereabouts.undecided
            let location = await whereabouts.ask()
            call.resolve(["notifications": notifications, "location": location, "locationAsked": asked])
        }
    }

    /// {state: 'ok', lat, lon}, or why not: 'denied', 'off' (the phone's switch), 'none'
    @objc func locate(_ call: CAPPluginCall) {
        Task { @MainActor in
            switch await whereabouts.find() {
            case let .at(lat, lon): call.resolve(["state": "ok", "lat": lat, "lon": lon])
            case .denied: call.resolve(["state": "denied"])
            case .off: call.resolve(["state": "off"])
            case let .none(why): call.resolve(["state": "none", "why": why])
            }
        }
    }

    /// an app may open its own settings only: the phone's location switch has no address
    @objc func openSettings(_ call: CAPPluginCall) {
        Task { @MainActor in
            await UIApplication.shared.open(URL(string: UIApplication.openSettingsURLString)!) ? call.resolve() : call.reject("cannot open settings")
        }
    }
}
