import Foundation

/// The prayers ahead, for the widget. Worked out by the web app, like the plan.
public struct PrayerTimes: Codable, Equatable, Sendable {
    public var times: [AdhanPlan.Adhan]
    public var city: String
    public var tz: String

    public init(times: [AdhanPlan.Adhan], city: String, tz: String) {
        self.times = times
        self.city = city
        self.tz = tz
    }

    /// the place's clock, not the phone's: the same hour the app shows
    public var zone: TimeZone { TimeZone(identifier: tz) ?? .current }

    /// one moment of the widget: from `from` until `next` it says the same thing.
    /// next is nil when the stored times are over and the app has to be opened
    public struct Moment: Equatable, Sendable {
        public let from: Date
        public let next: AdhanPlan.Adhan?
        public let after: [AdhanPlan.Adhan]
    }

    /// a new moment starts as each prayer comes in
    public func moments(from now: Date, count: Int = 30) -> [Moment] {
        let ahead = times.filter { $0.at > now }
        guard !ahead.isEmpty else { return [Moment(from: now, next: nil, after: [])] }
        var out: [Moment] = []
        for i in 0...min(count, ahead.count) {
            let from = i == 0 ? now : ahead[i - 1].at
            let rest = ahead[i...]
            out.append(Moment(from: from, next: rest.first, after: Array(rest.dropFirst().prefix(4))))
        }
        return out
    }
}
