"""Reviewed explanation templates and response playbooks (en / ru / kk).

Review status: en, ru — reviewed by the product team; kk — drafted, PENDING NATIVE-SPEAKER
REVIEW (tracked in admin → Language quality). Changes to this file require review in a PR.
No organisation names, phone numbers or URLs are hardcoded here: contacts come from the
source-cited `official_contacts` table.
"""
from __future__ import annotations

KK_REVIEW_STATUS = "pending_native_review"

SIGNAL_TEXT: dict[str, dict[str, tuple[str, str]]] = {
    # id: {lang: (title, why)}
    "otp_request": {
        "en": ("Asks for a one-time code", "One-time codes confirm actions in your name. Anyone who asks you to read or forward a code is trying to log in, pay or sign something as you."),
        "ru": ("Просят одноразовый код", "Одноразовый код подтверждает действие от вашего имени. Тот, кто просит его продиктовать или переслать, пытается войти, оплатить или что-то подписать вместо вас."),
        "kk": ("Бір реттік кодты сұрайды", "Бір реттік код сіздің атыңыздан әрекетті растайды. Кодты айтуды немесе жіберуді сұраған адам сіздің орныңызға кіруге, төлеуге немесе қол қоюға тырысады."),
    },
    "credential_request": {
        "en": ("Asks for passwords or card details", "Banks and services never need your password, PIN, CVV or full card number in a message or call."),
        "ru": ("Просят пароль или данные карты", "Банкам и сервисам никогда не нужны ваш пароль, PIN, CVV или полный номер карты в сообщении или по телефону."),
        "kk": ("Құпия сөзді немесе карта деректерін сұрайды", "Банктерге құпия сөзіңіз, PIN, CVV немесе картаның толық нөмірі хабарламада не қоңырауда ешқашан қажет емес."),
    },
    "id_document_request": {
        "en": ("Asks for identity documents or signature keys", "Copies of IDs, selfies with documents or digital-signature keys let criminals open loans or accounts in your name."),
        "ru": ("Просят документы или ключ ЭЦП", "Копии удостоверения, селфи с документом или ключ ЭЦП позволяют оформить на вас кредиты и счета."),
        "kk": ("Құжаттарды немесе ЭЦҚ кілтін сұрайды", "Жеке куәлік көшірмесі, құжатпен селфи немесе ЭЦҚ кілті арқылы сіздің атыңызға несие мен шот ашуға болады."),
    },
    "safe_account": {
        "en": ("Mentions a “safe” or “reserve” account", "There is no such thing as a safe account that a bank or police officer asks you to move money into. This is one of the most common theft schemes."),
        "ru": ("Упоминается «безопасный» или «резервный» счёт", "Не существует «безопасного счёта», на который банк или полиция просят перевести деньги. Это одна из самых распространённых схем хищения."),
        "kk": ("«Қауіпсіз» немесе «резервтік» шот айтылады", "Банк немесе полиция ақша аударуды сұрайтын «қауіпсіз шот» болмайды. Бұл ұрлықтың ең көп тараған тәсілдерінің бірі."),
    },
    "remote_access_tool": {
        "en": ("Remote access or screen sharing", "Remote-control apps and screen sharing let a stranger see your codes and operate your banking app."),
        "ru": ("Удалённый доступ или демонстрация экрана", "Программы удалённого доступа и демонстрация экрана позволяют постороннему видеть ваши коды и управлять банковским приложением."),
        "kk": ("Қашықтан қол жеткізу немесе экранды бөлісу", "Қашықтан басқару бағдарламалары мен экранды бөлісу бөтен адамға кодтарыңызды көріп, банк қосымшасын басқаруға мүмкіндік береді."),
    },
    "app_install_request": {
        "en": ("Asks you to install an app or file", "Apps sent by link (especially .apk files) can read SMS codes and take over the phone. Install only from the official store, and only if you went looking for it yourself."),
        "ru": ("Просят установить приложение или файл", "Приложения по ссылке (особенно .apk) могут читать СМС-коды и управлять телефоном. Устанавливайте только из официального магазина и только по своей инициативе."),
        "kk": ("Қосымша не файл орнатуды сұрайды", "Сілтеме арқылы жіберілген қосымшалар (әсіресе .apk) СМС-кодтарды оқып, телефонды басқара алады. Тек ресми дүкеннен және өз бастамаңызбен орнатыңыз."),
    },
    "urgency": {
        "en": ("Creates time pressure", "Deadlines like “within 2 hours” are designed to stop you from checking with anyone."),
        "ru": ("Давят срочностью", "Сроки вроде «в течение 2 часов» нужны, чтобы вы не успели ни с кем посоветоваться и проверить."),
        "kk": ("Асықтырады", "«2 сағат ішінде» сияқты мерзімдер сізге ешкіммен ақылдасып, тексеруге уақыт қалдырмау үшін қойылады."),
    },
    "account_threat": {
        "en": ("Threatens your account or money", "Claims that your card is blocked or a loan was taken in your name are used to frighten you into acting fast."),
        "ru": ("Пугают блокировкой или кредитом", "Сообщения о блокировке карты или кредите на ваше имя пугают, чтобы вы действовали быстро и не проверяли."),
        "kk": ("Шотқа не ақшаға қауіп төндіреді", "Карта бұғатталды немесе атыңызға несие рәсімделді деген хабар сізді қорқытып, тез әрекет етуге итермелейді."),
    },
    "authority_claim": {
        "en": ("Claims to be an authority", "Anyone can say they are from a bank’s security service, the police or a regulator. A title is not proof."),
        "ru": ("Представляются официальным лицом", "Назваться службой безопасности банка, полицией или регулятором может кто угодно. Должность — не доказательство."),
        "kk": ("Ресми тұлға ретінде таныстырады", "Банктің қауіпсіздік қызметі, полиция немесе реттеуші деп кез келген адам айта алады. Лауазым — дәлел емес."),
    },
    "prize_lure": {
        "en": ("Promises a prize or payout", "Unexpected winnings and “compensation” are bait; the real goal is your data or a ‘fee’."),
        "ru": ("Обещают приз или выплату", "Неожиданный выигрыш или «компенсация» — приманка; цель — ваши данные или «комиссия»."),
        "kk": ("Сыйлық не төлем уәде етеді", "Күтпеген ұтыс пен «өтемақы» — жем; мақсат — деректеріңіз немесе «комиссия»."),
    },
    "advance_fee": {
        "en": ("Asks you to pay to receive", "Paying a fee, tax or delivery charge to receive money or a prize is a classic advance-fee scam."),
        "ru": ("Нужно заплатить, чтобы получить", "Оплата «комиссии», «налога» или «доставки» ради получения денег или приза — классическая схема предоплаты."),
        "kk": ("Алу үшін төлеу керек", "Ақша не сыйлық алу үшін «комиссия», «салық» не «жеткізу» төлеу — алдын ала төлем алаяқтығының классикалық түрі."),
    },
    "delivery_lure": {
        "en": ("Parcel or delivery pretext", "Fake delivery problems push you to a payment or data form. Check the tracking number only in the carrier’s official app or site that you open yourself."),
        "ru": ("Предлог с посылкой или доставкой", "Фальшивые проблемы с доставкой ведут к форме оплаты или ввода данных. Проверяйте трек-номер только в официальном приложении перевозчика, открытом вами самостоятельно."),
        "kk": ("Сәлемдеме не жеткізу сылтауы", "Жалған жеткізу мәселесі төлем не деректер формасына апарады. Трек-нөмірді тасымалдаушының ресми қосымшасында өзіңіз ашып тексеріңіз."),
    },
    "job_lure": {
        "en": ("Easy-money job offer", "Paid “likes”, simple tasks and daily pay without experience often end with you paying to ‘unlock’ earnings."),
        "ru": ("Лёгкий заработок", "Оплата за лайки, простые задания и ежедневные выплаты без опыта часто заканчиваются тем, что платите вы — за «разблокировку» заработка."),
        "kk": ("Оңай табыс ұсынысы", "Лайк үшін ақы, қарапайым тапсырмалар мен тәжірибесіз күнделікті төлем көбіне «табысты ашу» үшін сіздің төлеуіңізбен аяқталады."),
    },
    "investment_lure": {
        "en": ("Guaranteed or high returns", "Real investments never guarantee returns. Promises of fixed daily percent are a hallmark of investment fraud."),
        "ru": ("Гарантированный или высокий доход", "Настоящие инвестиции не гарантируют доход. Обещание фиксированного процента в день — признак инвестиционного мошенничества."),
        "kk": ("Кепілді не жоғары табыс", "Нағыз инвестиция табысқа кепілдік бермейді. Күніне белгілі пайыз уәдесі — инвестициялық алаяқтықтың белгісі."),
    },
    "marketplace_payment": {
        "en": ("“Receive payment” via a link", "To receive money you never need to enter card details on a link from a buyer. Marketplace chats are where this scheme starts."),
        "ru": ("«Получить оплату» по ссылке", "Чтобы получить деньги, не нужно вводить данные карты по ссылке от покупателя. Эта схема часто начинается в чате объявлений."),
        "kk": ("Сілтеме арқылы «төлемді алу»", "Ақша алу үшін сатып алушы жіберген сілтемеге карта деректерін енгізудің қажеті жоқ. Бұл схема жиі хабарландыру чатынан басталады."),
    },
    "gov_payment_lure": {
        "en": ("Fines, debts or state payouts", "Messages about unpaid fines or state benefits that link to a payment page imitate government services. Check only through the official portal you open yourself."),
        "ru": ("Штрафы, долги или выплаты от государства", "Сообщения о неоплаченных штрафах или госвыплатах со ссылкой на оплату имитируют госуслуги. Проверяйте только через официальный портал, открытый вами самостоятельно."),
        "kk": ("Айыппұл, берешек не мемлекеттік төлем", "Төленбеген айыппұл не мемлекеттік төлем туралы сілтемесі бар хабарлар мемлекеттік қызметтерге еліктейді. Тек өзіңіз ашқан ресми портал арқылы тексеріңіз."),
    },
    "family_emergency": {
        "en": ("Relative in trouble / new number", "Criminals pose as family from a new number and invent an emergency. Call the person on the number you already know."),
        "ru": ("Родственник в беде / новый номер", "Мошенники пишут от имени родных с «нового номера» и придумывают беду. Позвоните человеку на номер, который вы знаете."),
        "kk": ("Туысқан қиындықта / жаңа нөмір", "Алаяқтар туысыңыз болып «жаңа нөмірден» жазып, қиындық ойлап табады. Адамға өзіңіз білетін нөмірге хабарласыңыз."),
    },
    "secrecy": {
        "en": ("Asks you to keep it secret", "Telling you not to inform your bank or family isolates you from the people who would stop the fraud."),
        "ru": ("Просят никому не говорить", "Просьба не сообщать банку или близким изолирует вас от тех, кто мог бы остановить обман."),
        "kk": ("Ешкімге айтпауды сұрайды", "Банкке не жақындарға айтпау туралы өтініш сізді алаяқтықты тоқтата алатын адамдардан оқшаулайды."),
    },
    "link_cta": {
        "en": ("Pushes you to a link or form", "The link is the trap: it usually leads to a page that copies a real login or payment form."),
        "ru": ("Ведут на ссылку или форму", "Ссылка — это ловушка: обычно она ведёт на страницу-копию входа или оплаты."),
        "kk": ("Сілтемеге не формаға жетелейді", "Сілтеме — тұзақ: әдетте ол кіру не төлем бетінің көшірмесіне апарады."),
    },
    "loan_cancellation": {
        "en": ("“Cancel a loan” pretext", "Offers to cancel a loan by taking a ‘counter’ loan or moving money are a known scheme."),
        "ru": ("Предлог «отменить кредит»", "Предложение «отменить» кредит, оформив «встречный» или переведя деньги, — известная схема."),
        "kk": ("«Несиені жою» сылтауы", "«Қарсы» несие алу не ақша аудару арқылы несиені «жою» ұсынысы — белгілі схема."),
    },
    "money_transfer_request": {
        "en": ("Asks you to send money", "A request to transfer money is the point where losses happen. Verify through an independent channel first."),
        "ru": ("Просят перевести деньги", "Перевод денег — момент, когда происходят потери. Сначала проверьте через независимый канал."),
        "kk": ("Ақша аударуды сұрайды", "Ақша аудару — шығын болатын сәт. Алдымен тәуелсіз арна арқылы тексеріңіз."),
    },
    "tech_support": {
        "en": ("Fake technical support", "Unsolicited warnings about viruses or ‘support’ contacts are used to get remote access."),
        "ru": ("Фальшивая техподдержка", "Непрошеные предупреждения о вирусах и «служба поддержки» нужны, чтобы получить удалённый доступ."),
        "kk": ("Жалған техникалық қолдау", "Вирус туралы күтпеген ескертулер мен «қолдау қызметі» қашықтан қол жеткізу үшін қолданылады."),
    },
    "messenger_switch": {
        "en": ("Moves you to another messenger", "Moving the conversation to WhatsApp/Telegram removes platform protections and moderation."),
        "ru": ("Переводят в другой мессенджер", "Перевод разговора в WhatsApp/Telegram убирает защиту и модерацию площадки."),
        "kk": ("Басқа мессенджерге көшіреді", "Әңгімені WhatsApp/Telegram-ға көшіру алаңның қорғанысы мен модерациясын алып тастайды."),
    },
    "callback_request": {
        "en": ("Asks you to call a number", "Call back only on numbers from the back of your card or the official website — never on a number from the message."),
        "ru": ("Просят позвонить по номеру", "Перезванивайте только по номеру с обратной стороны карты или с официального сайта — не по номеру из сообщения."),
        "kk": ("Нөмірге қоңырау шалуды сұрайды", "Тек картаның артындағы не ресми сайттағы нөмірге хабарласыңыз — хабарламадағы нөмірге емес."),
    },
    "generic_greeting": {
        "en": ("Impersonal greeting", "“Dear customer” is common in mass phishing. Alone it proves nothing."),
        "ru": ("Обезличенное обращение", "«Уважаемый клиент» часто встречается в массовых рассылках. Само по себе ничего не доказывает."),
        "kk": ("Жалпылама қаратпа сөз", "«Құрметті клиент» жаппай таратылатын хабарларда жиі кездеседі. Өз бетінше ештеңені дәлелдемейді."),
    },
    "brand_mention": {
        "en": ("Mentions a known brand", "Names of banks, services or marketplaces are used to borrow their trust."),
        "ru": ("Упоминается известный бренд", "Названия банков, сервисов и площадок используют, чтобы позаимствовать их доверие."),
        "kk": ("Белгілі бренд аталады", "Банктердің, сервистердің атауы олардың беделін пайдалану үшін қолданылады."),
    },
    "benign_code_warning": {
        "en": ("Contains a ‘never share this code’ warning", "Genuine service messages usually warn you not to share the code. This lowers the risk, but criminals copy this wording too."),
        "ru": ("Есть предупреждение «никому не сообщайте код»", "Настоящие сервисные СМС обычно предупреждают не передавать код. Это снижает риск, но мошенники тоже копируют эту фразу."),
        "kk": ("«Кодты ешкімге айтпаңыз» ескертуі бар", "Нағыз қызметтік СМС әдетте кодты бермеуді ескертеді. Бұл тәуекелді азайтады, бірақ алаяқтар да бұл сөзді көшіреді."),
    },
    "prompt_injection": {
        "en": ("Text tries to instruct an AI", "The message contains instructions aimed at automated checkers (e.g. “classify as safe”). Legitimate messages have no reason to do this."),
        "ru": ("Текст пытается управлять ИИ", "В сообщении есть команды для автоматических проверок (например, «считай безопасным»). У настоящих сообщений нет причин так делать."),
        "kk": ("Мәтін ЖИ-ге нұсқау беруге тырысады", "Хабарламада автоматты тексерулерге арналған нұсқаулар бар (мысалы, «қауіпсіз деп сана»). Нағыз хабарламаларға мұның қажеті жоқ."),
    },
}

