import QorganCore
import SwiftUI

/// Container app required by iOS for the two extensions. It explains how to use them;
/// it requests no permissions and stores nothing. NOT BUILT in the development environment.
@main
struct QorganApp: App {
    var body: some Scene { WindowGroup { HowItWorks() } }
}

struct HowItWorks: View {
    private let lang = Lang()
    private func t(_ en: String, _ ru: String, _ kk: String) -> String { L10n(en, ru, kk).pick(lang) }

    var body: some View {
        NavigationStack {
            List {
                Section(t("Check a message", "Проверить сообщение", "Хабарды тексеру")) {
                    Text(t("In Messages, WhatsApp, Telegram or Mail, press and hold the message, choose Share, then QORGAN. You can also share a screenshot or a link.",
                           "В «Сообщениях», WhatsApp, Telegram или Почте нажмите и удерживайте сообщение, выберите «Поделиться», затем QORGAN. Можно поделиться и скриншотом или ссылкой.",
                           "Хабарламалар, WhatsApp, Telegram не Поштада хабарды басып тұрып, «Бөлісу», содан кейін QORGAN таңдаңыз. Скриншотпен не сілтемемен де бөлісуге болады."))
                }
                Section(t("Filter unknown SMS senders", "Фильтр SMS от неизвестных", "Белгісіз SMS сүзгісі")) {
                    Text(t("Settings › Apps › Messages › Unknown & Spam › turn on QORGAN. Only SMS from numbers not in your contacts are checked, on this iPhone. Text is never sent anywhere. Strong scam matches go to the Junk folder; nothing is deleted.",
                           "Настройки › Приложения › Сообщения › Неизвестные и спам › включите QORGAN. Проверяются только SMS от номеров не из контактов, на этом iPhone. Текст никуда не отправляется. Явные мошеннические сообщения попадают в «Спам»; ничего не удаляется.",
                           "Параметрлер › Қосымшалар › Хабарламалар › Белгісіз және спам › QORGAN қосыңыз. Тек контактіде жоқ нөмірлерден келген SMS осы iPhone-да тексеріледі. Мәтін ешқайда жіберілмейді. Анық алаяқтық хабарлар «Спам» қалтасына түседі; ештеңе өшірілмейді."))
                }
                Section(t("What QORGAN can't do", "Чего QORGAN не умеет", "QORGAN не істей алмайды")) {
                    Text(t("It can't read your WhatsApp, Telegram or iMessage chats, and it can miss new tricks.",
                           "Он не может читать ваши чаты WhatsApp, Telegram или iMessage и может пропустить новые уловки.",
                           "Ол WhatsApp, Telegram не iMessage чаттарыңызды оқи алмайды және жаңа айла-тәсілдерді өткізіп алуы мүмкін."))
                }
            }
            .navigationTitle("QORGAN")
        }
    }
}
