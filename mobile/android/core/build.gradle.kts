plugins {
    kotlin("jvm")
    kotlin("plugin.serialization")
}

// Bytecode targets Java 17 (what Android's D8 and current AGP accept) without pinning a local JDK.
kotlin { compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) } }
java { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }

dependencies {
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.8.1")
    testImplementation(platform("org.junit:junit-bom:5.12.2"))
    testImplementation("org.junit.jupiter:junit-jupiter")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher")
}

tasks.test {
    useJUnitPlatform()
    // Optional live test against a running backend: QORGAN_TEST_API=http://127.0.0.1:8000
    environment("QORGAN_TEST_API", System.getenv("QORGAN_TEST_API") ?: "")
    testLogging { events("passed", "skipped", "failed") }
}
