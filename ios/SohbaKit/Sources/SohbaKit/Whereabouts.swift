#if os(iOS)
import CoreLocation

/// Where he is, or why that is not known: refused, the phone's own switch is off,
/// or no answer. The approximate location is enough for prayer times and a city.
@MainActor
public final class Whereabouts: NSObject {
    public enum Answer: Equatable, Sendable {
        case at(lat: Double, lon: Double)
        case denied, off
        case none(why: String)
    }

    private static let fresh: TimeInterval = 10 * 60
    private static let today: TimeInterval = 24 * 3600
    private static let wait: UInt64 = 40

    private let manager = CLLocationManager()
    private var asking: [CheckedContinuation<Void, Never>] = []
    private var finding: [CheckedContinuation<Answer, Never>] = []
    private var timer: Task<Void, Never>?
    private var said: [String] = []

    override public init() {
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyKilometer
    }

    public var allowed: Bool { [.authorizedAlways, .authorizedWhenInUse].contains(manager.authorizationStatus) }
    public var undecided: Bool { manager.authorizationStatus == .notDetermined }

    /// iOS asks this once only; after an answer it returns at once
    public func ask() async -> Bool {
        if undecided {
            await withCheckedContinuation { c in
                asking.append(c)
                if asking.count == 1 { manager.requestWhenInUseAuthorization() }
            }
        }
        return allowed
    }

    public func find() async -> Answer {
        // with the phone's switch off iOS calls every app «denied»: ask about the switch first.
        // Apple warns against asking on the main thread
        guard await Task.detached(operation: { CLLocationManager.locationServicesEnabled() }).value else { return .off }
        guard await ask() else { return .denied }
        if let last = manager.location, -last.timestamp.timeIntervalSinceNow < Self.fresh { return Self.at(last) }
        return await withCheckedContinuation { c in
            finding.append(c)
            guard finding.count == 1 else { return }
            said = []
            timer = Task { [weak self] in
                try? await Task.sleep(nanoseconds: Self.wait * 1_000_000_000)
                if !Task.isCancelled { self?.end(nil, "no answer in \(Self.wait)s") }
            }
            manager.requestLocation()
        }
    }

    private static func at(_ l: CLLocation) -> Answer { .at(lat: l.coordinate.latitude, lon: l.coordinate.longitude) }

    private func end(_ found: CLLocation?, _ why: String = "") {
        guard !finding.isEmpty else { return }
        timer?.cancel()
        manager.stopUpdatingLocation()
        let answer: Answer
        // nothing new: where he was today is still his city
        if let best = found ?? manager.location.flatMap({ -$0.timestamp.timeIntervalSinceNow < Self.today ? $0 : nil }) {
            answer = Self.at(best)
        } else if !allowed {
            answer = .denied
        } else {
            let may = manager.accuracyAuthorization == .fullAccuracy ? "precise" : "approximate"
            answer = .none(why: "\(may); \(why)")
        }
        let waiting = finding
        finding = []
        waiting.forEach { $0.resume(returning: answer) }
    }
}

extension Whereabouts: CLLocationManagerDelegate {
    nonisolated public func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        MainActor.assumeIsolated {
            guard !undecided else { return }
            let waiting = asking
            asking = []
            waiting.forEach { $0.resume() }
        }
    }

    nonisolated public func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        MainActor.assumeIsolated { if let l = locations.last { end(l) } }
    }

    nonisolated public func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        MainActor.assumeIsolated { end(nil, "CLError \((error as NSError).code)") }
    }
}
#endif