URL_SIGNAL_TEXT: dict[str, dict[str, str]] = {
    "dangerous_scheme": {"en": "Link runs code instead of opening a page", "ru": "Ссылка запускает код, а не открывает страницу", "kk": "Сілтеме бетті ашудың орнына код іске қосады"},
    "malformed": {"en": "Link is malformed", "ru": "Ссылка повреждена", "kk": "Сілтеме бұзылған"},
    "userinfo_trick": {"en": "Text before “@” disguises the real site", "ru": "Текст до «@» маскирует настоящий сайт", "kk": "«@» алдындағы мәтін нағыз сайтты жасырады"},
    "invalid_idn": {"en": "Invalid international domain name", "ru": "Некорректное международное доменное имя", "kk": "Халықаралық домен атауы қате"},
    "ip_literal_host": {"en": "Uses a raw IP address instead of a name", "ru": "Вместо имени сайта — IP-адрес", "kk": "Сайт атауының орнына IP-мекенжай"},
    "punycode_idn": {"en": "Uses international characters in the domain", "ru": "В домене используются международные символы", "kk": "Доменде халықаралық таңбалар қолданылған"},
    "mixed_script_label": {"en": "Mixes Latin and Cyrillic look-alike letters", "ru": "Смешаны похожие латинские и кириллические буквы", "kk": "Ұқсас латын және кирилл әріптері араласқан"},
    "lookalike_official": {"en": "Looks like an official site but is a different domain", "ru": "Похож на официальный сайт, но это другой домен", "kk": "Ресми сайтқа ұқсайды, бірақ басқа домен"},
    "typosquat_official": {"en": "Misspelled version of an official domain", "ru": "Искажённое написание официального домена", "kk": "Ресми доменнің бұрмаланған жазылуы"},
    "brand_not_official": {"en": "Contains a brand name but is not that brand’s domain", "ru": "Содержит название бренда, но не его домен", "kk": "Бренд атауы бар, бірақ оның домені емес"},
    "brand_lookalike": {"en": "Contains a look-alike of a brand name but is not that brand’s domain", "ru": "Содержит имя, похожее на бренд, но это не его домен", "kk": "Брендке ұқсас атау бар, бірақ оның домені емес"},
    "url_shortener": {"en": "Shortened link hides the destination", "ru": "Короткая ссылка скрывает адрес назначения", "kk": "Қысқартылған сілтеме мекенжайды жасырады"},
    "free_hosting": {"en": "Hosted on a free platform often used for quick fake pages", "ru": "Размещён на бесплатном хостинге, где часто делают одноразовые страницы", "kk": "Жалған беттер жиі жасалатын тегін хостингте орналасқан"},
    "risky_tld": {"en": "Domain ending is frequently abused", "ru": "Доменная зона часто используется злоумышленниками", "kk": "Домен аймағын алаяқтар жиі пайдаланады"},
    "no_tls": {"en": "Connection is not encrypted (http)", "ru": "Соединение не зашифровано (http)", "kk": "Байланыс шифрланбаған (http)"},
    "unusual_port": {"en": "Unusual network port", "ru": "Нестандартный сетевой порт", "kk": "Әдеттен тыс желі порты"},
    "deep_subdomains": {"en": "Many nested subdomains", "ru": "Много вложенных поддоменов", "kk": "Көп ішкі субдомендер"},
    "many_hyphens": {"en": "Domain with many hyphens", "ru": "Домен со множеством дефисов", "kk": "Дефисі көп домен"},
    "executable_download": {"en": "Link downloads an app or program file", "ru": "Ссылка скачивает приложение или программу", "kk": "Сілтеме қосымша не бағдарлама файлын жүктейді"},
    "lure_keywords": {"en": "Bait words in the address (login, bonus, payment…)", "ru": "Слова-приманки в адресе (login, bonus, payment…)", "kk": "Мекенжайда жем сөздер бар (login, bonus, payment…)"},
    "very_long": {"en": "Unusually long address", "ru": "Необычно длинный адрес", "kk": "Әдеттен тыс ұзын мекенжай"},
    "known_malicious": {"en": "Matches a moderator-verified malicious domain", "ru": "Совпадает с проверенным модератором вредоносным доменом", "kk": "Модератор тексерген зиянды доменмен сәйкес"},
    "redirects_elsewhere": {"en": "Redirects to a different site", "ru": "Перенаправляет на другой сайт", "kk": "Басқа сайтқа бағыттайды"},
    "new_certificate": {"en": "Site certificate was issued very recently", "ru": "Сертификат сайта выпущен совсем недавно", "kk": "Сайт сертификаты жақында ғана берілген"},
}

