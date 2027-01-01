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

    /// the app is open: the whole adhan at once, in place of the clip
    public func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        guard let adhan = Adhan(notification) else { return [.banner, .list, .sound] }
        await adhan.play()
        return [.banner, .list]
    }

    public func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        guard response.actionIdentifier == UNNotificationDefaultActionIdentifier,
              let adhan = Adhan(response.notification), Date().timeIntervalSince(adhan.at) < Self.late else { return }
        await adhan.play()
    }
}
#endif
