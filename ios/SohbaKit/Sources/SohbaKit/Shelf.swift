import Foundation

/// One small JSON file in the app's own storage. In the App Group when the build
/// has it, so the widget reads the same file; otherwise in Application Support.
public struct Shelf<Value: Codable>: Sendable {
    let url: URL

    public init(_ name: String, in folder: URL = Shelf.folder()) {
        url = folder.appendingPathComponent("\(name).json")
    }

    public static func folder() -> URL {
        let fm = FileManager.default
        let group = fm.containerURL(forSecurityApplicationGroupIdentifier: "group.com.mohamedatefdesign.sohba")
        let base = group ?? fm.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        return base.appendingPathComponent("sohba", isDirectory: true)
    }

    public func load() -> Value? {
        guard let data = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(Value.self, from: data)
    }

    /// readable with the phone locked, after the first unlock since it started:
    /// a refill in the background needs it
    public func save(_ value: Value) throws {
        try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        var options: Data.WritingOptions = [.atomic]
        #if os(iOS)
        options.insert(.completeFileProtectionUntilFirstUserAuthentication)
        #endif
        try JSONEncoder().encode(value).write(to: url, options: options)
    }

    public func clear() { try? FileManager.default.removeItem(at: url) }
}