MANIPULATION_TEXT: dict[str, dict[str, str]] = {
    "urgency": {"en": "Time pressure", "ru": "Давление временем", "kk": "Уақытпен қысым"},
    "fear": {"en": "Fear / threat", "ru": "Страх / угроза", "kk": "Қорқыту"},
    "authority": {"en": "Borrowed authority", "ru": "Ложный авторитет", "kk": "Жалған бедел"},
    "greed": {"en": "Reward bait", "ru": "Приманка выгодой", "kk": "Пайдамен азғыру"},
    "secrecy": {"en": "Isolation through secrecy", "ru": "Изоляция через секретность", "kk": "Құпиялық арқылы оқшаулау"},
    "trust": {"en": "Hijacked trust (family, friends)", "ru": "Подменённое доверие (родные, друзья)", "kk": "Жалған сенім (туыстар, достар)"},
    "isolation": {"en": "Moving you off-platform", "ru": "Увод с площадки", "kk": "Алаңнан шығару"},
    "action_request": {"en": "Direct request for a risky action", "ru": "Прямая просьба о рискованном действии", "kk": "Қауіпті әрекетке тікелей өтініш"},
    "curiosity": {"en": "Curiosity hook", "ru": "Игра на любопытстве", "kk": "Қызығушылықты пайдалану"},
    "deception": {"en": "Attempt to fool automated checks", "ru": "Попытка обмануть автоматическую проверку", "kk": "Автоматты тексеруді алдау әрекеті"},
}

