import XCTest
@testable import QorganCore

/// Mirrors mobile/ios/reference/test_device_filter.py so the Swift port can be checked
/// against the same cases on macOS. NOT RUN in the development environment.
final class DeviceFilterTests: XCTestCase {
    var filter: DeviceFilter!
    override func setUpWithError() throws { filter = try DeviceFilter.bundled() }

    func testLegitMessagesAreNotJunk() {
        for text in [
            "Код подтверждения: 4821. Никому не сообщайте этот код, даже сотрудникам банка.",
            "Растау коды: 5512. Бұл кодты ешкімге айтпаңыз.",
            "Your verification code is 118204. Never share this code with anyone.",
            "Мама, я задержусь, буду в 8",
            "Ваш заказ доставлен в пункт выдачи. Срок хранения 5 дней.",
            "Счёт за коммунальные услуги за ноябрь: 12 400 ₸. Оплатить можно в приложении банка.",
            "Срочно перезвони, когда сможешь",
            "Наш новый сайт: dala-shop.site",
        ] { XCTAssertFalse(filter.decide(text).junk, text) }
    }

    func testClearScamsAreJunk() {
        for text in [
            "Служба безопасности банка: по вашей карте подозрительная операция. Срочно назовите код из SMS.",
            "Ваши средства под угрозой. Переведите их на безопасный счёт в течение 30 минут.",
            "Картаңыз бұғатталды. Келген кодты дереу айтыңыз.",
            "Your account is suspended. Send the code you received to restore access immediately.",
            "Установите AnyDesk, чтобы сотрудник банка защитил ваш счёт. Это срочно.",
            "Вам положена компенсация 85 000 ₸. Получите сегодня: kompensaciya-kz.top/pay",
        ] { XCTAssertTrue(filter.decide(text).junk, text) }
    }

    func testNegationWindowCountsCodePoints() {
        // Emoji are one code point but two UTF-16 units; the window must not shrink.
        XCTAssertFalse(filter.decide("😀😀 Никому не сообщайте код 1234").junk)
    }
}

final class ShareParserTests: XCTestCase {
    func testLinkVsText() throws {
        XCTAssertEqual(try ShareParser.fromText("https://dala-bank-secure.top/login").get().payload, .link("https://dala-bank-secure.top/login"))
        if case .text = try ShareParser.fromText("Оплатите штраф: https://egov-shtraf.top").get().payload {} else { XCTFail() }
    }

    func testTruncatesOnCodePoints() throws {
        let r = try ShareParser.fromText(String(repeating: "Қ", count: 7999) + "😀😀").get()
        XCTAssertTrue(r.truncated)
        if case .text(let t) = r.payload { XCTAssertEqual(t.unicodeScalars.count, 8000) } else { XCTFail() }
    }

    func testImages() {
        XCTAssertEqual(ShareParser.fromImage(Data([1]), mimeType: "image/gif"), .failure(.unsupportedType))
        XCTAssertEqual(ShareParser.fromImage(Data(count: ShareParser.maxImageBytes + 1), mimeType: "image/png"), .failure(.imageTooLarge))
    }

    func testCopyNeverSaysSafe() {
        for v in Verdict.allCases { for l in Lang.allCases {
            let h = Copy.headline(v, l).lowercased()
            XCTAssertFalse(h.contains("safe") || h.contains("безопасн") || h.contains("қауіпсіз"), h)
        } }
    }
}
