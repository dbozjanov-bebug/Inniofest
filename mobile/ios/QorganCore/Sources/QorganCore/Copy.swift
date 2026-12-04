import Foundation

/// Interface copy shared by the extensions. Same wording as the Android app
/// (mobile/android/core Copy.kt). Verdicts never say "safe". kk/ru pending native review.
public enum Copy {
    public static func headline(_ v: Verdict, _ lang: Lang) -> String {
        switch v {
        case .dangerous: return L10n("Dangerous", "Опасно", "Қауіпті").pick(lang)
        case .suspicious: return L10n("Suspicious", "Подозрительно", "Күдікті").pick(lang)
        case .noObviousThreatIndicators: return L10n("No known warning signs", "Известных признаков не найдено", "Белгілі белгілер табылмады").pick(lang)
        case .insufficientInformation: return L10n("Not enough to judge", "Недостаточно данных", "Бағалауға дерек жеткіліксіз").pick(lang)
        }
    }

    public static func riskNote(_ lang: Lang) -> String {
        L10n("Risk index is a score from the detectors, not a probability.",
             "Индекс риска — это оценка детекторов, а не вероятность.",
             "Қауіп индексі — детекторлардың бағасы, ықтималдық емес.").pick(lang)
    }

    public static func noKnownSignsCaveat(_ lang: Lang) -> String {
        L10n("This doesn't prove the message is genuine. If it asks for money or codes, check through an official channel you choose.",
             "Это не доказывает, что сообщение настоящее. Если просят деньги или коды — проверьте через официальный канал, который выберете сами.",
             "Бұл хабардың шынайы екенін дәлелдемейді. Ақша не код сұраса, өзіңіз таңдаған ресми арна арқылы тексеріңіз.").pick(lang)
    }

    public static func error(_ code: String, _ lang: Lang) -> String {
        switch code {
        case "network": return L10n("No connection to QORGAN. Check your internet and try again.", "Нет связи с QORGAN. Проверьте интернет и попробуйте снова.", "QORGAN-ға қосылу жоқ. Интернетті тексеріп, қайталаңыз.").pick(lang)
        case "rate_limited": return L10n("Too many checks in a short time. Wait a minute and try again.", "Слишком много проверок подряд. Подождите минуту.", "Тексеру тым көп. Бір минут күтіңіз.").pick(lang)
        case "EMPTY": return L10n("Nothing to check was shared.", "Не передано ничего для проверки.", "Тексеретін ештеңе бөлісілмеді.").pick(lang)
        case "UNSUPPORTED_TYPE": return L10n("QORGAN can check text, links and PNG, JPEG or WebP screenshots.", "QORGAN проверяет текст, ссылки и скриншоты PNG, JPEG или WebP.", "QORGAN мәтінді, сілтемені және PNG, JPEG, WebP скриншоттарын тексереді.").pick(lang)
        case "IMAGE_TOO_LARGE": return L10n("The screenshot is larger than 8 MB.", "Скриншот больше 8 МБ.", "Скриншот 8 МБ-тан үлкен.").pick(lang)
        default: return L10n("The check didn't run. Try again later.", "Проверка не выполнилась. Попробуйте позже.", "Тексеру орындалмады. Кейінірек қайталаңыз.").pick(lang)
        }
    }
}