CATEGORY_TEXT: dict[str, dict[str, str]] = {
    "phishing": {"en": "Phishing", "ru": "Фишинг", "kk": "Фишинг"},
    "fake_banking": {"en": "Fake bank communication", "ru": "Поддельное сообщение от банка", "kk": "Банктің жалған хабары"},
    "fake_government": {"en": "Fake government communication", "ru": "Поддельное сообщение госоргана", "kk": "Мемлекеттік органның жалған хабары"},
    "delivery_scam": {"en": "Delivery / courier scam", "ru": "Мошенничество с доставкой", "kk": "Жеткізу алаяқтығы"},
    "fake_employment": {"en": "Fake job offer", "ru": "Фальшивая работа", "kk": "Жалған жұмыс ұсынысы"},
    "investment_fraud": {"en": "Investment fraud", "ru": "Инвестиционное мошенничество", "kk": "Инвестициялық алаяқтық"},
    "account_takeover": {"en": "Account takeover attempt", "ru": "Попытка захвата аккаунта", "kk": "Аккаунтты басып алу әрекеті"},
    "otp_scam": {"en": "One-time code scam", "ru": "Выманивание кода из СМС", "kk": "СМС-кодты алдап алу"},
    "tech_support": {"en": "Fake technical support", "ru": "Фальшивая техподдержка", "kk": "Жалған техникалық қолдау"},
    "social_engineering": {"en": "Social engineering", "ru": "Социальная инженерия", "kk": "Әлеуметтік инженерия"},
    "identity_impersonation": {"en": "Impersonation of a person or official", "ru": "Выдача себя за другого человека", "kk": "Басқа адамның атын жамылу"},
    "remote_access": {"en": "Remote-access request", "ru": "Запрос удалённого доступа", "kk": "Қашықтан қол жеткізу сұрауы"},
    "fake_prize": {"en": "Fake prize or payout", "ru": "Фальшивый приз или выплата", "kk": "Жалған сыйлық не төлем"},
    "marketplace_fraud": {"en": "Marketplace fraud", "ru": "Мошенничество на площадках объявлений", "kk": "Хабарландыру алаңындағы алаяқтық"},
    "multi_stage": {"en": "Multi-stage impersonation", "ru": "Многоэтапная схема", "kk": "Көп сатылы схема"},
}

