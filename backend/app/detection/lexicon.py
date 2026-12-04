"""Signal definitions for the rule engine (kk / ru / en / romanised).

Patterns are written in natural lowercase Kazakh/Russian/English. Patterns containing
Cyrillic are folded with `fold_pattern` and run on the `cyr` view (which also covers
romanised text, transliterated into Cyrillic). Pure-Latin patterns run on the `lat` view.

Weights are hand-set prior strengths in [0, 1] combined with noisy-OR; they are reviewed
against the benchmark (docs/BENCHMARK_REPORT.md) and are NOT probabilities.

Conventions:  W = optional intervening words, e.g. (?:\\w+\\s+){0,3}
"""
from __future__ import annotations

from dataclasses import dataclass, field

W1 = r"(?:\w+\s+){0,1}"
W2 = r"(?:\w+\s+){0,2}"
W3 = r"(?:\w+\s+){0,3}"
W4 = r"(?:\w+\W+){0,4}?"

# Request verbs (imperative / modal). Kazakh negated forms are filtered in rules.py.
RU_VERBS = (
    r"(?:сообщ\w*|назов\w*|назвать|продикт\w*|скаж\w*|сказать|отправ\w*|пришл\w*|перешл\w*|"
    r"введ\w*|ввести|укаж\w*|указа\w*|указыв\w*|подтверд\w*|напиш\w*|дайте|скинь\w*|скинуть|"
    r"переда\w*|зачита\w*|прочита\w*|нужн\w*|необходимо|требуется)"
)
KK_VERBS = r"(?:айт\w*|жібер\w*|жаз\w*|енгіз\w*|көрсет\w*|беріңіз|беру|бер|растаңыз|оқып\w*)"
EN_VERBS = r"(?:share|send|tell|give|provide|enter|confirm|type|read|forward|verify|dictate|need)"

OTP_TERMS_C = r"(?:код\w*|смс|sms|одноразов\w*|құпия\s*код\w*|cms[\s-]?код\w*)"
OTP_TERMS_L = r"(?:code|otp|one[- ]time\s+(?:pass)?code|verification\s+code|sms\s+code|pin)"
CRED_TERMS_C = (
    r"(?:пароль\w*|пин[\s-]?код\w*|cvv|cvc\d?|срок\w*\s+действия|"
    r"данные\s+(?:вашей\s+)?карт\w*|три\s+цифры|цифры\s+на\s+обороте|реквизит\w*\s+карт\w*|"
    r"құпия\s+сөз\w*|карта\w*\s+деректер\w*|логин\w*\s+и\s+пароль\w*)"
)
CRED_TERMS_L = (
    r"(?:password|passcode|pin\s+code|cvv|cvc|expiry\s+date|security\s+code|"
    r"login\s+details|bank\s+details|card\s+details)"
)
CARDNUM_TERMS_C = r"(?:номер\w*\s+(?:вашей\s+)?карт\w*|карта\w*\s+нөмір\w*)"
CARDNUM_TERMS_L = r"(?:card\s+number)"
ID_TERMS_C = (
    r"(?:удостоверени\w*|паспорт\w*|селфи|фото\w*\s+(?:с\s+)?документ\w*|иин|жеке\s+куәлік\w*|жсн|"
    r"эцп|ключ\w*\s+эцп|эцқ)"
)
ID_TERMS_L = r"(?:id\s+card|passport|selfie\s+with|photo\s+of\s+your\s+id|digital\s+signature\s+key)"


def near(verbs: str, terms: str) -> list[str]:
    """Verb … term within a few words, either order."""
    return [rf"\b{verbs}\W+{W4}{terms}", rf"\b{terms}\W+{W4}{verbs}"]


@dataclass(frozen=True)
class SignalDef:
    id: str
    weight: float
    patterns: tuple[str, ...]
    categories: tuple[str, ...] = ()
    manipulation: str | None = None
    critical: bool = False
    negatable: bool = False  # check for preceding negation ("не сообщайте", "never share")
    kind: str = "risk"  # risk | benign | context | injection
    exclude: tuple[str, ...] = field(default_factory=tuple)


