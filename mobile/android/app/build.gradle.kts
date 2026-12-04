// NOT BUILT in the development environment: the Android SDK could not be downloaded there.
// Build with Android Studio or `gradle :app:assembleDebug` on a machine with the SDK.
plugins {
    id("com.android.application") version "8.10.1"
    kotlin("android")
    kotlin("plugin.serialization")
}

// The release API address must be supplied: -PqorganApiUrl=https://<your-api-host>
// There is no default production host, so a release build cannot silently point anywhere.
val releaseApi = (findProperty("qorganApiUrl") as String?)

android {
    namespace = "kz.qorgan.android"
    compileSdk = 35
    defaultConfig {
        applicationId = "kz.qorgan.android"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "0.1.0"
    }
    buildTypes {
        debug {
            // Emulator loopback to a backend on the host machine.
            buildConfigField("String", "API_BASE_URL", "\"http://10.0.2.2:8000\"")
        }
        release {
            isMinifyEnabled = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            buildConfigField("String", "API_BASE_URL", "\"${releaseApi ?: ""}\"")
        }
    }
    buildFeatures { buildConfig = true }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
}

tasks.matching { it.name == "preReleaseBuild" }.configureEach {
    doFirst {
        if (releaseApi.isNullOrBlank() || !releaseApi.startsWith("https://")) {
            throw GradleException("Set -PqorganApiUrl=https://... for release builds")
        }
    }
}

dependencies {
    implementation(project(":core"))
}
