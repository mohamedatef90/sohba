import Foundation

/// Which part of the plan iOS holds now. The system keeps a limited number of
/// pending notifications for an app (64, see docs/IOS_APP.md) and drops the rest
/// without a word, so the nearest ones are chosen here and the window is filled
/// again on every open and whenever iOS gives the app a moment in the background.
public enum AdhanWindow {
    public static let systemLimit = 64
    /// the in-app test and «open Sohba» each keep a place
    static let reserved = 2
    /// reminders only this far ahead: past it every place goes to an adhan, which
    /// is what must not stop when the app stays closed
    static let remindFor: TimeInterval = 3 * 86400
    /// «open Sohba» comes this long before the last adhan that is held
    static let warnBefore: TimeInterval = 86400

    public enum Kind: String, Sendable { case adhan, remind, open }

    public struct Item: Equatable, Sendable {
        public let kind: Kind
        public let at: Date
        public let prayer: String
        /// the adhan itself; for a reminder that is later than `at`
        public let adhanAt: Date

        public var id: String { kind == .open ? "sohba.open" : "sohba.\(kind.rawValue).\(Int64(at.ms))" }
    }

    public static func items(_ plan: AdhanPlan, now: Date, limit: Int = systemLimit) -> [Item] {
        var out: [Item] = []
        let room = limit - reserved
        for a in plan.adhans where a.at > now {
            let before = a.at.addingTimeInterval(-Double(plan.offset) * 60)
            let reminds = plan.offset > 0 && before > now && a.at <= now.addingTimeInterval(remindFor)
            // a reminder never goes in without its adhan
            if out.count + (reminds ? 2 : 1) > room { break }
            if reminds { out.append(Item(kind: .remind, at: before, prayer: a.prayer, adhanAt: a.at)) }
            out.append(Item(kind: .adhan, at: a.at, prayer: a.prayer, adhanAt: a.at))
        }
        if let last = out.last {
            let warn = last.at.addingTimeInterval(-warnBefore)
            // a plan about to end: say it soon, not in the past
            out.append(Item(kind: .open, at: max(warn, now.addingTimeInterval(60)), prayer: last.prayer, adhanAt: last.at))
        }
        return out
    }
}
