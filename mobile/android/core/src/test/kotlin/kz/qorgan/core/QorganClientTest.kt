package kz.qorgan.core

import com.sun.net.httpserver.HttpServer
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertThrows
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import java.net.InetSocketAddress

/** Exercises the client against a real local HTTP server (not a mock of the client). */
class QorganClientTest {
    private lateinit var server: HttpServer
    private val seen = mutableListOf<Triple<String, String, ByteArray>>()
    private var status = 200
    private var reply = SAMPLE

    @BeforeEach fun start() {
        server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
        server.createContext("/") { ex ->
            seen += Triple(ex.requestURI.path, ex.requestHeaders.getFirst("Content-Type") ?: "", ex.requestBody.readAllBytes())
            val b = reply.toByteArray()
            ex.responseHeaders.add("Content-Type", "application/json")
            ex.sendResponseHeaders(status, b.size.toLong()); ex.responseBody.use { it.write(b) }
        }
        server.start()
    }

    @AfterEach fun stop() = server.stop(0)

    private fun client() = QorganClient("http://127.0.0.1:${server.address.port}/")

    @Test fun `text check posts json with history off and parses the result`() {
        val out = client().check(SharePayload.Text("Назовите код из SMS"), Lang.RU, "sms") as CheckOutcome.Done
        val (path, type, body) = seen.single()
        assertEquals("/api/v1/analyze/text", path)
        assertTrue(type.startsWith("application/json"))
        val sent = body.decodeToString()
        assertTrue("\"save_to_history\":false" in sent && "\"channel\":\"sms\"" in sent && "\"lang\":\"ru\"" in sent, sent)
        assertEquals(Verdict.DANGEROUS, out.analysis.verdict)
        assertEquals(71, out.analysis.riskIndex)
        assertEquals("Asks for a one-time code", out.analysis.reasons.first().title)
        assertEquals("1400", out.analysis.contacts.first().value)
    }

    @Test fun `all four backend verdicts parse`() {
        for (v in listOf("DANGEROUS", "SUSPICIOUS", "INSUFFICIENT_INFORMATION", "NO_OBVIOUS_THREAT_INDICATORS")) {
            reply = SAMPLE.replace("\"verdict\":\"DANGEROUS\"", "\"verdict\":\"$v\"")
            val out = client().check(SharePayload.Text("x"), Lang.EN)
            assertEquals(v, (out as CheckOutcome.Done).analysis.verdict.name)
        }
    }

    @Test fun `link check uses the url endpoint`() {
        client().check(SharePayload.Link("https://x.top"), Lang.KK)
        assertEquals("/api/v1/analyze/url", seen.single().first)
    }

    @Test fun `image check sends multipart with the file part`() {
        client().check(SharePayload.Image(byteArrayOf(0x89.toByte(), 0x50), "image/png"), Lang.EN)
        val (path, type, body) = seen.single()
        assertEquals("/api/v1/analyze/image", path)
        assertTrue(type.startsWith("multipart/form-data; boundary="))
        val s = String(body, Charsets.ISO_8859_1)
        assertTrue("name=\"file\"; filename=\"shared.png\"" in s && "name=\"save_to_history\"\r\n\r\nfalse" in s, s)
    }

    @Test fun `api errors surface their code`() {
        status = 429; reply = """{"detail":"rate_limited"}"""
        assertEquals(CheckOutcome.Failed("rate_limited", 429), client().check(SharePayload.Text("x"), Lang.EN))
        status = 500; reply = "<html>oops</html>"
        assertEquals(CheckOutcome.Failed("http_error", 500), client().check(SharePayload.Text("x"), Lang.EN))
    }

    @Test fun `malformed success body is reported, not crashed on`() {
        reply = """{"verdict":"DANGEROUS"}"""
        assertEquals(CheckOutcome.Failed("bad_response", 200), client().check(SharePayload.Text("x"), Lang.EN))
    }

    @Test fun `unreachable server is a network failure`() {
        val port = server.address.port; server.stop(0)
        assertEquals(CheckOutcome.Failed("network"), QorganClient("http://127.0.0.1:$port").check(SharePayload.Text("x"), Lang.EN))
        start() // so @AfterEach has something to stop
    }

    @Test fun `plain http is refused for non-dev hosts`() {
        assertThrows(IllegalArgumentException::class.java) { QorganClient("http://api.example.com") }
        QorganClient("https://api.example.com")
    }

    /** Runs only when QORGAN_TEST_API points at a live backend. */
    @Test fun `live backend round trip`() {
        val api = System.getenv("QORGAN_TEST_API").orEmpty()
        assumeTrue(api.isNotBlank(), "QORGAN_TEST_API not set")
        val c = QorganClient(api)
        fun done(o: CheckOutcome) = o as? CheckOutcome.Done ?: error("live check failed: $o")
        val bad = done(c.check(SharePayload.Text("Dala Bank: карта заблокирована. Срочно назовите код из SMS или перейдите на dala-bank-secure.top"), Lang.RU, "sms"))
        assertEquals(Verdict.DANGEROUS, bad.analysis.verdict)
        assertTrue(bad.analysis.reasons.isNotEmpty())
        val ok = done(c.check(SharePayload.Text("Мама, я задержусь, буду в 8"), Lang.RU))
        assertFalse(ok.analysis.verdict == Verdict.DANGEROUS)
        val link = done(c.check(SharePayload.Link("https://kaspl.kz-bonus.site/login"), Lang.EN))
        assertTrue(link.analysis.verdict in setOf(Verdict.DANGEROUS, Verdict.SUSPICIOUS))
    }

    companion object {
        val SAMPLE = """
        {"analysis_id":"a1","verdict":"DANGEROUS","verdict_label":"Dangerous","risk_index":71,"category":"account_takeover",
         "category_label":"Account takeover attempt","text":"ignored","extra_field":[1,2],
         "reasons":[{"signal":"otp_request","kind":"rule","title":"Asks for a one-time code","why":"…","strength":0.9,"critical":true,"spans":[]}],
         "actions":["Do not share the code."],
         "contacts":[{"id":"kzcert","kind":"phone","value":"1400","organization":{"en":"KZ-CERT","ru":"KZ-CERT","kk":"KZ-CERT"},
                      "purpose":{"en":"Report","ru":"Сообщить","kk":"Хабарлау"},"source_url":"https://example.org"}],
         "uncertainty":{"level":"high","text":"Several independent checks agree.","notes":[]},"injection_detected":false}
        """.trimIndent()
    }
}
