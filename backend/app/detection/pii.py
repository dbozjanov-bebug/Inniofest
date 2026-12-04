"""PII detection and masking. Masked text is the only form of content that may be persisted."""
from __future__ import annotations

import re
from dataclasses import dataclass

PHONE_RE = re.compile(r"(?<!\d)(?:\+?7|8)[\s\-()]*7\d{2}[\s\-()]*\d{3}[\s\-]*\d{2}[\s\-]*\d{2}(?!\d)")
INTL_PHONE_RE = re.compile(r"(?<![\w+])\+\d{1,3}[\s\-()]*\d{2,4}[\s\-()]*\d{3}[\s\-]*\d{2,4}[\s\-]*\d{0,4}(?!\d)")
CARD_RE = re.compile(r"(?<!\d)(?:\d[ \-]?){12,18}\d(?!\d)")
IIN_RE = re.compile(r"(?<!\d)\d{12}(?!\d)")
IBAN_RE = re.compile(r"\bKZ\d{2}[A-Z0-9]{3}\s?(?:[A-Z0-9]{4}\s?){3}[A-Z0-9]{1}\b", re.IGNORECASE)
EMAIL_RE = re.compile(r"\b[\w.+\-]+@[\w\-]+(?:\.[\w\-]+)+\b")
OTP_RE = re.compile(r"(?<![\d\w])\d{4,8}(?![\d\w])")
OTP_CONTEXT_RE = re.compile(r"(код|code|kod|құпия|пароль|otp|pin|пин)", re.IGNORECASE)


def luhn_ok(digits: str) -> bool:
    total = 0
    for i, d in enumerate(reversed(digits)):
        n = int(d)
        if i % 2 == 1:
            n *= 2
            if n > 9:
                n -= 9
        total += n
    return total % 10 == 0


def iin_plausible(d: str) -> bool:
    """IIN: YYMMDD + century/sex digit (1-6) + ... Basic structural plausibility only."""
    mm, dd, c = int(d[2:4]), int(d[4:6]), int(d[6])
    return 1 <= mm <= 12 and 1 <= dd <= 31 and 1 <= c <= 6


@dataclass
class PiiSpan:
    kind: str
    start: int
    end: int


def find_pii(text: str) -> list[PiiSpan]:
    spans: list[PiiSpan] = []
    for m in EMAIL_RE.finditer(text):
        spans.append(PiiSpan("email", m.start(), m.end()))
    for m in IBAN_RE.finditer(text):
        spans.append(PiiSpan("iban", m.start(), m.end()))
    for m in CARD_RE.finditer(text):
        digits = re.sub(r"\D", "", m.group())
        if 13 <= len(digits) <= 19 and luhn_ok(digits):
            spans.append(PiiSpan("card", m.start(), m.end()))
    for m in PHONE_RE.finditer(text):
        spans.append(PiiSpan("phone", m.start(), m.end()))
    for m in INTL_PHONE_RE.finditer(text):
        spans.append(PiiSpan("phone", m.start(), m.end()))
    for m in IIN_RE.finditer(text):
        if iin_plausible(m.group()):
            spans.append(PiiSpan("iin", m.start(), m.end()))
    for m in OTP_RE.finditer(text):
        window = text[max(0, m.start() - 40): m.start()]
        if OTP_CONTEXT_RE.search(window):
            spans.append(PiiSpan("code", m.start(), m.end()))
    # Resolve overlaps: keep the earliest-starting, longest span
    spans.sort(key=lambda s: (s.start, -(s.end - s.start)))
    merged: list[PiiSpan] = []
    for s in spans:
        if merged and s.start < merged[-1].end:
            continue
        merged.append(s)
    return merged


LABELS = {
    "email": "[EMAIL]", "iban": "[IBAN]", "card": "[CARD]", "phone": "[PHONE]",
    "iin": "[IIN]", "code": "[CODE]",
}


def mask(text: str) -> tuple[str, list[PiiSpan]]:
    spans = find_pii(text)
    out = []
    pos = 0
    for s in spans:
        out.append(text[pos:s.start])
        out.append(LABELS[s.kind])
        pos = s.end
    out.append(text[pos:])
    return "".join(out), spans
