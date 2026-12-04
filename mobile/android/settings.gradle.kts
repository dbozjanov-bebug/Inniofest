pluginManagement {
    repositories { gradlePluginPortal(); mavenCentral(); google { content { includeGroupByRegex("com\\.android.*"); includeGroupByRegex("com\\.google.*"); includeGroupByRegex("androidx.*") } } }
}
dependencyResolutionManagement {
    repositories { mavenCentral(); google { content { includeGroupByRegex("com\\.android.*"); includeGroupByRegex("com\\.google.*"); includeGroupByRegex("androidx.*") } } }
}
rootProject.name = "qorgan-android"

// :core is plain Kotlin/JVM (share parsing, API client, copy) and builds anywhere with a JDK.
include(":core")

// :app needs the Android SDK. It is only included when an SDK is configured, so CI and
// machines without one can still build and test :core.
val sdkConfigured = System.getenv("ANDROID_HOME") != null || System.getenv("ANDROID_SDK_ROOT") != null ||
    file("local.properties").takeIf { it.exists() }?.readText()?.contains("sdk.dir") == true
if (sdkConfigured) include(":app")
// Always included: type-checks app/ without the SDK and enforces the manifest permission policy.
include(":appcheck")
