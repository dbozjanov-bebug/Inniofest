package kz.qorgan.core

/**
 * What the user explicitly shared with QORGAN through the system share sheet.
 *
 * QORGAN only ever sees content the user chose to share. It does not read SMS,
 * WhatsApp, Telegram or call logs, and the app requests no such permissions.
 */
sealed interface SharePayload {
    data class Text(val text: String) : SharePayload

    data class Link(val url: String) : SharePayload

    /** A screenshot or photo, read into memory. Never written to disk by QORGAN. */
    data class Image(val bytes: ByteArray, val mimeType: String) : SharePayload {
        override fun equals(other: Any?) = other is Image && other.mimeType == mimeType && other.bytes.contentEquals(bytes)
        override fun hashCode() = 31 * bytes.contentHashCode() + mimeType.hashCode()
    }
}

sealed interface ShareParseResult {
    data class Ok(val payload: SharePayload, val truncated: Boolean = false) : ShareParseResult
    data class Rejected(val reason: Reason) : ShareParseResult
    enum class Reason { EMPTY, UNSUPPORTED_TYPE, IMAGE_TOO_LARGE }
}

object ShareParser {
    /** Must match the backend limits (TextIn.max_length and settings.max_image_bytes). */
    const val MAX_TEXT_CHARS = 8000
    const val MAX_IMAGE_BYTES = 8 * 1024 * 1024

    private val ALLOWED_IMAGE_TYPES = setOf("image/png", "image/jpeg", "image/webp")
    private val SINGLE_URL = Regex("""^(https?://)?([\p{L}\p{N}-]+\.)+[\p{L}]{2,}(:\d{1,5})?(/\S*)?$""", RegexOption.IGNORE_CASE)

    /**
     * Turns an ACTION_SEND text share into a payload. Apps often put the title in
     * EXTRA_SUBJECT/EXTRA_TITLE and the body in EXTRA_TEXT; the body wins, the subject
     * is kept only when it adds information.
     */
    fun fromText(text: String?, subject: String? = null): ShareParseResult {
        val body = text?.trim().orEmpty()
        val subj = subject?.trim().orEmpty()
        val combined = when {
            body.isEmpty() -> subj
            subj.isEmpty() || body.contains(subj) -> body
            else -> "$subj\n$body"
        }
        if (combined.isBlank()) return ShareParseResult.Rejected(ShareParseResult.Reason.EMPTY)
        if (!combined.contains(Regex("\\s")) && SINGLE_URL.matches(combined)) {
            return ShareParseResult.Ok(SharePayload.Link(combined))
        }
        val cps = combined.codePointCount(0, combined.length)
        if (cps <= MAX_TEXT_CHARS) return ShareParseResult.Ok(SharePayload.Text(combined))
        // Cut on a code point boundary so Kazakh letters and emoji are never split.
        val end = combined.offsetByCodePoints(0, MAX_TEXT_CHARS)
        return ShareParseResult.Ok(SharePayload.Text(combined.substring(0, end)), truncated = true)
    }

    fun fromImage(bytes: ByteArray?, mimeType: String?): ShareParseResult {
        val type = mimeType?.lowercase()?.substringBefore(';')?.trim()
        if (type == null || type !in ALLOWED_IMAGE_TYPES) return ShareParseResult.Rejected(ShareParseResult.Reason.UNSUPPORTED_TYPE)
        if (bytes == null || bytes.isEmpty()) return ShareParseResult.Rejected(ShareParseResult.Reason.EMPTY)
        if (bytes.size > MAX_IMAGE_BYTES) return ShareParseResult.Rejected(ShareParseResult.Reason.IMAGE_TOO_LARGE)
        return ShareParseResult.Ok(SharePayload.Image(bytes, type))
    }
}
