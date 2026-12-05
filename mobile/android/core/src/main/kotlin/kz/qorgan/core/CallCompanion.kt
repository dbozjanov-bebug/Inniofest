package kz.qorgan.core

/**
 * The call companion: the same eight questions and four scheme steps as the web page /app/call, so the
 * advice is identical everywhere. Pure logic and copy, no Android and no network: answers and the caller's
 * number never leave the phone. kk and ru copy is pending native-speaker review, like all QORGAN copy.
 */
object CallCompanion {
    enum class Stage { CONTACT, TRUST, PRESSURE, EXTRACTION }
    enum class Level { START, CLEAR, CAUTION, DANGER }
    enum class NumberNote { EMPTY, HIDDEN, OFFICIAL, FOREIGN, RU, KZ, UNCLEAR }

    data class Question(val id: String, val stage: Stage, val text: L10n) {
        /** A "yes" here is what the scheme is for: hang up at once. */
        val critical get() = stage == Stage.EXTRACTION
    }

    /**
     * Short numbers of the source-cited official contacts in backend/app/content/official_sources.json.
     * A test keeps this list in step with that file.
     */
    val OFFICIAL_SHORT = listOf("102", "1400", "1477", "1414")

    val QUESTIONS = listOf(
        Question("authority", Stage.CONTACT, L10n(
            "Do they say they are from a bank, the police, the KNB, a government body or a mobile operator?",
            "Звонящий представился банком, полицией, КНБ, госорганом или оператором связи?",
            "Қоңырау шалушы өзін банк, полиция, ҰҚК, мемлекеттік орган не байланыс операторы ретінде таныстырды ма?")),
        Question("story", Stage.TRUST, L10n(
            "Do they talk about a relative in trouble, a prize, a payout, a job or easy income?",
            "Рассказывают о родственнике в беде, выигрыше, выплате, работе или лёгком доходе?",
            "Туысыңыздың қиын жағдайы, ұтыс, төлем, жұмыс не оңай табыс туралы айта ма?")),
        Question("account", Stage.PRESSURE, L10n(
            "Do they say something is wrong with your account: a suspicious payment, a loan in your name, a block?",
            "Говорят, что со счётом что-то не так: подозрительная операция, кредит на ваше имя, блокировка?",
            "Шотыңызда мәселе бар дей ме: күдікті операция, сіздің атыңызға несие, бұғаттау?")),
        Question("hurry", Stage.PRESSURE, L10n(
            "Do they rush you, scare you with consequences or ask you to tell no one?",
            "Торопят, пугают последствиями или просят никому не говорить?",
            "Асықтыра ма, салдармен қорқыта ма не ешкімге айтпауды сұрай ма?")),
        Question("switch", Stage.PRESSURE, L10n(
            "Do they ask you to move to WhatsApp or Telegram, or to wait for a call from “another specialist”?",
            "Просят перейти в WhatsApp или Telegram или ждать звонка «другого специалиста»?",
            "WhatsApp не Telegram-ға өтуді не «басқа маманның» қоңырауын күтуді сұрай ма?")),
        Question("code", Stage.EXTRACTION, L10n(
            "Do they ask for a code from an SMS, a password, the CVV or your card number?",
            "Просят назвать код из СМС, пароль, CVV или номер карты?",
            "СМС-тегі кодты, құпиясөзді, CVV не карта нөмірін сұрай ма?")),
        Question("money", Stage.EXTRACTION, L10n(
            "Do they suggest moving money to a “safe account”, withdrawing cash or taking out a loan?",
            "Предлагают перевести деньги на «безопасный счёт», снять наличные или оформить кредит?",
            "Ақшаны «қауіпсіз шотқа» аударуды, қолма-қол шешуді не несие рәсімдеуді ұсына ма?")),
        Question("app", Stage.EXTRACTION, L10n(
            "Do they ask you to install an app or share your screen?",
            "Просят установить приложение или включить демонстрацию экрана?",
            "Қосымша орнатуды не экранды көрсетуді сұрай ма?")),
    )

    /** answers: question id to true (yes) or false (no); unanswered ids are absent. */
    fun level(answers: Map<String, Boolean>): Level {
        val yes = QUESTIONS.filter { answers[it.id] == true }
        return when {
            yes.any { it.critical } -> Level.DANGER
            yes.isNotEmpty() -> Level.CAUTION
            answers.isNotEmpty() -> Level.CLEAR
            else -> Level.START
        }
    }

    fun furthest(answers: Map<String, Boolean>): Stage? =
        QUESTIONS.filter { answers[it.id] == true }.maxOfOrNull { it.stage }

