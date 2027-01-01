import Foundation
import UserNotifications

/// Hands the nearest part of the stored plan to iOS as local notifications. Each
/// one sounds a clip under 30 seconds, which is Apple's limit for the sound of a
/// notification; the whole adhan plays when it is tapped (AdhanCenter).
public final class AdhanScheduler: @unchecked Sendable {
    public static let shared = AdhanScheduler()

    private static let prefix = "sohba."
    private static let testId = "sohba.test"

    private let shelf: Shelf<AdhanPlan>
    private let lock = NSLock()
    private var tail: Task<Int, Never>?

    public init(shelf: Shelf<AdhanPlan> = Shelf("adhan")) { self.shelf = shelf }

    private var center: UNUserNotificationCenter { .current() }

    public var plan: AdhanPlan? { shelf.load() }

    public func replace(_ plan: AdhanPlan) async throws -> Int {
        try shelf.save(plan)
        return await arm()
    }

    public func cancelAll() async {
        shelf.clear()
        _ = await arm()
    }

    /// makes iOS hold exactly the window of the stored plan. one at a time: an open
    /// and a background refill must not remove each other's work
    @discardableResult
    public func arm() async -> Int {
        let task = lock.withLock {
            let before = tail
            let next = Task { [self] in
                _ = await before?.value
                return await fill(now: Date())
            }
            tail = next
            return next
        }
        return await task.value
    }

    /// how many adhans and reminders iOS really holds, and the last adhan of them
    public func held() async -> (count: Int, until: Date?) {
        let all = await center.pendingNotificationRequests().map(\.identifier)
        let adhans = all.filter { $0.hasPrefix("sohba.adhan.") }
        let last = adhans.compactMap { Double($0.dropFirst("sohba.adhan.".count)) }.max()
        return (adhans.count + all.filter { $0.hasPrefix("sohba.remind.") }.count, last.map(Date.init(ms:)))
    }

    private func fill(now: Date) async -> Int {
        let allowed = await Self.allowed()
        let items = allowed ? (plan.map { AdhanWindow.items($0, now: now) } ?? []) : []
        let keep = Set(items.map(\.id))
        let pending = await center.pendingNotificationRequests().map(\.identifier)
        center.removePendingNotificationRequests(withIdentifiers: pending.filter { $0.hasPrefix(Self.prefix) && $0 != Self.testId && !keep.contains($0) })
        if let plan {
            for item in items { try? await center.add(request(item, plan)) }
        }
        return await held().count
    }

    public static func allowed() async -> Bool {
        switch await UNUserNotificationCenter.current().notificationSettings().authorizationStatus {
        case .authorized, .provisional, .ephemeral: return true
        default: return false
        }
    }

    public static func ask() async -> Bool {
        (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound])) ?? false
    }

    /// a real adhan in `seconds`, beside the real ones and never instead of them
    public func test(seconds: Int, prayer: String, voice: String, voiceName: String) async -> Date? {
        guard await Self.allowed() else { return nil }
        let at = Date().addingTimeInterval(Double(max(1, seconds)))
        let content = Self.adhan(prayer: prayer, voice: voice, voiceName: voiceName, at: at)
        do {
            try await center.add(UNNotificationRequest(identifier: Self.testId, content: content, trigger: Self.trigger(at)))
            return at
        } catch {
            return nil
        }
    }

    private func request(_ item: AdhanWindow.Item, _ plan: AdhanPlan) -> UNNotificationRequest {
        let voice = plan.voice(for: item.prayer)
        let content: UNMutableNotificationContent
        switch item.kind {
        case .adhan:
            content = Self.adhan(prayer: item.prayer, voice: voice.id, voiceName: voice.name, at: item.at)
        case .remind:
            content = UNMutableNotificationContent()
            content.title = "أذان \(AdhanText.prayer(item.prayer)) بعد \(AdhanText.minutes(plan.offset))"
            content.body = voice.name
            content.sound = .default
        case .open:
            content = UNMutableNotificationContent()
            content.title = "افتح صُحبة علشان الأذان يكمّل"
            content.body = "الآيفون بيحفظ مواعيد كام يوم بس، وبتتجدد أول ما تفتح التطبيق."
            content.sound = .default
        }
        return UNNotificationRequest(identifier: item.id, content: content, trigger: Self.trigger(item.at))
    }

    private static func adhan(prayer: String, voice: String, voiceName: String, at: Date) -> UNMutableNotificationContent {
        let content = UNMutableNotificationContent()
        content.title = "أذان \(AdhanText.prayer(prayer))"
        content.body = "\(voiceName) · دوس علشان تسمع الأذان كامل"
        content.sound = UNNotificationSound(named: UNNotificationSoundName("\(voice).caf"))
        content.interruptionLevel = .timeSensitive
        content.userInfo = ["prayer": prayer, "voice": voice, "voiceName": voiceName, "at": at.ms]
        return content
    }

    /// pinned to UTC: an absolute instant, whatever the phone's timezone becomes
    static func trigger(_ at: Date) -> UNCalendarNotificationTrigger {
        var utc = Calendar(identifier: .gregorian)
        utc.timeZone = TimeZone(identifier: "UTC")!
        var parts = utc.dateComponents([.year, .month, .day, .hour, .minute, .second], from: at)
        parts.calendar = utc
        parts.timeZone = utc.timeZone
        return UNCalendarNotificationTrigger(dateMatching: parts, repeats: false)
    }
}
