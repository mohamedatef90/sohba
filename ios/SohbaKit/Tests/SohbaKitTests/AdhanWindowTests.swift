import XCTest
import UserNotifications
@testable import SohbaKit

final class AdhanWindowTests: XCTestCase {
    let now = Date(ms: 1_800_000_000_000)
    let prayers = ["fajr", "dhuhr", "asr", "maghrib", "isha"]

    /// five adhans a day, the first one an hour from now
    func plan(days: Int, offset: Int) -> AdhanPlan {
        let adhans = (0..<days * 5).map { i in
            AdhanPlan.Adhan(at: now.addingTimeInterval(3600 + Double(i) * 86400 / 5), prayer: prayers[i % 5])
        }
        return AdhanPlan(adhans: adhans, offset: offset, voice: "afasy", voiceName: "أ", fajr: "afasy-fajr", fajrName: "ب")
    }

    func testNeverAsksForMoreThanTheSystemKeeps() {
        for offset in [0, 5, 10, 15] {
            // one place is left for the in-app test
            XCTAssertEqual(AdhanWindow.items(plan(days: 400, offset: offset), now: now).count, 63)
        }
    }

    func testHoldsTheNearestAdhansWithoutAGap() {
        let p = plan(days: 400, offset: 10)
        let adhans = AdhanWindow.items(p, now: now).filter { $0.kind == .adhan }.map(\.at)
        XCTAssertEqual(adhans, Array(p.adhans.prefix(adhans.count).map(\.at)))
        XCTAssertGreaterThan(adhans.last!.timeIntervalSince(now), 9 * 86400)
    }

    func testWithoutRemindersTheWindowIsTwelveDays() {
        let last = AdhanWindow.items(plan(days: 400, offset: 0), now: now).filter { $0.kind == .adhan }.last!
        XCTAssertGreaterThan(last.at.timeIntervalSince(now), 12 * 86400)
    }

    func testAReminderThatIsAlreadyPastIsLeftOutButItsAdhanStays() {
        let p = AdhanPlan(adhans: [.init(at: now.addingTimeInterval(120), prayer: "asr")], offset: 10, voice: "v", voiceName: "", fajr: "f", fajrName: "")
        XCTAssertEqual(AdhanWindow.items(p, now: now).map(\.kind), [.adhan, .open])
    }

    func testAnAdhanThatPassedIsNotHeld() {
        let p = AdhanPlan(adhans: [.init(at: now, prayer: "asr")], offset: 0, voice: "v", voiceName: "", fajr: "f", fajrName: "")
        XCTAssertTrue(AdhanWindow.items(p, now: now).isEmpty)
    }

    func testOpenSohbaComesADayBeforeTheLastAdhan() {
        let items = AdhanWindow.items(plan(days: 400, offset: 10), now: now)
        let last = items.last { $0.kind == .adhan }!
        XCTAssertEqual(items.last!.kind, .open)
        XCTAssertEqual(last.at.timeIntervalSince(items.last!.at), 86400)
    }

    func testIdsAreUnique() {
        let ids = AdhanWindow.items(plan(days: 400, offset: 15), now: now).map(\.id)
        XCTAssertEqual(Set(ids).count, ids.count)
    }

    func testReadsTheBridgesOwnShapeAndWritesItBack() throws {
        let json = #"{"adhans":[[1800000000000,"fajr"],[1800020000500,"dhuhr"]],"offset":10,"voice":"nayf","voiceName":"ن","fajr":"mullah-fajr","fajrName":"م"}"#
        let p = try JSONDecoder().decode(AdhanPlan.self, from: Data(json.utf8))
        XCTAssertEqual(p.adhans[1].at.ms, 1_800_020_000_500)
        XCTAssertEqual(p.voice(for: "fajr").id, "mullah-fajr")
        XCTAssertEqual(p.voice(for: "isha").id, "nayf")
        XCTAssertEqual(try JSONDecoder().decode(AdhanPlan.self, from: JSONEncoder().encode(p)), p)
    }

    func testTheTriggerIsAnInstantNotAClockTime() {
        let at = Date(ms: (Date().ms / 1000).rounded() * 1000 + 86_400_000)
        XCTAssertEqual(AdhanScheduler.trigger(at).nextTriggerDate(), at)
    }

    func testTheShelfKeepsAndForgets() throws {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: dir) }
        let shelf = Shelf<AdhanPlan>("adhan", in: dir)
        XCTAssertNil(shelf.load())
        try shelf.save(plan(days: 2, offset: 5))
        XCTAssertEqual(shelf.load(), plan(days: 2, offset: 5))
        shelf.clear()
        XCTAssertNil(shelf.load())
    }
}
