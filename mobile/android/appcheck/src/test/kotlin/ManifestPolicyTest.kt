import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import java.io.File
import javax.xml.parsers.DocumentBuilderFactory

/**
 * Product rule: QORGAN never asks for SMS, call-log, contacts, phone-state or similar access. The only
 * permissions are INTERNET and POST_NOTIFICATIONS (the call companion's notification).
 */
class ManifestPolicyTest {
    private val ns = "http://schemas.android.com/apk/res/android"
    private fun doc(path: String) = DocumentBuilderFactory.newInstance().apply { isNamespaceAware = true }
        .newDocumentBuilder().parse(File(System.getProperty("appDir"), path))

    private val allowed = setOf("android.permission.INTERNET", "android.permission.POST_NOTIFICATIONS")
    private val forbidden = listOf("SMS", "CALL_LOG", "CONTACTS", "PHONE_STATE", "PHONE_NUMBERS", "ANSWER_PHONE_CALLS",
        "CALL_PHONE", "PROCESS_OUTGOING_CALLS", "RECORD_AUDIO", "SYSTEM_ALERT_WINDOW", "BIND_ACCESSIBILITY_SERVICE",
        "BIND_NOTIFICATION_LISTENER_SERVICE")

    @Test fun `only INTERNET and POST_NOTIFICATIONS are requested`() {
        for (m in listOf("src/main/AndroidManifest.xml", "src/debug/AndroidManifest.xml")) {
            val d = doc(m)
            val perms = listOf("uses-permission", "uses-permission-sdk-23").flatMap { tag ->
                d.getElementsByTagName(tag).let { n -> (0 until n.length).map { n.item(it).attributes.getNamedItemNS(ns, "name").nodeValue } }
            }
            assertTrue(perms.all { it in allowed }, "$m requests $perms")
            val text = File(System.getProperty("appDir"), m).readText()
            for (f in forbidden) assertTrue("uses-permission android:name=\"android.permission.$f" !in text.replace(Regex("\\s+"), " "), "$m mentions $f")
        }
    }

    @Test fun `the call screening service can only be bound by the system`() {
        val services = doc("src/main/AndroidManifest.xml").getElementsByTagName("service")
        val all = (0 until services.length).map { services.item(it) }
        val guard = all.single { it.attributes.getNamedItemNS(ns, "name").nodeValue == ".CallGuardService" }
        assertEquals("android.permission.BIND_SCREENING_SERVICE", guard.attributes.getNamedItemNS(ns, "permission").nodeValue)
        // No other service: no accessibility, notification-listener or in-call service.
        assertEquals(1, all.size)
        val src = File(System.getProperty("appDir"), "src/main/kotlin/kz/qorgan/android/CallGuardService.kt").readText()
        assertTrue("setDisallowCall(true)" !in src && "setRejectCall(true)" !in src, "the companion must never block or reject calls")
    }

    @Test fun `backup is off and share activity accepts text and screenshots`() {
        val d = doc("src/main/AndroidManifest.xml")
        val app = d.getElementsByTagName("application").item(0)
        assertEquals("false", app.attributes.getNamedItemNS(ns, "allowBackup").nodeValue)
        val types = d.getElementsByTagName("data").let { n -> (0 until n.length).map { n.item(it).attributes.getNamedItemNS(ns, "mimeType").nodeValue } }
        assertEquals(setOf("text/plain", "image/png", "image/jpeg", "image/webp"), types.toSet())
    }

    @Test fun `release builds cannot use cleartext`() {
        val main = File(System.getProperty("appDir"), "src/main/AndroidManifest.xml").readText()
        assertTrue("usesCleartextTraffic" !in main && "networkSecurityConfig" !in main)
    }
}
