// swift-tools-version: 5.9
import PackageDescription

// what the iPhone app does natively, with nothing of Capacitor in it: the plugins
// in App/Plugins are a thin layer over this, and SwiftUI screens could use it as it is.
// macOS is here only so that `swift test` runs without a simulator
let package = Package(
    name: "SohbaKit",
    platforms: [.iOS(.v16), .macOS(.v13)],
    products: [.library(name: "SohbaKit", targets: ["SohbaKit"])],
    targets: [
        .target(name: "SohbaKit"),
        .testTarget(name: "SohbaKitTests", dependencies: ["SohbaKit"]),
    ]
)
