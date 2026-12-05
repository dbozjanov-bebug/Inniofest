// The Android Gradle plugin must sit on the same (root) classpath as the Kotlin plugin, or
// kotlin("android") can't see AGP classes ("Could not generate a decorated class for type
// KotlinAndroidTarget ... BaseVariant"). It is added only when :app is part of the build, so
// machines without the Android SDK (and without access to Google's Maven) still build :core.
buildscript {
    repositories {
        google { content { includeGroupByRegex("com\\.android.*"); includeGroupByRegex("com\\.google.*"); includeGroupByRegex("androidx.*") } }
        mavenCentral()
    }
    dependencies {
        if (file("app").exists() &&
            (System.getenv("ANDROID_HOME") != null || System.getenv("ANDROID_SDK_ROOT") != null ||
                file("local.properties").takeIf { it.exists() }?.readText()?.contains("sdk.dir") == true)
        ) classpath("com.android.tools.build:gradle:8.10.1")
    }
}

plugins {
    kotlin("jvm") version "2.1.21" apply false
    kotlin("plugin.serialization") version "2.1.21" apply false
    kotlin("android") version "2.1.21" apply false
}
