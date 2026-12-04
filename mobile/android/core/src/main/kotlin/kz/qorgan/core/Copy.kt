package kz.qorgan.core

/**
 * Fixed interface copy for the share screen. Verdict wording deliberately never says
 * "safe": the best outcome is "no known warning signs". kk and ru copy is pending
 * native-speaker review, as is all kk/ru content in QORGAN.
 */
object Copy {
    fun headline(v: Verdict, lang: Lang): String = when (v) {
        Verdict.DANGEROUS -> L10n("Dangerous", "Опасно", "Қауіпті")
        Verdict.SUSPICIOUS -> L10n("Suspicious", "Подозрительно", "Күдікті")
        Verdict.NO_OBVIOUS_THREAT_INDICATORS -> L10n("No known warning signs", "Известных признаков не найдено", "Белгілі белгілер табылмады")
        Verdict.INSUFFICIENT_INFORMATION -> L10n("Not enough to judge", "Недостаточно данных", "Бағалауға дерек жеткіліксіз")
    }.pick(lang)

    fun riskNote(lang: Lang) = L10n(
        "Risk index is a score from the detectors, not a probability.",
        "Индекс риска — это оценка детекторов, а не вероятность.",
        "Қауіп индексі — детекторлардың бағасы, ықтималдық емес.",
    ).pick(lang)

    fun noKnownSignsCaveat(lang: Lang) = L10n(
        "This doesn't prove the message is genuine. If it asks for money or codes, check through an official channel you choose.",
        "Это не доказывает, что сообщение настоящее. Если просят деньги или коды — проверьте через официальный канал, который выберете сами.",
        "Бұл хабардың шынайы екенін дәлелдемейді. Ақша не код сұраса, өзіңіз таңдаған ресми арна арқылы тексеріңіз.",
    ).pick(lang)

    fun error(code: String, lang: Lang): String = when (code) {
        "network" -> L10n("No connection to QORGAN. Check your internet and try again.", "Нет связи с QORGAN. Проверьте интернет и попробуйте снова.", "QORGAN-ға қосылу жоқ. Интернетті тексеріп, қайталаңыз.")
        "rate_limited" -> L10n("Too many checks in a short time. Wait a minute and try again.", "Слишком много проверок подряд. Подождите минуту.", "Тексеру тым көп. Бір минут күтіңіз.")
        "too_long" -> L10n("The shared content is too large to check.", "Слишком большой объём для проверки.", "Тексеруге тым үлкен.")
        "EMPTY" -> L10n("Nothing to check was shared.", "Не передано ничего для проверки.", "Тексеретін ештеңе бөлісілмеді.")
        "UNSUPPORTED_TYPE" -> L10n("QORGAN can check text, links and PNG, JPEG or WebP screenshots.", "QORGAN проверяет текст, ссылки и скриншоты PNG, JPEG или WebP.", "QORGAN мәтінді, сілтемені және PNG, JPEG, WebP скриншоттарын тексереді.")
        "IMAGE_TOO_LARGE" -> L10n("The screenshot is larger than 8 MB.", "Скриншот больше 8 МБ.", "Скриншот 8 МБ-тан үлкен.")
        else -> L10n("The check didn't run. Try again later.", "Проверка не выполнилась. Попробуйте позже.", "Тексеру орындалмады. Кейінірек қайталаңыз.")
    }.pick(lang)

    fun truncated(lang: Lang) = L10n(
        "Only the first 8,000 characters were checked.",
        "Проверены только первые 8000 символов.",
        "Тек алғашқы 8000 таңба тексерілді.",
    ).pick(lang)
}
