// swift-tools-version:5.9
// NOT BUILT in the development environment (no Swift toolchain was available there).
// Build and test on macOS: `swift test` in this directory, or through Xcode.
import PackageDescription

let package = Package(
    name: "QorganCore",
    platforms: [.iOS(.v16), .macOS(.v13)],
    products: [.library(name: "QorganCore", targets: ["QorganCore"])],
    targets: [
        .target(name: "QorganCore", resources: [.process("Resources")]),
        .testTarget(name: "QorganCoreTests", dependencies: ["QorganCore"]),
    ]
)
