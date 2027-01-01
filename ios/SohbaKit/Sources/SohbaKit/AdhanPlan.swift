import Foundation

/// The prayer times the web app worked out (lib/adhanNative.ts): about a year of
/// them, as absolute instants. Nothing in Swift works out a prayer time.
public struct AdhanPlan: Codable, Equatable, Sendable {
    public struct Adhan: Codable, Equatable, Sendable {
        public let at: Date
        public let prayer: String

        public init(at: Date, prayer: String) {
            self.at = at
            self.prayer = prayer
        }

        /// the bridge's own shape: [instant in ms, prayer]
        public init(from decoder: Decoder) throws {
            var pair = try decoder.unkeyedContainer()
            at = Date(ms: try pair.decode(Double.self))
            prayer = try pair.decode(String.self)
        }

        public func encode(to encoder: Encoder) throws {
            var pair = encoder.unkeyedContainer()
            try pair.encode(at.ms)
            try pair.encode(prayer)
        }
    }

    public var adhans: [Adhan]
    /// minutes before each adhan for the reminder; 0 = none
    public var offset: Int
    public var voice: String
    public var voiceName: String
    public var fajr: String
    public var fajrName: String

    public init(adhans: [Adhan], offset: Int, voice: String, voiceName: String, fajr: String, fajrName: String) {
        self.adhans = adhans
        self.offset = offset
        self.voice = voice
        self.voiceName = voiceName
        self.fajr = fajr
        self.fajrName = fajrName
    }

    public func voice(for prayer: String) -> (id: String, name: String) {
        prayer == "fajr" ? (fajr, fajrName) : (voice, voiceName)
    }
}

public extension Date {
    init(ms: Double) { self.init(timeIntervalSince1970: ms / 1000) }
    var ms: Double { (timeIntervalSince1970 * 1000).rounded() }
}

public enum AdhanText {
    private static let names = ["fajr": "الفجر", "dhuhr": "الظهر", "asr": "العصر", "maghrib": "المغرب", "isha": "العشاء"]

    public static func prayer(_ key: String) -> String { names[key] ?? "الصلاة" }

    public static func minutes(_ n: Int) -> String {
        switch n {
        case 1: return "دقيقة"
        case 2: return "دقيقتين"
        case 3...10: return "\(n) دقايق"
        default: return "\(n) دقيقة"
        }
    }
}