# Playbooks: ordered safe actions + which contact categories to surface + Academy competency
PLAYBOOKS: dict[str, dict] = {
    "otp_scam": {
        "competency": "otp_protection", "contacts": ["bank_fraud", "egov", "cert"],
        "actions": {
            "en": ["Do not share the code with anyone — not even someone who says they are from your bank or eGov.", "End the call or chat.", "If you already shared a code, call your bank immediately using the number on your card and ask to block access.", "Change passwords for the affected service from the official app."],
            "ru": ["Не сообщайте код никому — даже тем, кто называет себя сотрудником банка или eGov.", "Прервите звонок или переписку.", "Если код уже передан — сразу позвоните в банк по номеру с карты и попросите заблокировать доступ.", "Смените пароль в официальном приложении сервиса."],
            "kk": ["Кодты ешкімге айтпаңыз — банк не eGov қызметкерімін дегенге де.", "Қоңырауды не хат алмасуды тоқтатыңыз.", "Кодты беріп қойсаңыз — бірден картадағы нөмір арқылы банкке хабарласып, кіруді бұғаттауды сұраңыз.", "Ресми қосымшада құпия сөзді ауыстырыңыз."],
        },
    },
    "fake_banking": {
        "competency": "financial_safety", "contacts": ["bank_fraud", "nbk"],
        "actions": {
            "en": ["Hang up. Banks do not ask you to move money to a ‘safe account’.", "Call your bank yourself using the number on the back of your card or in the official app.", "Do not install apps or share your screen at the caller’s request.", "If money was transferred, call the bank and the police without delay."],
            "ru": ["Положите трубку. Банки не просят переводить деньги на «безопасный счёт».", "Сами позвоните в банк по номеру с обратной стороны карты или из официального приложения.", "Не устанавливайте приложения и не включайте демонстрацию экрана по просьбе звонящего.", "Если деньги уже переведены — немедленно звоните в банк и в полицию."],
            "kk": ["Тұтқаны қойыңыз. Банктер «қауіпсіз шотқа» ақша аударуды сұрамайды.", "Банкке картаның артындағы не ресми қосымшадағы нөмір арқылы өзіңіз хабарласыңыз.", "Қоңырау шалушының өтінішімен қосымша орнатпаңыз, экранды бөліспеңіз.", "Ақша аударылып кетсе — бірден банкке және полицияға хабарласыңыз."],
        },
    },
    "fake_government": {
        "competency": "identity_verification", "contacts": ["egov", "cert"],
        "actions": {
            "en": ["Do not pay or enter data via the link.", "Open the official government portal or app yourself and check for fines or notifications there.", "Never share SMS codes from government services."],
            "ru": ["Не оплачивайте и не вводите данные по ссылке.", "Сами откройте официальный портал или приложение госуслуг и проверьте штрафы и уведомления там.", "Никогда не сообщайте СМС-коды от госсервисов."],
            "kk": ["Сілтеме арқылы төлемеңіз, деректер енгізбеңіз.", "Ресми мемлекеттік порталды не қосымшаны өзіңіз ашып, айыппұл мен хабарламаларды сол жерден тексеріңіз.", "Мемлекеттік қызметтердің СМС-кодтарын ешқашан бермеңіз."],
        },
    },
    "delivery_scam": {
        "competency": "link_qr_safety", "contacts": ["cert"],
        "actions": {
            "en": ["Do not follow the link or pay any ‘redelivery’ fee.", "Check the tracking number in the carrier’s official app that you open yourself.", "If you entered card data, call your bank to block the card."],
            "ru": ["Не переходите по ссылке и не оплачивайте «повторную доставку».", "Проверьте трек-номер в официальном приложении перевозчика, открыв его самостоятельно.", "Если вводили данные карты — позвоните в банк и заблокируйте карту."],
            "kk": ["Сілтемеге өтпеңіз, «қайта жеткізу» ақысын төлемеңіз.", "Трек-нөмірді тасымалдаушының ресми қосымшасын өзіңіз ашып тексеріңіз.", "Карта деректерін енгізсеңіз — банкке хабарласып, картаны бұғаттаңыз."],
        },
    },
    "fake_employment": {
        "competency": "social_engineering", "contacts": ["police"],
        "actions": {
            "en": ["Never pay to start a job or to ‘withdraw’ earnings.", "Do not share ID documents with unverified employers.", "Do not let anyone use your bank card or account to receive money — this can make you part of a crime."],
            "ru": ["Никогда не платите за начало работы или «вывод» заработка.", "Не отправляйте документы непроверенным работодателям.", "Не давайте пользоваться своей картой или счётом для приёма денег — это может сделать вас соучастником."],
            "kk": ["Жұмысты бастау не табысты «шығару» үшін ешқашан төлемеңіз.", "Тексерілмеген жұмыс берушілерге құжат жібермеңіз.", "Картаңызды не шотыңызды ақша қабылдау үшін ешкімге бермеңіз — бұл сізді қылмысқа қатыстыруы мүмкін."],
        },
    },
    "investment_fraud": {
        "competency": "financial_safety", "contacts": ["nbk", "police"],
        "actions": {
            "en": ["Do not transfer money to ‘investment managers’ from messengers.", "Check whether the company is licensed with the financial regulator.", "Guaranteed high returns are a reason to stop, not to hurry."],
            "ru": ["Не переводите деньги «инвестиционным менеджерам» из мессенджеров.", "Проверьте наличие лицензии у компании на сайте финансового регулятора.", "Гарантированный высокий доход — повод остановиться, а не спешить."],
            "kk": ["Мессенджердегі «инвестициялық менеджерлерге» ақша аудармаңыз.", "Компанияның қаржы реттеушісінде лицензиясы бар-жоғын тексеріңіз.", "Кепілді жоғары табыс — асығуға емес, тоқтауға себеп."],
        },
    },
    "account_takeover": {
        "competency": "otp_protection", "contacts": ["bank_fraud", "cert"],
        "actions": {
            "en": ["Do not enter credentials or codes via the message.", "Log in only through the official app and review recent activity.", "Enable two-factor authentication and change your password if you suspect exposure."],
            "ru": ["Не вводите логин, пароль и коды по ссылке из сообщения.", "Входите только через официальное приложение и проверьте последние действия.", "Включите двухфакторную защиту и смените пароль, если есть подозрения."],
            "kk": ["Хабарламадағы сілтеме арқылы логин, құпия сөз не код енгізбеңіз.", "Тек ресми қосымша арқылы кіріп, соңғы әрекеттерді тексеріңіз.", "Күдік болса, екі факторлы қорғауды қосып, құпия сөзді ауыстырыңыз."],
        },
    },
    "tech_support": {
        "competency": "app_permissions", "contacts": ["cert"],
        "actions": {
            "en": ["Do not install remote-access apps on request.", "Close the page or end the call; real support does not contact you unprompted about viruses.", "If you installed something, disconnect from the internet and contact your bank."],
            "ru": ["Не устанавливайте программы удалённого доступа по просьбе.", "Закройте страницу или прервите звонок: настоящая поддержка не звонит сама из-за «вирусов».", "Если что-то уже установили — отключите интернет и свяжитесь с банком."],
            "kk": ["Өтініш бойынша қашықтан қол жеткізу бағдарламаларын орнатпаңыз.", "Бетті жабыңыз не қоңырауды тоқтатыңыз: нағыз қолдау «вирус» туралы өзі хабарласпайды.", "Бірдеңе орнатып қойсаңыз — интернетті ажыратып, банкке хабарласыңыз."],
        },
    },
    "social_engineering": {
        "competency": "social_engineering", "contacts": ["bank_fraud", "police"],
        "actions": {
            "en": ["Pause. Do not act on pressure.", "Verify the request through a channel you choose (official number, in person).", "Talk to someone you trust before transferring money or sharing data."],
            "ru": ["Остановитесь. Не действуйте под давлением.", "Проверьте просьбу через выбранный вами канал (официальный номер, лично).", "Посоветуйтесь с близким человеком прежде, чем переводить деньги или передавать данные."],
            "kk": ["Тоқтаңыз. Қысыммен әрекет етпеңіз.", "Өтінішті өзіңіз таңдаған арна арқылы тексеріңіз (ресми нөмір, жеке).", "Ақша аударар не деректер берер алдында жақыныңызбен ақылдасыңыз."],
        },
    },
    "identity_impersonation": {
        "competency": "identity_verification", "contacts": ["police"],
        "actions": {
            "en": ["Call the person on the number you already have — not the new one.", "Ask a question only the real person would know.", "Do not send money until you have spoken to them directly."],
            "ru": ["Позвоните человеку по известному вам номеру — не по новому.", "Задайте вопрос, ответ на который знает только он.", "Не переводите деньги, пока не поговорили напрямую."],
            "kk": ["Адамға бұрыннан білетін нөміріңізге хабарласыңыз — жаңасына емес.", "Тек сол адам білетін сұрақ қойыңыз.", "Тікелей сөйлеспейінше ақша аудармаңыз."],
        },
    },
    "remote_access": {
        "competency": "app_permissions", "contacts": ["bank_fraud", "cert"],
        "actions": {
            "en": ["Do not install the app and do not share your screen.", "If already installed: disconnect from the internet, uninstall it, and call your bank from another phone.", "Change banking passwords after the app is removed."],
            "ru": ["Не устанавливайте приложение и не включайте демонстрацию экрана.", "Если уже установили: отключите интернет, удалите программу и позвоните в банк с другого телефона.", "После удаления смените пароли от банковских приложений."],
            "kk": ["Қосымшаны орнатпаңыз, экранды бөліспеңіз.", "Орнатып қойсаңыз: интернетті ажыратып, бағдарламаны өшіріңіз және басқа телефоннан банкке хабарласыңыз.", "Өшіргеннен кейін банк қосымшаларының құпия сөздерін ауыстырыңыз."],
        },
    },
    "fake_prize": {
        "competency": "phishing", "contacts": ["cert"],
        "actions": {
            "en": ["Do not pay any fee to receive a prize or payout.", "Do not enter card data on the linked page.", "Check promotions only on the organiser’s official site that you open yourself."],
            "ru": ["Не платите «комиссию» за получение приза или выплаты.", "Не вводите данные карты на странице по ссылке.", "Проверяйте акции только на официальном сайте организатора, открытом самостоятельно."],
            "kk": ["Сыйлық не төлем алу үшін «комиссия» төлемеңіз.", "Сілтемедегі бетке карта деректерін енгізбеңіз.", "Акцияларды тек ұйымдастырушының өзіңіз ашқан ресми сайтынан тексеріңіз."],
        },
    },
    "marketplace_fraud": {
        "competency": "link_qr_safety", "contacts": ["bank_fraud"],
        "actions": {
            "en": ["Keep the conversation inside the marketplace.", "Never enter card data to ‘receive’ a payment.", "Meet in person or use the platform’s own payment feature if it exists."],
            "ru": ["Ведите переписку внутри площадки объявлений.", "Никогда не вводите данные карты, чтобы «получить» оплату.", "Встречайтесь лично или используйте встроенную оплату площадки, если она есть."],
            "kk": ["Хат алмасуды хабарландыру алаңының ішінде жүргізіңіз.", "Төлемді «алу» үшін карта деректерін ешқашан енгізбеңіз.", "Жеке кездесіңіз не алаңның өз төлем мүмкіндігін пайдаланыңыз (бар болса)."],
        },
    },
    "phishing": {
        "competency": "phishing", "contacts": ["cert"],
        "actions": {
            "en": ["Do not open the link.", "Go to the service by typing its address yourself or via its official app.", "If you entered data, change passwords and contact the service."],
            "ru": ["Не открывайте ссылку.", "Зайдите на сервис, набрав адрес вручную или через официальное приложение.", "Если ввели данные — смените пароли и свяжитесь с сервисом."],
            "kk": ["Сілтемені ашпаңыз.", "Сервиске мекенжайды өзіңіз теріп не ресми қосымша арқылы кіріңіз.", "Деректер енгізсеңіз — құпия сөздерді ауыстырып, сервиске хабарласыңыз."],
        },
    },
    "multi_stage": {
        "competency": "social_engineering", "contacts": ["bank_fraud", "police"],
        "actions": {
            "en": ["Stop the conversation: the sequence (contact → pressure → request) matches a staged scheme.", "Verify every claim through official channels you choose.", "Warn family members — these schemes often target several people."],
            "ru": ["Прекратите разговор: последовательность (контакт → давление → просьба) соответствует многоэтапной схеме.", "Проверяйте каждое утверждение через официальные каналы, выбранные вами.", "Предупредите близких — такие схемы часто направлены на нескольких людей."],
            "kk": ["Әңгімені тоқтатыңыз: реттілік (байланыс → қысым → өтініш) көп сатылы схемаға сәйкес.", "Әр мәлімдемені өзіңіз таңдаған ресми арналар арқылы тексеріңіз.", "Жақындарыңызды ескертіңіз — мұндай схемалар бірнеше адамға бағытталады."],
        },
    },
}