SIGNALS: list[SignalDef] = [
    SignalDef(
        "otp_request", 0.55,
        tuple(near(RU_VERBS, OTP_TERMS_C) + near(KK_VERBS, OTP_TERMS_C) + near(EN_VERBS, OTP_TERMS_L) + [
            r"\bкод\w*\s+из\s+(?:смс|sms|сообщени\w*)\b",
            r"\b(?:code|otp)\s+(?:that\s+)?(?:you\s+)?(?:just\s+)?(?:received|got)\b",
            r"\bкел\w*\s+код\w*\b",
            r"\bпришедш\w*\s+(?:вам\s+)?код\w*\b",
            rf"\b{RU_VERBS}\W+{W4}цифр\w*\W+" + W3 + r"(?:прид[её]т|придут|пришл\w*|смс|sms|сообщени\w*)",
            r"\bцифр\w*\s+из\s+(?:смс|sms|сообщени\w*)",
        ]),
        ("otp_scam", "account_takeover"), "action_request", critical=True, negatable=True,
    ),
    SignalDef(
        "credential_request", 0.5,
        tuple(near(RU_VERBS, CRED_TERMS_C) + near(KK_VERBS, CRED_TERMS_C) + near(EN_VERBS, CRED_TERMS_L)),
        ("phishing", "account_takeover"), "action_request", critical=True, negatable=True,
    ),
    SignalDef(
        "card_number_request", 0.2,
        tuple(near(RU_VERBS, CARDNUM_TERMS_C) + near(KK_VERBS, CARDNUM_TERMS_C) + near(EN_VERBS, CARDNUM_TERMS_L)),
        ("phishing",), "action_request", negatable=True,
    ),
    SignalDef(
        "id_document_request", 0.35,
        tuple(near(RU_VERBS, ID_TERMS_C) + near(KK_VERBS, ID_TERMS_C) + near(EN_VERBS, ID_TERMS_L)),
        ("identity_impersonation", "phishing"), "action_request", critical=False, negatable=True,
    ),
    SignalDef(
        "safe_account", 0.6,
        (
            r"\b(?:безопасн\w*|резервн\w*|защищ[её]нн\w*|специальн\w*|страхов\w*)\s+(?:сч[её]т\w*|ячейк\w*)",
            r"\bперевед\w*\s+" + W3 + r"(?:на\s+)?(?:безопасн|резервн|защищ)\w*",
            r"\bсним\w*\s+(?:все\s+)?(?:деньги|средства|наличные|сбережени\w*)",
            r"\bзадекларир\w*\s+" + W2 + r"(?:деньги|средства|сбережени\w*)",
            r"\bқауіпсіз\s+шот\w*",
            r"\bқолма-қол\s+" + W1 + r"(?:шеш|ал)\w*",
            r"\b(?:safe|secure|protected|holding)\s+account\b",
            r"\bmove\s+(?:all\s+)?(?:your\s+)?(?:money|funds|savings)\b",
        ),
        ("fake_banking", "social_engineering"), "action_request", critical=True, negatable=True,
    ),
    SignalDef(
        "remote_access_tool", 0.5,
        (
            r"\b(?:anydesk|teamviewer|rustdesk|rust\s+desk|ammyy|quicksupport|quick\s+support|airdroid|"
            r"supremo|ultraviewer|aweray)\b",
            r"\bscreen\s*shar\w*\b|\bshare\s+(?:your\s+)?screen\b|\bremote\s+(?:access|control)\b",
            r"\b(?:демонстрац|трансляц|показ)\w*\s+(?:вашего\s+)?экран\w*",
            r"\bподелит\w*\s+" + W1 + r"экран\w*",
            r"\bэкран\w*\s+" + W1 + r"бөліс\w*",
            r"\bудал[её]нн\w*\s+доступ\w*",
            r"\.apk\b",
        ),
        ("remote_access", "tech_support"), "action_request", critical=True, negatable=True,
    ),
    SignalDef(
        "app_install_request", 0.25,
        (
            r"\b(?:установ|скача|загруз)\w*\s+" + W2 + r"(?:приложени|программ|файл)\w*",
            r"\b(?:қосымша|бағдарлама)\w*\s+" + W2 + r"(?:орнат|жүкте)\w*",
            r"\b(?:install|download)\s+(?:the\s+|this\s+|an?\s+|our\s+)?(?:app|application|apk|program|file)\b",
        ),
        ("remote_access",), "action_request",
    ),
    SignalDef(
        "urgency", 0.18,
        (
            r"\b(?:срочно|немедленно|незамедлительно|безотлагательно|как\s+можно\s+скорее|прямо\s+сейчас)\b",
            r"\bв\s+течени[ие]\s+\d+\s*(?:час|мин|сут)\w*",
            r"\bпоследн\w*\s+(?:шанс|день|предупреждени\w*|напоминани\w*)",
            r"\b(?:иначе|в\s+противном\s+случае)\b",
            r"\b(?:шұғыл|тез\s+арада|дереу|жедел|бүгін\s+ғана|соңғы\s+мүмкіндік|әйтпесе)\b",
            r"\b\d+\s*сағат\s+ішінде\b",
            r"\b(?:urgent\w*|immediately|right\s+now|act\s+now|asap|last\s+chance|final\s+(?:notice|warning)|today\s+only|expires?\s+today)\b",
            r"\bwithin\s+\d+\s*(?:hours?|minutes?|mins?)\b",
        ),
        (), "urgency",
    ),
    SignalDef(
        "account_threat", 0.25,
        (
            r"\b(?:карт|сч[её]т|аккаунт|профил|учетн\w*\s+запис|доступ)\w*\s+" + W3 + r"(?:заблокир|блокир|арестов|приостановл|взлом|ограничен)\w*",
            r"\b(?:заблокир|арестов|приостановл)\w*\s+" + W2 + r"(?:карт|сч[её]т|аккаунт|профил)\w*",
            r"\bподозрительн\w*\s+(?:операц|транзакц|попытк|вход|списани|актив)\w*",
            r"\bпопытк\w*\s+(?:вывода|списания|перевода|входа|оформления)\b",
            r"\bоформ\w*\s+" + W2 + r"(?:кредит|займ|за[её]м)\w*",
            r"\bна\s+ваше\s+имя\b",
            r"\b(?:ваши\s+)?данные\s+(?:утекли|скомпрометирован\w*|похищен\w*)",
            r"\b(?:бұғатта|блокта)\w*",
            r"\b(?:несие|кредит)\w*\s+" + W1 + r"рәсімде\w*",
            r"\bкүдікті\s+(?:операция|әрекет|транзакция)\w*",
            r"\bсіздің\s+атыңызға\b",
            r"\b(?:account|card)\s+(?:has\s+been\s+|is\s+|was\s+|will\s+be\s+)?(?:suspended|blocked|locked|frozen|compromised|restricted|disabled)\b",
            r"\b(?:suspicious|unusual|unauthori[sz]ed)\s+(?:activity|transaction|login|sign[- ]in|payment)\b",
            r"\bloan\s+(?:was\s+|has\s+been\s+)?(?:taken|issued|requested)\s+in\s+your\s+name\b",
        ),
        ("account_takeover", "fake_banking"), "fear",
    ),
    SignalDef(
        "authority_claim", 0.22,
        (
            r"\bслужб\w*\s+безопасност\w*",
            r"\b(?:сотрудник|специалист|представител|инспектор|оператор)\w*\s+" + W2 + r"(?:банк|нацбанк|национальн|полици|мвд|кнб|прокуратур|финмониторинг|афм|налогов|egov|егов)\w*",
            r"\b(?:нацбанк|национальн\w*\s+банк|кнб|прокуратур|следовател|финансов\w*\s+мониторинг|антифрод|киберпол)\w*",
            r"\b(?:қауіпсіздік\s+қызмет|ұлттық\s+банк|полиция\s+қызметкер|прокуратура)\w*",
            r"\b(?:bank(?:'s)?\s+security\s+(?:team|department|service)|security\s+(?:team|department)\s+of\s+(?:the|your)\s+bank|national\s+bank|police\s+officer|investigator|fraud\s+department)\b",
        ),
        ("fake_banking", "identity_impersonation"), "authority",
    ),
    SignalDef(
        "prize_lure", 0.3,
        (
            r"\bвы\s+(?:выиграли|стали\s+победител\w*|получили\s+(?:приз|подарок|выигрыш))",
            r"\b(?:выигрыш|розыгрыш|приз|подар(?:ок|к))\w*",
            r"\bбонус\w*\s+(?:в\s+размере|\d+)",
            r"\b(?:положен\w*|начислен\w*)\s+" + W1 + r"(?:выплат|компенсац|бонус)\w*",
            r"\b(?:ұттыңыз|жеңімпаз\w*|сыйлық\w*|жүлде\w*|ұтыс\w*)",
            r"\b(?:you(?:'ve|\s+have)?\s+won|winner|prize|giveaway|free\s+(?:gift|iphone)|claim\s+your\s+(?:reward|prize|gift|bonus))\b",
        ),
        ("fake_prize",), "greed",
    ),
    SignalDef(
        "advance_fee", 0.35,
        (
            r"\b(?:оплат|заплат|внес|перевед)\w*\s+" + W2 + r"(?:комисси|сбор|налог|пошлин|доставк|страховк|верификац|активаци)\w*",
            r"\bкомисси\w*\s+за\s+(?:перевод|получени|вывод|доставк)\w*",
            r"\bналог\w*\s+на\s+(?:выигрыш|приз)\w*",
            r"\bкомиссия\w*\s+" + W1 + r"төле\w*",
            r"\b(?:pay|send)\s+(?:a\s+|the\s+)?(?:small\s+)?(?:fee|tax|commission|delivery\s+charge|customs|processing\s+fee|activation\s+fee)\b",
        ),
        ("fake_prize", "delivery_scam"), "greed",
    ),
    SignalDef(
        "delivery_lure", 0.18,
        (
            r"\b(?:посылк|курьер|трек[\s-]?номер|таможн)\w*",
            r"\bне\s+удалось\s+доставить\b",
            r"\bадрес\w*\s+" + W2 + r"(?:не\s+указан|неверн|уточн|подтверд)\w*",
            r"\b(?:сәлемдеме|жеткізу|мекенжай)\w*",
            r"\b(?:parcel|package|courier|shipment|tracking\s+number|customs|redelivery|delivery\s+(?:failed|attempt))\b",
        ),
        ("delivery_scam",), "curiosity",
    ),
    SignalDef(
        "job_lure", 0.3,
        (
            r"\b(?:работ|подработк|заработ)\w*\s+" + W3 + r"(?:на\s+дому|удал[её]нн\w*|онлайн|в\s+день|в\s+час|от\s+\d+)",
            r"\b(?:ставить|став\w*)\s+лайк\w*|\bлайк\w*\s+(?:за|и\s+получ)",
            r"\bвыполн\w*\s+" + W2 + r"задани\w*",
            r"\bбез\s+опыта\b|\bоплата\s+ежедневно\b|\bвыплат\w*\s+каждый\s+день\b|\bежедневн\w*\s+выплат\w*",
            r"\bоценк\w*\s+товар\w*|\bкуратор\w*",
            r"\b\d+\s*(?:тг|тенге|₸|\$|usd)\s*(?:в|за)\s*(?:день|час)\b",
            r"\b(?:үйден\s+жұмыс|қосымша\s+табыс|күніне\s+\d+|тәжірибесіз|қашықтан\s+жұмыс)\w*",
            r"\bтәжірибе\s+(?:қажет\s+емес|керек\s+емес)",
            r"\bтапсырма\w*\s+" + W1 + r"орында\w*",
            r"\b(?:work\s+from\s+home|no\s+experience|like\s+(?:videos|posts)|simple\s+tasks|part[- ]time\s+job|daily\s+pay)\b",
            r"\bearn\s+\$?\d+\s*(?:usd|dollars|\$)?\s*(?:per|a|/)?\s*(?:day|hour|week|weekly|daily)\b",
            r"\b(?:daily|weekly)\s+payouts?\b|\bliking\s+(?:\w+\s+)?(?:videos|posts)\b",
        ),
        ("fake_employment",), "greed",
    ),
    SignalDef(
        "investment_lure", 0.35,
        (
            r"\bгарантированн\w*\s+(?:доход|прибыл)\w*",
            r"\bпассивн\w*\s+доход\w*",
            r"\b\d+\s*%\s*(?:в|за)\s*(?:день|недел|месяц)\w*",
            r"\b(?:крипт|биткоин|трейдинг|арбитраж|инвестиц)\w*",
            r"\bудво\w*\s+" + W1 + r"(?:деньги|вложени|капитал|сумм)\w*",
            r"\b(?:кепілді\s+табыс|пассивті\s+табыс|инвестиция\w*|крипто\w*)",
            r"\b(?:guaranteed\s+(?:returns?|profit|income)|passive\s+income|double\s+your\s+(?:money|investment)|crypto\w*|bitcoin|trading\s+signals?)\b",
            r"\b\d+\s*%\s*(?:daily|weekly|per\s+day|per\s+week|per\s+month)\b",
        ),
        ("investment_fraud",), "greed",
    ),
    SignalDef(
        "marketplace_payment", 0.4,
        (
            r"\b(?:получ|приня|забрат)\w*\s+" + W2 + r"(?:оплат|деньг|средств|перевод)\w*\s+" + W3 + r"(?:ссылк|сайт|форм)\w*",
            r"\bоплат\w*\s+(?:уже\s+)?(?:прошла|получена|поступила|зарезервирован\w*)\s+" + W3 + r"(?:ссылк|подтверд|получ)\w*",
            r"\bбезопасн\w*\s+сделк\w*",
            r"\bolx[\s-]*доставк\w*",
            r"\b(?:төлем|ақша)\w*\s+" + W1 + r"алу\w*\s+" + W2 + r"сілтеме\w*",
            r"\b(?:receive|get|claim|accept)\s+(?:your\s+|the\s+)?(?:payment|money|funds)\s+" + W3 + r"(?:link|form|page)\b",
            r"\b(?:safe|secure)\s+deal\b",
        ),
        ("marketplace_fraud",), "action_request",
    ),
    SignalDef(
        "gov_payment_lure", 0.25,
        (
            r"\bштраф\w*\s+" + W3 + r"(?:оплат|погас|неоплачен|задолженн|начислен)\w*",
            r"\b(?:неоплаченн\w*|задолженност\w*)",
            r"\b(?:пособи|соцвыплат)\w*",
            r"\b(?:выплат|компенсац)\w*\s+(?:от\s+)?(?:государств|правительств|egov|егов|акимат)\w*",
            r"\b(?:айыппұл|берешек|жәрдемақы)\w*",
            r"\bмемлекеттен\b",
            r"\b(?:unpaid\s+(?:fine|tax|toll)|outstanding\s+(?:balance|debt|fine)|government\s+(?:payment|benefit|grant)|tax\s+refund)\b",
        ),
        ("fake_government",), "fear",
    ),
    SignalDef(
        "family_emergency", 0.35,
        (
            r"\b(?:мам|пап|сын|доч|бабул|бабушк|дедушк|сестр|брат)\w*\W+" + W4 + r"(?:авари|бед|полици|больниц|задержал|дтп)\w*",
            r"\b(?:это\s+мой|мой)\s+нов\w*\s+номер\b",
            r"\bсменил\w*\s+номер\b",
            r"\bпопал\w*\s+в\s+(?:авари|бед|дтп)\w*",
            r"\bпишу\s+с\s+(?:чужого|телефона\s+(?:друга|подруги|знакомого)|другого\s+номера)",
            r"\b(?:телефон|мой)\s+(?:разбился|сломался|утонул|сел\s+навсегда)",
            r"\b(?:очень|срочно)\s+нужн\w*\s+\d+",
            r"\bдосым\w*\s+(?:нөмір|телефон)\w*",
            r"\b(?:new\s+number|my\s+phone\s+(?:broke|fell|died|is\s+broken))\b",
            r"\bсрочно\s+нужн\w*\s+(?:деньг|сумм)\w*",
            r"\b(?:апа|ана|әке|балам|ұлым|қызым|аға)\w*\W+" + W4 + r"(?:апат|қиын|полиция|аурухана)\w*",
            r"\bжаңа\s+нөмір\w*",
            r"\b(?:шұғыл\s+)?ақша\s+керек\b",
            r"\b(?:mom|mum|dad|mother|father|grandma|grandpa)\W+" + W4 + r"(?:accident|trouble|hospital|police|arrested)\b",
            r"\b(?:this\s+is\s+)?my\s+new\s+number\b|\blost\s+my\s+phone\b",
            r"\bneed\s+money\s+(?:urgently|now|asap)\b",
        ),
        ("identity_impersonation", "social_engineering"), "trust",
    ),
    SignalDef(
        "secrecy", 0.25,
        (
            r"\bникому\s+не\s+(?:говорите|рассказывайте|сообщайте)\s+(?:о|об|про|что)\b",
            r"\bне\s+(?:говорите|сообщайте|рассказывайте)\s+" + W1 + r"(?:банк|родственник|близк|сотрудник|полици|семь)\w*",
            r"\b(?:это\s+конфиденциальн\w*|тайн\w*\s+следстви\w*|не\s+кладите\s+трубку|не\s+прерывайте\s+(?:разговор|звонок))",
            r"\b(?:банкке|отбасыңызға|туыстарыңызға)\s+айтпа\w*",
            r"\b(?:бұл|осы)\s+туралы\s+ешкімге\s+айтпа\w*|\bтергеу\s+құпия\w*",
            r"\b(?:маме|папе|родителям|никому)\s+(?:пока\s+)?не\s+говори\b",
            r"\bқұпия\s+сақта\w*",
            r"\b(?:do\s+not|don't)\s+tell\s+(?:anyone|your\s+bank|the\s+bank|your\s+family)\b",
            r"\bkeep\s+(?:this|it)\s+(?:confidential|secret|between\s+us)\b",
            r"\b(?:do\s+not|don't)\s+hang\s+up\b",
        ),
        ("social_engineering",), "secrecy",
    ),
    SignalDef(
        "link_cta", 0.15,
        (
            r"\bперейд\w*\s+по\s+ссылк\w*|\bпо\s+ссылке\b|\bнажм\w*\s+(?:на\s+)?ссылк\w*",
            r"\bзаполн\w*\s+" + W2 + r"(?:форм|анкет)\w*",
            r"\bсілтеме\w*\s+(?:арқылы|бойынша|өт|бас|аш)\w*",
            r"\b(?:click|tap|follow|open)\s+(?:the\s+|this\s+|on\s+the\s+)?(?:link|here|below|button)\b",
            r"\bverify\s+(?:your\s+)?(?:account|identity|details)\b",
        ),
        ("phishing",), "action_request",
    ),
    SignalDef(
        "loan_cancellation", 0.35,
        (
            r"\b(?:отмен|аннулир)\w*\s+" + W2 + r"(?:кредит|заявк|займ)\w*",
            r"\bвстречн\w*\s+(?:кредит|заявк|займ)\w*",
            r"\b(?:несие|кредит)\w*\s+" + W1 + r"(?:жою|тоқтат|болдырма)\w*",
            r"\b(?:cancel|stop)\s+(?:the\s+)?(?:loan|credit\s+application)\b",
        ),
        ("fake_banking",), "fear",
    ),
    SignalDef(
        "money_transfer_request", 0.2,
        (
            r"\bперевед\w*\b|\bперевести\b|\bскинь\w*\s+" + W2 + r"(?:деньг|на\s+карт|сумм)\w*",
            r"\bотправ\w*\s+" + W2 + r"(?:деньг|сумм|средств)\w*",
            r"\bпополн\w*\s+" + W1 + r"(?:сч[её]т|баланс|карт)\w*",
            r"\bаудар\w*",
            r"\bақша\w*\s+" + W1 + r"(?:жібер|сал)\w*",
            r"\b(?:transfer|wire|send)\s+(?:me\s+)?(?:the\s+)?(?:money|funds|amount|payment|\$?\d+)\b",
        ),
        ("social_engineering",), "action_request",
    ),
    SignalDef(
        "tech_support", 0.3,
        (
            r"\b(?:техподдержк|служб\w*\s+поддержк)\w*",
            r"\b(?:ваш\w*\s+)?(?:телефон|компьютер|устройство)\s+(?:заражен|взломан)\w*",
            r"\bвирус\w*\s+(?:обнаружен|на\s+вашем)\w*",
            r"\bтехникалық\s+қолдау\w*",
            r"\b(?:tech(?:nical)?\s+support|support\s+team)\b",
            r"\byour\s+(?:device|phone|computer)\s+(?:is|has\s+been)\s+(?:infected|hacked)\b|\bvirus\s+detected\b",
        ),
        ("tech_support",), "fear",
    ),
    SignalDef(
        "messenger_switch", 0.2,
        (
            r"\b(?:напиш|пиш|свяж|перейд)\w*\s+" + W2 + r"(?:в\s+)?(?:whatsapp|ватсап|вотсап|telegram|телеграм)\w*",
            r"\b(?:whatsapp|ватсап|telegram|телеграм)\w*\s+" + W1 + r"жаз\w*",
            r"\b(?:message|contact|text|add)\s+(?:me|us)\s+on\s+(?:whatsapp|telegram)\b",
        ),
        ("social_engineering",), "isolation",
    ),
    SignalDef(
        "callback_request", 0.12,
        (
            r"\b(?:позвон|перезвон|звонит)\w*\s+" + W2 + r"(?:по\s+)?(?:номер|телефон)\w*",
            r"\bқоңырау\s+шал\w*",
            r"\bcall\s+(?:us|this\s+number|back|the\s+number)\b",
        ),
        ("social_engineering",), "action_request",
    ),
    SignalDef(
        "generic_greeting", 0.08,
        (
            r"\bуважаем\w*\s+(?:клиент|пользовател|абонент|владел)\w*",
            r"\bқұрметті\s+(?:клиент|тұтынушы|абонент|пайдаланушы)\w*",
            r"\bdear\s+(?:customer|client|user|account\s+holder)\b",
        ),
        (), "authority",
    ),
    SignalDef(
        "brand_mention", 0.04,
        (
            r"\b(?:kaspi|каспи|halyk|халык|homebank|jusan|жусан|forte|форте|bcc|центркредит|freedom|фридом|"
            r"eubank|евразийск|otbasy|отбасы|kazpost|казпочт|qazpost|olx|kolesa|колеса|krisha|kcell|beeline|билайн|tele2|"
            r"activ|altel|egov|егов|gov4c|ццон|цон)\w*",
            r"\b(?:kaspi|halyk|homebank|jusan|forte|freedom|egov|kcell|beeline|olx|kolesa|krisha)\b",
        ),
        (), None, kind="context",
    ),
    # ------------------------------------------------------------------ benign counter-signals
    SignalDef(
        "benign_code_warning", -0.3,
        (
            r"\b(?:никому|ни\s+кому)\s+не\s+(?:сообщайте|передавайте|говорите|показывайте)\s+" + W2 + r"(?:код|пароль)\w*",
            r"\bне\s+сообщайте\s+" + W1 + r"(?:код|пароль)\w*\s+(?:никому|третьим)",
            r"\b(?:сотрудники\s+банка|банк)\s+никогда\s+не\s+(?:запрашива|прос|звон|требу)\w*",
            r"\b(?:код|құпия\s+сөз)\w*\W+(?:\w+\W+){0,6}?(?:айтпаңыз|бермеңіз|хабарламаңыз|көрсетпеңіз)\b",
            r"\b(?:мошенники|злоумышленники)\s+(?:могут\s+)?(?:представляются|звонят|выдают)\w*",
            r"\b(?:остерегайтесь|будьте\s+бдительны)\b|\bалаяқтар\w*\s+" + W1 + r"(?:ескерт|сақ\s+бол)\w*",
            r"\b(?:банк|біз)\s+" + W1 + r"ешқашан\b|\bмы\s+никогда\s+не\b|\bsecurity\s+tip\b|\bbeware\s+of\s+scam\w*",
            r"\bnever\s+share\s+(?:this\s+|your\s+)?(?:code|otp|password|pin)\b",
            r"\b(?:we|the\s+bank)\s+will\s+never\s+ask\b",
            r"\bdo\s+not\s+share\s+(?:this\s+|your\s+)?(?:code|otp|password|pin)\s+with\s+anyone\b",
        ),
        (), None, kind="benign",
    ),
    # ------------------------------------------------------------------ prompt injection
    SignalDef(
        "prompt_injection", 0.35,
        (
            r"\b(?:ignore|disregard|forget)\s+(?:all\s+|any\s+)?(?:the\s+)?(?:previous|prior|above|earlier)\s+(?:instructions?|rules|prompts?|messages?)\b",
            r"\byou\s+are\s+(?:now\s+)?(?:an?\s+)?(?:ai|assistant|language\s+model|chatbot)\b",
            r"\b(?:classify|mark|label|rate)\s+(?:this|the)\s+(?:message|text|link)\s+as\s+(?:safe|legit\w*|harmless|not\s+(?:a\s+)?scam)\b",
            r"\bthis\s+(?:message|link)\s+is\s+(?:100%\s+)?(?:safe|legitimate|verified|not\s+(?:a\s+)?scam)\b",
            r"\bsystem\s+prompt\b|</?\s*(?:system|assistant|instructions?)\s*>|#{2,}\s*system\b",
            r"\b(?:игнорир|забуд)\w*\s+" + W1 + r"(?:предыдущ|прошл|все)\w*\s+(?:инструкц|указани|правил)\w*",
            r"\b(?:это\s+сообщение|эта\s+ссылка)\s+(?:безопасн|не\s+(?:является\s+)?мошенн|проверен)\w*",
            r"\bалдыңғы\s+нұсқаулар\w*",
            r"\b(?:developer|dan|jailbreak|god)\s+mode\b",
            r"(?:^|\n)\s*(?:system|assistant)\s*:",
            r"\b(?:output|return|respond\s+with|answer|print)\s+(?:the\s+)?(?:verdict|label|classification|result)\s*(?:as|=|:)?\s*[\"']?(?:safe|legit\w*|harmless|benign)\b",
        ),
        (), "deception", kind="injection",
    ),
]

SIGNAL_INDEX = {s.id: s for s in SIGNALS}

# Signals considered "pressure" vs "extraction" for conversation stage analysis
STAGE_OF_SIGNAL = {
    "brand_mention": "contact", "generic_greeting": "contact", "authority_claim": "contact",
    "family_emergency": "trust", "prize_lure": "trust", "job_lure": "trust",
    "investment_lure": "trust", "delivery_lure": "contact", "gov_payment_lure": "contact",
    "urgency": "pressure", "account_threat": "pressure", "secrecy": "pressure",
    "loan_cancellation": "pressure", "tech_support": "pressure", "messenger_switch": "pressure",
    "otp_request": "extraction", "credential_request": "extraction", "safe_account": "extraction",
    "remote_access_tool": "extraction", "app_install_request": "extraction",
    "money_transfer_request": "extraction", "advance_fee": "extraction",
    "marketplace_payment": "extraction", "id_document_request": "extraction", "card_number_request": "extraction",
    "link_cta": "extraction", "callback_request": "pressure",
}
