import XCTest
@testable import SohbaKit

final class PrayerTimesTests: XCTestCase {
    let now = Date(ms: 1_800_000_000_000)
    func times(_ n: Int) -> PrayerTimes {
        PrayerTimes(times: (0..<n).map { .init(at: now.addingTimeInterval(Double($0) * 3600), prayer: "p\($0)") }, city: "القاهرة", tz: "Africa/Cairo")
    }

    func testTheNextPrayerTurnsExactlyWhenOneComesIn() {
        let m = times(4).moments(from: now)
        // p0 is now: it came in, so the next is p1
        XCTAssertEqual(m.map { $0.next?.prayer }, ["p1", "p2", "p3", nil])
        XCTAssertEqual(m[1].from, now.addingTimeInterval(3600))
        XCTAssertEqual(m[0].after.map(\.prayer), ["p2", "p3"])
    }

    func testTimesThatAreOverSaySo() {
        XCTAssertEqual(times(1).moments(from: now), [.init(from: now, next: nil, after: [])])
    }

    func testAsksForNoMoreThanItNeeds() {
        XCTAssertEqual(times(300).moments(from: now, count: 30).count, 31)
        XCTAssertNotNil(times(300).moments(from: now, count: 30).last?.next)
    }

    func testReadsTheBridgesShape() throws {
        let json = #"{"times":[[1800003600000,"asr"]],"city":"الرياض","tz":"Asia/Riyadh"}"#
        let t = try JSONDecoder().decode(PrayerTimes.self, from: Data(json.utf8))
        XCTAssertEqual(t.times[0].prayer, "asr")
        XCTAssertEqual(t.zone.identifier, "Asia/Riyadh")
    }
}
