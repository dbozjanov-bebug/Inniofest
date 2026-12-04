package kz.qorgan.core

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

class ShareParserTest {
    @Test fun `plain message stays text`() {
        val r = ShareParser.fromText("Ваша карта заблокирована, назовите код из SMS") as ShareParseResult.Ok
        assertEquals(SharePayload.Text("Ваша карта заблокирована, назовите код из SMS"), r.payload)
    }

    @Test fun `a lone link becomes a link check`() {
        val r = ShareParser.fromText("  https://dala-bank-secure.top/login  ") as ShareParseResult.Ok
        assertEquals(SharePayload.Link("https://dala-bank-secure.top/login"), r.payload)
        assertEquals(SharePayload.Link("kaspi-bonus.site"), (ShareParser.fromText("kaspi-bonus.site") as ShareParseResult.Ok).payload)
    }

    @Test fun `text with a link inside stays text so the wording is analysed too`() {
        val r = ShareParser.fromText("Срочно оплатите штраф: https://egov-shtraf.top") as ShareParseResult.Ok
        assertTrue(r.payload is SharePayload.Text)
    }

    @Test fun `subject is prepended only when it adds something`() {
        assertEquals(SharePayload.Text("Prize\nYou won, pay delivery"), (ShareParser.fromText("You won, pay delivery", "Prize") as ShareParseResult.Ok).payload)
        assertEquals(SharePayload.Text("Prize: you won"), (ShareParser.fromText("Prize: you won", "Prize") as ShareParseResult.Ok).payload)
    }

    @Test fun `empty share is rejected`() {
        assertEquals(ShareParseResult.Rejected(ShareParseResult.Reason.EMPTY), ShareParser.fromText("   ", null))
        assertEquals(ShareParseResult.Rejected(ShareParseResult.Reason.EMPTY), ShareParser.fromText(null, ""))
    }

    @Test fun `long text is cut on a code point boundary`() {
        val s = "Қ".repeat(7999) + "😀😀"
        val r = ShareParser.fromText(s) as ShareParseResult.Ok
        val t = (r.payload as SharePayload.Text).text
        assertTrue(r.truncated)
        assertEquals(8000, t.codePointCount(0, t.length))
        assertTrue(t.endsWith("😀"))
    }

    @Test fun `images are type and size checked`() {
        assertEquals(ShareParseResult.Rejected(ShareParseResult.Reason.UNSUPPORTED_TYPE), ShareParser.fromImage(byteArrayOf(1), "image/gif"))
        assertEquals(ShareParseResult.Rejected(ShareParseResult.Reason.UNSUPPORTED_TYPE), ShareParser.fromImage(byteArrayOf(1), null))
        assertEquals(ShareParseResult.Rejected(ShareParseResult.Reason.EMPTY), ShareParser.fromImage(ByteArray(0), "image/png"))
        assertEquals(ShareParseResult.Rejected(ShareParseResult.Reason.IMAGE_TOO_LARGE), ShareParser.fromImage(ByteArray(ShareParser.MAX_IMAGE_BYTES + 1), "image/jpeg"))
        assertTrue(ShareParser.fromImage(byteArrayOf(1, 2), "IMAGE/PNG; q=1") is ShareParseResult.Ok)
    }

    @Test fun `verdict copy never says safe`() {
        for (v in Verdict.entries) for (l in Lang.entries) {
            val h = Copy.headline(v, l).lowercase()
            assertTrue("safe" !in h && "безопасн" !in h && "қауіпсіз" !in h, h)
        }
    }

    @Test fun `locale fallback`() {
        assertEquals(Lang.KK, Lang.fromLocale("kk_KZ")); assertEquals(Lang.EN, Lang.fromLocale("en")); assertEquals(Lang.RU, Lang.fromLocale("de"))
    }
}