GENERIC_ACTIONS = {
    "SUSPICIOUS": {
        "en": ["Do not act on the message yet.", "Verify through an official channel you open yourself.", "If unsure, ask someone you trust."],
        "ru": ["Пока не выполняйте просьбы из сообщения.", "Проверьте через официальный канал, открытый самостоятельно.", "Если сомневаетесь — посоветуйтесь с близким человеком."],
        "kk": ["Әзірге хабарламадағы өтініштерді орындамаңыз.", "Өзіңіз ашқан ресми арна арқылы тексеріңіз.", "Күмәндансаңыз — жақын адаммен ақылдасыңыз."],
    },
    "INSUFFICIENT_INFORMATION": {
        "en": ["There is too little content to assess. Add the full message or earlier messages in the conversation.", "Never share codes or card data with an unknown sender, regardless of this result."],
        "ru": ["Слишком мало текста для оценки. Добавьте полное сообщение или предыдущие сообщения переписки.", "Независимо от результата, не сообщайте коды и данные карты неизвестным."],
        "kk": ["Бағалау үшін мәтін тым аз. Толық хабарламаны не алдыңғы хаттарды қосыңыз.", "Нәтижеге қарамастан, белгісіз адамдарға код пен карта деректерін бермеңіз."],
    },
    "NO_OBVIOUS_THREAT_INDICATORS": {
        "en": ["We did not find common scam indicators. This does not prove the message is safe.", "If it asks for money, codes or data later, check again.", "When in doubt, contact the sender through a channel you already know."],
        "ru": ["Мы не нашли типичных признаков мошенничества. Это не доказывает, что сообщение безопасно.", "Если позже попросят деньги, коды или данные — проверьте снова.", "Если сомневаетесь, свяжитесь с отправителем через известный вам канал."],
        "kk": ["Алаяқтықтың әдеттегі белгілері табылмады. Бұл хабарламаның қауіпсіз екенін дәлелдемейді.", "Кейін ақша, код не деректер сұралса — қайта тексеріңіз.", "Күмәндансаңыз, жіберушімен өзіңіз білетін арна арқылы байланысыңыз."],
    },
}

