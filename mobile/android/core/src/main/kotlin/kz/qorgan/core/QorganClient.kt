package kz.qorgan.core

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URI
import java.net.URL
import java.util.UUID

sealed interface CheckOutcome {
    data class Done(val analysis: Analysis) : CheckOutcome
    /** The check did not run. [code] is the API error code or a local one (network, bad_response). */
    data class Failed(val code: String, val httpStatus: Int? = null) : CheckOutcome
}

/**
 * Minimal client for the public QORGAN analysis API.
 *
 * Requests are anonymous: no account, no cookies, and history saving is always off,
 * so nothing the user shares is stored by the server. HTTPS is required except for
 * loopback/emulator hosts used in development.
 *
 * Uses HttpURLConnection because it exists on both the JVM and Android
 * (java.net.http.HttpClient is not available on Android). Blocking: call it off the
 * main thread.
 */
class QorganClient(
    baseUrl: String,
    private val connectTimeoutMs: Int = 10_000,
    private val readTimeoutMs: Int = 30_000,
) {
    private val base: String = baseUrl.trimEnd('/')
    private val json = Json { ignoreUnknownKeys = true; coerceInputValues = true }

    init {
        val uri = URI(base)
        val devHost = uri.host in setOf("127.0.0.1", "localhost", "10.0.2.2")
        require(uri.scheme == "https" || (uri.scheme == "http" && devHost)) { "API base URL must use HTTPS" }
    }

    fun check(payload: SharePayload, lang: Lang, channel: String = "other"): CheckOutcome = when (payload) {
        is SharePayload.Text -> postJson("/api/v1/analyze/text", buildJsonObject {
            put("text", payload.text); put("lang", lang.code); put("channel", channel); put("save_to_history", false)
        }.toString())
        is SharePayload.Link -> postJson("/api/v1/analyze/url", buildJsonObject {
            put("url", payload.url); put("lang", lang.code); put("save_to_history", false)
        }.toString())
        is SharePayload.Image -> postImage(payload, lang, channel)
    }

    private fun postJson(path: String, body: String) =
        send(path, "application/json", body.toByteArray(Charsets.UTF_8))

    private fun postImage(img: SharePayload.Image, lang: Lang, channel: String): CheckOutcome {
        val boundary = "qorgan-" + UUID.randomUUID()
        val out = ByteArrayOutputStream()
        fun field(name: String, value: String) {
            out.write("--$boundary\r\nContent-Disposition: form-data; name=\"$name\"\r\n\r\n$value\r\n".toByteArray())
        }
        field("lang", lang.code); field("channel", channel); field("save_to_history", "false")
        val ext = img.mimeType.substringAfter('/')
        out.write("--$boundary\r\nContent-Disposition: form-data; name=\"file\"; filename=\"shared.$ext\"\r\nContent-Type: ${img.mimeType}\r\n\r\n".toByteArray())
        out.write(img.bytes)
        out.write("\r\n--$boundary--\r\n".toByteArray())
        return send("/api/v1/analyze/image", "multipart/form-data; boundary=$boundary", out.toByteArray())
    }

    private fun send(path: String, contentType: String, body: ByteArray): CheckOutcome {
        val conn = try {
            URL(base + path).openConnection() as HttpURLConnection
        } catch (e: IOException) {
            return CheckOutcome.Failed("network")
        }
        val status: Int
        val text: String
        try {
            conn.requestMethod = "POST"
            conn.instanceFollowRedirects = false
            conn.useCaches = false
            conn.connectTimeout = connectTimeoutMs
            conn.readTimeout = readTimeoutMs
            conn.doOutput = true
            conn.setFixedLengthStreamingMode(body.size)
            conn.setRequestProperty("Content-Type", contentType)
            conn.setRequestProperty("Accept", "application/json")
            conn.outputStream.use { it.write(body) }
            status = conn.responseCode
            val stream = if (status in 200..299) conn.inputStream else conn.errorStream
            text = stream?.use { it.readBytes().toString(Charsets.UTF_8) }.orEmpty()
        } catch (e: IOException) {
            return CheckOutcome.Failed("network")
        } finally {
            conn.disconnect()
        }
        if (status !in 200..299) return CheckOutcome.Failed(errorCode(text), status)
        return try {
            CheckOutcome.Done(json.decodeFromString(Analysis.serializer(), text))
        } catch (e: Exception) {
            CheckOutcome.Failed("bad_response", status)
        }
    }

    private fun errorCode(body: String?): String = try {
        json.parseToJsonElement(body ?: "").jsonObject["detail"]?.jsonPrimitive?.content ?: "http_error"
    } catch (e: Exception) {
        "http_error"
    }
}
