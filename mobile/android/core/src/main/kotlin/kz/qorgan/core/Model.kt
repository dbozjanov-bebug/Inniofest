package kz.qorgan.core

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

enum class Lang(val code: String) { KK("kk"), RU("ru"), EN("en");
    companion object {
        /** Maps a device locale to a supported language; anything else falls back to Russian. */
        fun fromLocale(language: String?): Lang = when (language?.lowercase()?.take(2)) {
            "kk" -> KK; "en" -> EN; else -> RU
        }
    }
}

@Serializable
/** Must match backend app/detection/pipeline.py VERDICTS. */
enum class Verdict { DANGEROUS, SUSPICIOUS, INSUFFICIENT_INFORMATION, NO_OBVIOUS_THREAT_INDICATORS }

@Serializable
data class L10n(val en: String = "", val ru: String = "", val kk: String = "") {
    fun pick(lang: Lang) = when (lang) { Lang.KK -> kk; Lang.RU -> ru; Lang.EN -> en }.ifBlank { en }
}

@Serializable
data class Reason(val signal: String, val title: String, val why: String = "", val critical: Boolean = false)

@Serializable
data class Uncertainty(val level: String, val text: String)

@Serializable
data class Contact(
    val kind: String,
    val value: String,
    val organization: L10n,
    val purpose: L10n = L10n(),
    @SerialName("source_url") val sourceUrl: String = "",
)

@Serializable
data class Analysis(
    @SerialName("analysis_id") val analysisId: String,
    val verdict: Verdict,
    @SerialName("verdict_label") val verdictLabel: String,
    @SerialName("risk_index") val riskIndex: Int,
    @SerialName("category_label") val categoryLabel: String? = null,
    val reasons: List<Reason> = emptyList(),
    val actions: List<String> = emptyList(),
    val contacts: List<Contact> = emptyList(),
    val uncertainty: Uncertainty,
    @SerialName("injection_detected") val injectionDetected: Boolean = false,
)