    /** What the displayed number can and cannot tell. It never proves who is calling. */
    fun numberNote(raw: String?): Pair<NumberNote, String?> {
        if (raw == null) return NumberNote.HIDDEN to null
        val digits = raw.filter { it.isDigit() || it == '+' }
        if (digits.none { it.isDigit() }) return NumberNote.EMPTY to null
        val plain = digits.removePrefix("+")
        if (plain in OFFICIAL_SHORT) return NumberNote.OFFICIAL to plain
        // +7 / 8 / 7 followed by ten digits: Kazakhstan numbers start 6xx or 7xx, the rest of +7 is Russia.
        Regex("^(?:\\+7|8|7)(\\d{10})$").find(digits)?.let { m ->
            return (if (m.groupValues[1].first() in "67") NumberNote.KZ else NumberNote.RU) to null
        }
        if (digits.startsWith("+") || digits.startsWith("00")) return NumberNote.FOREIGN to null
        return NumberNote.UNCLEAR to null
    }

    // ------------------------------------------------------------------ copy
    object Text {
        val notifTitle = L10n("A number not in your contacts is calling", "Звонит номер не из ваших контактов", "Контактілеріңізде жоқ нөмір қоңырау шалып тұр")
        val notifBody = L10n("Open Qorgau if they ask for codes, money or an app.", "Откройте Qorgau, если просят код, деньги или приложение.", "Код, ақша не қосымша сұраса, Qorgau-ды ашыңыз.")
        val notifAction = L10n("Open companion", "Открыть компаньона", "Көмекшіні ашу")
        val channel = L10n("Calls from unknown numbers", "Звонки с неизвестных номеров", "Белгісіз нөмірлерден қоңыраулар")
        val title = L10n("Someone is calling me", "Мне звонят", "Маған қоңырау шалып жатыр")
        val private = L10n("Answers stay on this phone.", "Ответы остаются на этом телефоне.", "Жауаптар осы телефонда қалады.")
        val yes = L10n("Yes", "Да", "Иә")
        val no = L10n("No", "Нет", "Жоқ")
        val back = L10n("Back", "Назад", "Артқа")
        val cont = L10n("Continue the questions", "Продолжить вопросы", "Сұрақтарды жалғастыру")
        val of = L10n("Question {n} of {m}", "Вопрос {n} из {m}", "{m} сұрақтың {n}-сі")
        val stop = L10n("Hang up now", "Положите трубку сейчас", "Тұтқаны қазір қойыңыз")
        val stopWhy = L10n(
            "This is the last step of a scheme. Do not say or transfer anything. Call the organisation back yourself.",
            "Это последний шаг схемы. Ничего не называйте и не переводите. Перезвоните в организацию сами.",
            "Бұл схеманың соңғы қадамы. Ештеңе айтпаңыз және аудармаңыз. Ұйымға өзіңіз қайта хабарласыңыз.")
        val caution = L10n("Stop the call and call back yourself", "Прервите разговор и перезвоните сами", "Әңгімені тоқтатып, өзіңіз қайта қоңырау шалыңыз")
        val cautionWhy = L10n(
            "Call the organisation back on its official number, from its website or the back of your card.",
            "Перезвоните в организацию по официальному номеру — с её сайта или с обратной стороны карты.",
            "Ұйымға ресми нөмірі бойынша — сайтынан не картаның артқы жағынан — хабарласыңыз.")
        val clear = L10n("No signs of a scheme so far", "Пока признаков схемы нет", "Әзірге схема белгілері жоқ")
        val clearWhy = L10n(
            "If they ask for a code, money, card details or an app at any point, hang up.",
            "Если в любой момент попросят код, деньги, данные карты или приложение, кладите трубку.",
            "Кез келген сәтте код, ақша, карта деректерін не қосымша сұраса, тұтқаны қойыңыз.")
        val say = L10n("What to say to end the call", "Что сказать, чтобы закончить разговор", "Әңгімені аяқтау үшін не айту керек")
        val phrases = listOf(
            L10n("“I will call the bank myself on the number on my card.”", "«Я сам перезвоню в банк по номеру на карте».", "«Банкке картадағы нөмір бойынша өзім хабарласамын»."),
            L10n("“I do not give codes or passwords over the phone.”", "«Коды и пароли я по телефону не называю».", "«Код пен құпиясөзді телефонмен айтпаймын»."),
        )
        val ended = L10n("The call has ended", "Разговор закончен", "Әңгіме аяқталды")
        val help = L10n(
            "Already gave a code or paid? Call your bank now on the number on your card to block it, then the police on 102.",
            "Уже назвали код или перевели? Сразу позвоните в банк по номеру на карте, чтобы её заблокировать, затем в полицию по 102.",
            "Кодты айтып не ақша аударып қойдыңыз ба? Картаны бұғаттау үшін бірден картадағы нөмір бойынша банкке, содан кейін 102 полицияға хабарласыңыз.")
        val enable = L10n("Turn on the call companion", "Включить компаньона звонков", "Қоңырау көмекшісін қосу")
        val enableWhy = L10n(
            "When a number that is not in your contacts calls, Qorgau shows a notification. Qorgau does not read your contacts, call log or SMS and never blocks or answers calls.",
            "Когда звонит номер не из ваших контактов, Qorgau покажет уведомление. Qorgau не читает контакты, журнал звонков и СМС и никогда не блокирует и не принимает звонки.",
            "Контактілеріңізде жоқ нөмір қоңырау шалғанда, Qorgau хабарландыру көрсетеді. Qorgau контактілерді, қоңыраулар журналын және СМС-ті оқымайды, қоңырауларды ешқашан бұғаттамайды және қабылдамайды.")
        val enabled = L10n("The call companion is on.", "Компаньон звонков включён.", "Қоңырау көмекшісі қосулы.")
        val unsupported = L10n("The call companion needs Android 10 or newer. You can still open it by hand.", "Компаньону звонков нужен Android 10 или новее. Открыть его вручную можно и так.", "Қоңырау көмекшісіне Android 10 не жаңарағы керек. Оны қолмен ашуға болады.")
        val open = L10n("Open the call companion", "Открыть компаньона звонков", "Қоңырау көмекшісін ашу")

