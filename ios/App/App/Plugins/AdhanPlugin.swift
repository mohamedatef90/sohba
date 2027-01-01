import Capacitor
import SohbaKit
import UIKit
import WidgetKit

/// The same plugin as android's AdhanPlugin.kt, for lib/adhanNative.ts
@objc(AdhanPlugin)
final class AdhanPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "AdhanPlugin"
    let jsName = "SohbaAdhan"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "schedule", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "rearm", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancelAll", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestNotifications", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "test", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "times", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
    ]

    private let scheduler = AdhanScheduler.shared

    override func load() {
        Task { @MainActor [weak self] in
            let player = AdhanPlayer.shared
            player.onChange = { self?.tell($0) }
            // the tap that opened the app came before the page was there to hear it
            if let now = player.playing { self?.tell(now) }
        }
    }

    /// {playing, prayer, voiceName}: the page shows its own banner, with a stop button
    private func tell(_ p: AdhanPlayer.Playing?) {
        notifyListeners("adhan", data: ["playing": p != nil, "prayer": p?.prayer ?? "", "voiceName": p?.voiceName ?? ""], retainUntilConsumed: true)
    }

    @objc func status(_ call: CAPPluginCall) {
        Task {
            let held = await scheduler.held()
            let settings = await UNUserNotificationCenter.current().notificationSettings()
            call.resolve([
                "notifications": await AdhanScheduler.allowed(),
                // true only when the clip can be heard: a person can leave the banners and turn the sound off
                "sound": settings.soundSetting == .enabled,
                "exactAlarms": true,
                "batteryOptimised": false,
                "armed": held.count,
                // the last one iOS holds, not the end of the plan: past it nothing rings
                "until": held.until?.ms ?? 0,
                "sdk": ProcessInfo.processInfo.operatingSystemVersion.majorVersion,
                "brand": "apple",
                "model": await UIDevice.current.model,
            ])
        }
    }

    @objc func schedule(_ call: CAPPluginCall) {
        Task {
            do {
                let plan = try call.decode(AdhanPlan.self)
                call.resolve(["armed": try await scheduler.replace(plan)])
            } catch {
                call.reject("cannot keep the plan: \(error.localizedDescription)")
            }
        }
    }

    @objc func rearm(_ call: CAPPluginCall) {
        Task { call.resolve(["armed": await scheduler.arm()]) }
    }

    @objc func cancelAll(_ call: CAPPluginCall) {
        Task {
            await scheduler.cancelAll()
            call.resolve()
        }
    }

    @objc func requestNotifications(_ call: CAPPluginCall) {
        Task { call.resolve(["granted": await AdhanScheduler.ask()]) }
    }

    /// iOS has one screen for an app; its notifications have their own
    @objc func openSettings(_ call: CAPPluginCall) {
        let which = call.getString("which")
        Task { @MainActor in
            let url = which == "notifications" ? UIApplication.openNotificationSettingsURLString : UIApplication.openSettingsURLString
            await UIApplication.shared.open(URL(string: url)!) ? call.resolve() : call.reject("cannot open settings")
        }
    }

    @objc func test(_ call: CAPPluginCall) {
        let seconds = call.getInt("seconds") ?? 30
        let voice = call.getString("voice") ?? "afasy"
        let voiceName = call.getString("voiceName") ?? ""
        let prayer = call.getString("prayer") ?? "dhuhr"
        Task {
            let at = await scheduler.test(seconds: seconds, prayer: prayer, voice: voice, voiceName: voiceName)
            call.resolve(["armed": at == nil ? 0 : 1, "at": at?.ms ?? 0])
        }
    }

    /// {times: [[at, prayer]], city, tz}: what the widget counts down to
    @objc func times(_ call: CAPPluginCall) {
        do {
            try Shelf<PrayerTimes>("times").save(try call.decode(PrayerTimes.self))
            WidgetCenter.shared.reloadAllTimelines()
            call.resolve()
        } catch {
            call.reject("cannot keep the times: \(error.localizedDescription)")
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        Task { @MainActor in
            AdhanPlayer.shared.stop()
            call.resolve()
        }
    }
}
