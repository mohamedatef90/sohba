#if os(iOS)
import UserNotifications

/// What happens when a notification arrives or is tapped. Set before the app has
/// finished launching, or the tap that opened it is lost.
public final class AdhanCenter: NSObject, UNUserNotificationCenterDelegate {
    public static let shared = AdhanCenter()
    /// a tap hours later opens the app, and does not call a prayer that is over
    static let late: TimeInterval = 15 * 60

    public func start() { UNUserNotificationCenter.current().delegate = self }

    private struct Adhan: Sendable {
        let prayer: String, voice: String, voiceName: String, at: Date

        init?(_ n: UNNotification) {
            let info = n.request.content.userInfo
            guard let voice = info["voice"] as? String, let prayer = info["prayer"] as? String, let at = info["at"] as? Double else { return nil }
            self.voice = voice
            self.prayer = prayer
            self.at = Date(ms: at)
            voiceName = info["voiceName"] as? String ?? ""
        }

        @MainActor func play() { AdhanPlayer.shared.play(voice: voice, voiceName: voiceName, prayer: prayer) }
    }

    // completion handlers, not the async forms: those answer iOS from a background
    // thread, and after a tap UIKit stops the app for it ("Call must be made on main thread")

    /// the app is open: the whole adhan at once, in place of the clip
    @objc(userNotificationCenter:willPresentNotification:withCompletionHandler:)
    public func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification, withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void) {
        let adhan = Adhan(notification)
        DispatchQueue.main.async {
            adhan?.play()
            done(adhan == nil ? [.banner, .list, .sound] : [.banner, .list])
        }
    }

    @objc(userNotificationCenter:didReceiveNotificationResponse:withCompletionHandler:)
    public func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse, withCompletionHandler done: @escaping () -> Void) {
        let tapped = response.actionIdentifier == UNNotificationDefaultActionIdentifier
        let adhan = tapped ? Adhan(response.notification) : nil
        DispatchQueue.main.async {
            if let adhan, Date().timeIntervalSince(adhan.at) < Self.late { adhan.play() }
            done()
        }
    }
}
#endif