        fun level(l: Level) = when (l) {
            Level.DANGER -> stop to stopWhy
            Level.CAUTION -> caution to cautionWhy
            Level.CLEAR, Level.START -> clear to clearWhy
        }

        fun number(n: NumberNote, matched: String?, lang: Lang): String? = when (n) {
            NumberNote.EMPTY -> null
            NumberNote.HIDDEN -> L10n("The number is hidden. Treat the call as unknown.", "Номер скрыт. Считайте звонок неизвестным.", "Нөмір жасырын. Қоңырауды белгісіз деп санаңыз.").pick(lang)
            NumberNote.OFFICIAL -> L10n(
                "This matches the official number {n}, but a displayed number can be faked. Hang up and dial {n} yourself.",
                "Номер совпадает с официальным {n}, но отображаемый номер можно подделать. Положите трубку и наберите {n} сами.",
                "Нөмір ресми {n} нөмірімен сәйкес, бірақ көрсетілген нөмірді жасауға болады. Тұтқаны қойып, {n} нөмірін өзіңіз теріңіз.").pick(lang).replace("{n}", matched.orEmpty())
            NumberNote.FOREIGN -> L10n(
                "Not a Kazakhstan number. If they say they are a Kazakhstan bank or government body, hang up and call back yourself.",
                "Номер не казахстанский. Если звонящий называет себя казахстанским банком или госорганом, положите трубку и перезвоните сами.",
                "Нөмір қазақстандық емес. Өзін қазақстандық банк не мемлекеттік орган деп атаса, тұтқаны қойып, өзіңіз хабарласыңыз.").pick(lang)
            NumberNote.RU -> L10n(
                "A Russian number. If they say they are a Kazakhstan bank or government body, hang up and call back yourself.",
                "Российский номер. Если звонящий называет себя казахстанским банком или госорганом, положите трубку и перезвоните сами.",
                "Ресейлік нөмір. Өзін қазақстандық банк не мемлекеттік орган деп атаса, тұтқаны қойып, өзіңіз хабарласыңыз.").pick(lang)
            NumberNote.KZ -> L10n(
                "A Kazakhstan number. The number itself proves nothing: scammers call from local numbers too.",
                "Казахстанский номер. Сам номер ничего не доказывает: мошенники тоже звонят с местных номеров.",
                "Қазақстандық нөмір. Нөмірдің өзі ештеңені дәлелдемейді: алаяқтар да жергілікті нөмірден қоңырау шалады.").pick(lang)
            NumberNote.UNCLEAR -> L10n(
                "A number does not prove who is calling.",
                "Номер не доказывает, кто звонит.",
                "Нөмір кім қоңырау шалып тұрғанын дәлелдемейді.").pick(lang)
        }
    }
}