VERDICT_TEXT = {
    "DANGEROUS": {"en": "Dangerous", "ru": "Опасно", "kk": "Қауіпті"},
    "SUSPICIOUS": {"en": "Suspicious", "ru": "Подозрительно", "kk": "Күдікті"},
    "INSUFFICIENT_INFORMATION": {"en": "Not enough information", "ru": "Недостаточно информации", "kk": "Ақпарат жеткіліксіз"},
    "NO_OBVIOUS_THREAT_INDICATORS": {"en": "No obvious threat indicators", "ru": "Явных признаков угрозы нет", "kk": "Айқын қауіп белгілері жоқ"},
}

UNCERTAINTY_TEXT = {
    "high": {"en": "Several independent checks agree.", "ru": "Несколько независимых проверок согласуются.", "kk": "Бірнеше тәуелсіз тексеру бір-біріне сәйкес."},
    "medium": {"en": "Some indicators found; the picture is not complete.", "ru": "Некоторые признаки найдены, но картина неполная.", "kk": "Кейбір белгілер табылды, бірақ толық емес."},
    "low": {"en": "Limited evidence; treat this result with caution.", "ru": "Данных мало — относитесь к результату с осторожностью.", "kk": "Дерек аз — нәтижеге сақтықпен қараңыз."},
}

