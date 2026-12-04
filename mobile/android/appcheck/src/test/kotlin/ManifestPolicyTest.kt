import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import java.io.File
import javax.xml.parsers.DocumentBuilderFactory

/** Product rule: QORGAN never asks for SMS, call-log, contacts or similar access. */
class ManifestPolicyTest {
    private val ns = "http://schemas.android.com/apk/res/android"
    private fun doc(path: String) = DocumentBuilderFactory.newInstance().apply { isNamespaceAware = true }
        .newDocumentBuilder().parse(File(System.getProperty("appDir"), path))

    @Test fun `only the INTERNET permission is requested`() {
        for (m in listOf("src/main/AndroidManifest.xml", "src/debug/AndroidManifest.xml")) {
            val nodes = doc(m).getElementsByTagName("uses-permission")
            val perms = (0 until nodes.length).map { nodes.item(it).attributes.getNamedItemNS(ns, "name").nodeValue }
            assertTrue(perms.all { it == "android.permission.INTERNET" }, "$m requests $perms")
        }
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
