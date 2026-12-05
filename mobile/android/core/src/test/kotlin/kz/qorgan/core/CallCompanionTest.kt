package kz.qorgan.core

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kz.qorgan.core.CallCompanion.Level
import kz.qorgan.core.CallCompanion.NumberNote
import kz.qorgan.core.CallCompanion.Stage
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import java.io.File

class CallCompanionTest {
    @Test fun `any yes on the last step means hang up`() {
        for (id in listOf("code", "money", "app")) assertEquals(Level.DANGER, CallCompanion.level(mapOf("authority" to false, id to true)))
    }

    @Test fun `earlier steps mean call back yourself, no answers mean start`() {
        assertEquals(Level.START, CallCompanion.level(emptyMap()))
        assertEquals(Level.CLEAR, CallCompanion.level(mapOf("authority" to false, "code" to false)))
        assertEquals(Level.CAUTION, CallCompanion.level(mapOf("authority" to true)))
        assertEquals(Level.CAUTION, CallCompanion.level(mapOf("hurry" to true, "code" to false)))
    }

    @Test fun `furthest step follows the scheme order`() {
        assertNull(CallCompanion.furthest(mapOf("story" to false)))
        assertEquals(Stage.PRESSURE, CallCompanion.furthest(mapOf("authority" to true, "switch" to true)))
        assertEquals(Stage.EXTRACTION, CallCompanion.furthest(mapOf("app" to true, "authority" to true)))
    }

    @Test fun `questions match the web page and every one is translated`() {
        assertEquals(listOf("authority", "story", "account", "hurry", "switch", "code", "money", "app"), CallCompanion.QUESTIONS.map { it.id })
        assertEquals(setOf("code", "money", "app"), CallCompanion.QUESTIONS.filter { it.critical }.map { it.id }.toSet())
        for (q in CallCompanion.QUESTIONS) for (l in Lang.entries) assertTrue(q.text.pick(l).isNotBlank())
    }

    @Test fun `numbers are classified without proving anything`() {
        assertEquals(NumberNote.HIDDEN to null, CallCompanion.numberNote(null))
        assertEquals(NumberNote.EMPTY to null, CallCompanion.numberNote(" "))
        assertEquals(NumberNote.OFFICIAL to "102", CallCompanion.numberNote("102"))
        assertEquals(NumberNote.OFFICIAL to "1414", CallCompanion.numberNote("+1414"))
        assertEquals(NumberNote.KZ, CallCompanion.numberNote("+7 701 234 56 78").first)
        assertEquals(NumberNote.KZ, CallCompanion.numberNote("8 (727) 123-45-67").first)
        assertEquals(NumberNote.RU, CallCompanion.numberNote("+7 916 123 45 67").first)
        assertEquals(NumberNote.FOREIGN, CallCompanion.numberNote("+44 20 7946 0000").first)
        assertEquals(NumberNote.UNCLEAR, CallCompanion.numberNote("12345").first)
        // The official-number note always tells the person to dial it themselves.
        for (l in Lang.entries) assertTrue(CallCompanion.Text.number(NumberNote.OFFICIAL, "102", l)!!.contains("102"))
    }

    @Test fun `official short numbers match the source-cited contacts`() {
        val f = generateSequence(File("").absoluteFile) { it.parentFile }.map { File(it, "backend/app/content/official_sources.json") }.firstOrNull { it.exists() }
            ?: return  // only the Android tree is checked out
        val phones = Json.parseToJsonElement(f.readText()).jsonObject["contacts"]!!.jsonArray
            .map { it.jsonObject }.filter { it["kind"]?.jsonPrimitive?.content == "phone" }.map { it["value"]!!.jsonPrimitive.content }
        assertEquals(phones.toSet(), CallCompanion.OFFICIAL_SHORT.toSet())
    }
}