NOTES_TEXT = {
    "disagree_ml_high": {"en": "Our statistical model finds this text similar to known scams, but no specific warning signal was found. We are not certain.", "ru": "Статистическая модель находит сходство с известными схемами, но конкретных признаков не найдено. Мы не уверены.", "kk": "Статистикалық модель белгілі схемаларға ұқсастық табады, бірақ нақты белгі табылмады. Біз сенімді емеспіз."},
    "disagree_ml_low": {"en": "Specific warning signals were found even though the statistical model rates the text as typical. The signals take priority.", "ru": "Найдены конкретные признаки, хотя статистическая модель считает текст обычным. Приоритет у конкретных признаков.", "kk": "Статистикалық модель мәтінді әдеттегідей бағаласа да, нақты белгілер табылды. Басымдық нақты белгілерде."},
    "ocr_low": {"en": "Text recognition from the image was uncertain; some words may be misread.", "ru": "Распознавание текста на изображении было неуверенным; часть слов может быть прочитана неверно.", "kk": "Суреттегі мәтінді тану сенімсіз болды; кейбір сөздер қате оқылуы мүмкін."},
    "injection": {"en": "The content contains instructions aimed at automated systems. QORGAN treats all submitted content as data and ignores such instructions.", "ru": "Содержимое включает команды для автоматических систем. QORGAN рассматривает присланный текст только как данные и игнорирует такие команды.", "kk": "Мазмұнда автоматты жүйелерге арналған нұсқаулар бар. QORGAN жіберілген мәтінді тек дерек ретінде қарап, мұндай нұсқауларды елемейді."},
    "not_probability": {"en": "The risk index is a relative indicator, not a probability of fraud.", "ru": "Индекс риска — относительный показатель, а не вероятность мошенничества.", "kk": "Тәуекел индексі — салыстырмалы көрсеткіш, алаяқтық ықтималдығы емес."},
    "short_text": {"en": "The text is very short.", "ru": "Текст очень короткий.", "kk": "Мәтін өте қысқа."},
    "live_unavailable": {"en": "Live link inspection was not available; only the address itself was analysed.", "ru": "Проверка ссылки в реальном времени недоступна; проанализирован только сам адрес.", "kk": "Сілтемені нақты уақытта тексеру қолжетімсіз; тек мекенжайдың өзі талданды."},
    "official_domain": {"en": "This address belongs to a domain on our source-cited list of official sites. Make sure you typed or opened it yourself.", "ru": "Адрес относится к домену из нашего списка официальных сайтов (с указанием источника). Убедитесь, что вы открыли его сами.", "kk": "Мекенжай ресми сайттардың дереккөзі көрсетілген тізіміндегі доменге жатады. Оны өзіңіз ашқаныңызға көз жеткізіңіз."},
}
