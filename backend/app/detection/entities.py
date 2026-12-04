"""Entity extraction: URLs (with or without scheme), phone numbers, amounts, app names."""
from __future__ import annotations

import re
from dataclasses import dataclass

from .pii import INTL_PHONE_RE, PHONE_RE

# Common TLDs incl. those frequently abused; used to find scheme-less links like "kaspi-bonus.kz/x"
TLDS = (
    "kz|ru|com|net|org|info|biz|io|co|me|app|site|online|top|xyz|club|shop|store|live|icu|"
    "click|link|buzz|rest|cfd|sbs|monster|quest|cyou|bond|lol|mom|pro|tk|ml|ga|cf|gq|ws|cc|"
    "su|uz|kg|by|ua|tj|am|ge|az|tr|de|uk|us|eu|ly|gl|gd|at|to|ai|dev|page|today|support|"
    "help|services|website|space|fun|vip|work|win|asia|in|me|tv|qaz|қаз"
)
URL_RE = re.compile(
    r"(?:(?:https?|hxxps?|ftp)://|www\.)[^\s<>\"'«»]+"
    r"|(?<![\w@.\-])(?:[a-z0-9Ѐ-ӿ](?:[a-z0-9Ѐ-ӿ\-]{0,61}[a-z0-9Ѐ-ӿ])?\.)+"
    rf"(?:{TLDS}|xn--[a-z0-9\-]+)(?![\w\-])(?:[/?#][^\s<>\"'«»]*)?",
    re.IGNORECASE,
)
AMOUNT_RE = re.compile(
    r"(?<![\w])\d[\d\s.,]*\s?(?:тг|тенге|теңге|₸|kzt|\$|usd|руб|₽|евро|€)(?![\w])", re.IGNORECASE
)
APPS = ("anydesk", "teamviewer", "rustdesk", "airdroid", "quicksupport", "ammyy", "whatsapp",
        "telegram", "viber", "signal", "kaspi", "homebank", "egov")


@dataclass
class Entity:
    kind: str  # url|phone|amount|app|handle
    value: str
    start: int
    end: int


def extract_urls(text: str) -> list[Entity]:
    out = []
    for m in URL_RE.finditer(text):
        val = m.group().rstrip(".,;:!?)]}»")
        if "@" in val.split("/")[0] and not val.lower().startswith(("http", "hxxp")):
            continue  # an email address, not a link
        if re.fullmatch(r"[\d.]+", val):
            continue
        out.append(Entity("url", val, m.start(), m.start() + len(val)))
    return out


def extract_entities(text: str) -> list[Entity]:
    ents = extract_urls(text)
    for rx in (PHONE_RE, INTL_PHONE_RE):
        for m in rx.finditer(text):
            if not any(e.start <= m.start() < e.end for e in ents):
                ents.append(Entity("phone", m.group(), m.start(), m.end()))
    for m in AMOUNT_RE.finditer(text):
        ents.append(Entity("amount", m.group().strip(), m.start(), m.end()))
    low = text.lower()
    for app in APPS:
        for m in re.finditer(rf"\b{app}\b", low):
            ents.append(Entity("app", text[m.start():m.end()], m.start(), m.end()))
    for m in re.finditer(r"(?<![\w.])@[A-Za-z][\w]{3,31}\b", text):
        ents.append(Entity("handle", m.group(), m.start(), m.end()))
    ents.sort(key=lambda e: e.start)
    return ents
