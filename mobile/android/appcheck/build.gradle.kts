// Type-checks app/src/main/kotlin against the Android 15 (API 35) framework classes
// published by Robolectric, for environments without the Android SDK. It does not
// produce an APK, process resources or run anything on a device: it only catches
// Kotlin/API errors. R and BuildConfig are replaced by stubs generated from the
// resource XML.
plugins { kotlin("jvm") }

val stubDir = layout.buildDirectory.dir("generated/stubs")

val genStubs by tasks.registering {
    val strings = rootProject.file("app/src/main/res/values/strings.xml")
    val drawables = rootProject.file("app/src/main/res/drawable")
    inputs.file(strings)
    inputs.dir(drawables)
    outputs.dir(stubDir)
    doLast {
        val names = Regex("<string name=\"([a-z_]+)\"").findAll(strings.readText()).map { it.groupValues[1] }.toList()
        val out = stubDir.get().file("kz/qorgan/android/Stubs.kt").asFile
        out.parentFile.mkdirs()
        out.writeText(buildString {
            appendLine("package kz.qorgan.android")
            appendLine("object BuildConfig { const val API_BASE_URL = \"http://10.0.2.2:8000\" }")
            appendLine("object R {")
            appendLine("object string {")
            names.forEachIndexed { i, n -> appendLine("  const val $n = ${0x7f0e0000 + i}") }
            appendLine("}")
            appendLine("object drawable {")
            drawables.listFiles().orEmpty().map { it.nameWithoutExtension }.sorted()
                .forEachIndexed { i, n -> appendLine("  const val $n = ${0x7f080000 + i}") }
            appendLine("}")
            appendLine("}")
        })
    }
}

kotlin {
    compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) }
    sourceSets["main"].kotlin.srcDirs(rootProject.file("app/src/main/kotlin"), stubDir)
}
java { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
tasks.named("compileKotlin") { dependsOn(genStubs) }

dependencies {
    implementation(project(":core"))
    compileOnly("org.robolectric:android-all:15-robolectric-12714715")
}

dependencies {
    testImplementation(platform("org.junit:junit-bom:5.12.2"))
    testImplementation("org.junit.jupiter:junit-jupiter")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher")
}
tasks.test {
    useJUnitPlatform()
    systemProperty("appDir", rootProject.file("app").absolutePath)
    testLogging { events("passed", "skipped", "failed") }
}
