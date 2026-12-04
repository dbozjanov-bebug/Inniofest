"""Static URL analysis: normalisation, IDN/punycode, homoglyphs, typosquatting, structure.

Never fetches anything. Live inspection lives in `fetcher.py` and is optional.
"""
from __future__ import annotations

import ipaddress
import re
import unicodedata
from dataclasses import dataclass, field
from functools import lru_cache
from urllib.parse import unquote, urlsplit

import idna
import tldextract

from .textnorm import CYR_TO_LAT, is_cyrillic

_extract = tldextract.TLDExtract(suffix_list_urls=(), cache_dir=None)  # bundled PSL snapshot, offline

SHORTENERS = {
    "bit.ly", "tinyurl.com", "t.co", "goo.gl", "cutt.ly", "is.gd", "clck.ru", "vk.cc", "rb.gy",
    "shorturl.at", "t.ly", "ow.ly", "s.id", "u.to", "qps.ru", "tiny.cc", "bitly.com", "v.gd",
    "rebrand.ly", "shorturl.asia",
}
FREE_HOSTING = {
    "ngrok.io", "ngrok-free.app", "trycloudflare.com", "netlify.app", "vercel.app", "pages.dev",
    "web.app", "firebaseapp.com", "github.io", "blogspot.com", "wixsite.com", "tilda.ws",
    "weebly.com", "000webhostapp.com", "glitch.me", "replit.app", "onrender.com", "herokuapp.com",
    "workers.dev", "duckdns.org", "linkr.bio", "taplink.cc",
}
RISKY_TLDS = {
    "top", "xyz", "click", "icu", "buzz", "rest", "cfd", "sbs", "monster", "quest", "cyou", "bond",
    "lol", "mom", "tk", "ml", "ga", "cf", "gq", "support", "help", "live", "vip", "win", "work",
    "site", "online", "shop", "store", "fun", "space", "website", "click",
}
EXEC_EXT = re.compile(r"\.(?:apk|xapk|exe|scr|msi|bat|cmd|jar|js|vbs|ps1|dmg|pkg)(?:$|[?#])", re.I)
LURE_WORDS = re.compile(
    r"(login|signin|verify|verification|secure|update|confirm|account|bonus|payment|oplata|"
    r"vyplat|kompensac|komp|refund|restore|vosstanov|prize|gift|delivery|dostavka|tracking|wallet|unlock|"
    r"support|egov|shtraf|fine|kredit|credit)", re.I,
)


@dataclass
class UrlSignal:
    id: str
    weight: float
    detail: str = ""


@dataclass
class UrlReport:
    input: str
    normalized: str
    defanged: str
    scheme: str
    host: str
    host_unicode: str
    registrable_domain: str
    suffix: str
    is_official: bool
    official_organization: str | None
    signals: list[UrlSignal] = field(default_factory=list)
    risk: float = 0.0
    verdict: str = "NO_OBVIOUS_THREAT_INDICATORS"
    live: dict | None = None
    known_malicious: bool = False


def defang(url: str) -> str:
    return url.replace("http", "hxxp", 1).replace(".", "[.]")


def _skeleton(label: str) -> str:
    """Map confusable characters to a Latin skeleton (Cyrillic а→a, digit 0→o, ...)."""
    out = []
    for ch in unicodedata.normalize("NFKC", label.casefold()):
        if ch in CYR_TO_LAT:
            out.append(CYR_TO_LAT[ch])
        elif ch in "0":
            out.append("o")
        elif ch in "1l|":
            out.append("l")
        elif ch == "5":
            out.append("s")
        else:
            out.append(ch)
    return "".join(out).replace("rn", "m").replace("vv", "w")


def damerau(a: str, b: str) -> int:
    if a == b:
        return 0
    la, lb = len(a), len(b)
    if abs(la - lb) > 3:
        return 9
    d = [[0] * (lb + 1) for _ in range(la + 1)]
    for i in range(la + 1):
        d[i][0] = i
    for j in range(lb + 1):
        d[0][j] = j
    for i in range(1, la + 1):
        for j in range(1, lb + 1):
            cost = 0 if a[i - 1] == b[j - 1] else 1
            d[i][j] = min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
            if i > 1 and j > 1 and a[i - 1] == b[j - 2] and a[i - 2] == b[j - 1]:
                d[i][j] = min(d[i][j], d[i - 2][j - 2] + 1)
    return d[la][lb]


def normalize_url(raw: str) -> str:
    u = raw.strip().strip("<>\"'«»")
    u = re.sub(r"^hxxp", "http", u, flags=re.I).replace("[.]", ".").replace("(.)", ".")
    if not re.match(r"^[a-z][a-z0-9+.\-]*:", u, re.I):
        u = "http://" + u
    return u


@lru_cache(maxsize=4096)
def _registrable(host: str) -> tuple[str, str, str]:
    ext = _extract(host)
    reg = ".".join(p for p in (ext.domain, ext.suffix) if p)
    return reg, ext.domain, ext.suffix


def analyze_url(
    raw: str,
    official_domains: dict[str, dict] | None = None,
    malicious_domains: set[str] | None = None,
) -> UrlReport:
    """official_domains: {"egov.kz": {"organization": "...", "brand_tokens": ["egov"]}}"""
    official_domains = official_domains or {}
    malicious_domains = malicious_domains or set()
    norm = normalize_url(raw)
    sig: list[UrlSignal] = []

    scheme = norm.split(":", 1)[0].lower()
    if scheme in ("javascript", "data", "vbscript", "file"):
        rep = UrlReport(raw, norm, defang(norm), scheme, "", "", "", "", False, None)
        rep.signals = [UrlSignal("dangerous_scheme", 0.9, scheme)]
        rep.risk, rep.verdict = 0.9, "DANGEROUS"
        return rep

    try:
        parts = urlsplit(norm)
    except ValueError:
        rep = UrlReport(raw, norm, defang(norm), scheme, "", "", "", "", False, None)
        rep.signals = [UrlSignal("malformed", 0.3)]
        rep.risk, rep.verdict = 0.3, "SUSPICIOUS"
        return rep

    host_raw = (parts.hostname or "").rstrip(".")
    if parts.username or "@" in parts.netloc:
        sig.append(UrlSignal("userinfo_trick", 0.4, "text before '@' hides the real host"))

    host_unicode = host_raw
    host_ascii = host_raw
    try:
        if any(ord(c) > 127 for c in host_raw):
            host_ascii = idna.encode(host_raw, uts46=True).decode()
        if "xn--" in host_raw:
            host_unicode = idna.decode(host_raw)
    except idna.IDNAError:
        sig.append(UrlSignal("invalid_idn", 0.3))
    host_ascii = host_ascii.lower()
    host_unicode = host_unicode.lower()

    is_ip = False
    try:
        ipaddress.ip_address(host_raw.strip("[]"))
        is_ip = True
        sig.append(UrlSignal("ip_literal_host", 0.3, host_raw))
    except ValueError:
        pass

    reg, label, suffix = _registrable(host_ascii) if not is_ip else (host_ascii, host_ascii, "")
    reg_unicode, label_unicode, _ = _registrable(host_unicode) if not is_ip else (host_unicode, host_unicode, "")

    official_org = None
    is_official = False
    for dom, meta in official_domains.items():
        if host_ascii == dom or host_ascii.endswith("." + dom):
            is_official = True
            official_org = meta.get("organization")
            break

    if host_ascii != host_unicode or "xn--" in host_ascii:
        sig.append(UrlSignal("punycode_idn", 0.25, host_unicode))
        lu = label_unicode
        if any(is_cyrillic(c) for c in lu) and any("a" <= c <= "z" for c in lu):
            sig.append(UrlSignal("mixed_script_label", 0.55, lu))

    if not is_official and not is_ip:
        sk = _skeleton(label_unicode or label)
        for dom, meta in official_domains.items():
            oreg, olabel, _ = _registrable(dom)
            tokens = [t.lower() for t in meta.get("brand_tokens", [])] or [olabel]
            if sk == _skeleton(olabel) and reg != oreg:
                sig.append(UrlSignal("lookalike_official", 0.7, f"{reg} imitates {dom}"))
                break
            dist = damerau(sk, _skeleton(olabel))
            if len(olabel) >= 4 and 0 < dist <= (1 if len(olabel) < 7 else 2):
                sig.append(UrlSignal("typosquat_official", 0.55, f"{reg} ≈ {dom}"))
                break
            host_tokens = re.split(r"[.\-_]", _skeleton(host_unicode))
            if any(t and any(t == tok or (len(tok) >= 4 and tok in t) for tok in tokens) for t in host_tokens):
                sig.append(UrlSignal("brand_not_official", 0.45, f"mentions '{tokens[0]}' but is not {dom}"))
                break
            # look-alike brand inside a subdomain/label, e.g. kaspl.example.site
            if any(t and len(tok) >= 5 and damerau(t, _skeleton(tok)) == 1
                   for tok in tokens for t in host_tokens):
                sig.append(UrlSignal("brand_lookalike", 0.4, f"resembles '{tokens[0]}' but is not {dom}"))
                break

    if reg in SHORTENERS or host_ascii in SHORTENERS:
        sig.append(UrlSignal("url_shortener", 0.2, "final destination hidden"))
    if any(host_ascii == f or host_ascii.endswith("." + f) for f in FREE_HOSTING):
        sig.append(UrlSignal("free_hosting", 0.2, reg))
    if suffix.split(".")[-1] in RISKY_TLDS:
        sig.append(UrlSignal("risky_tld", 0.15, "." + suffix))
    if scheme == "http":
        sig.append(UrlSignal("no_tls", 0.08))
    if parts.port and parts.port not in (80, 443):
        sig.append(UrlSignal("unusual_port", 0.12, str(parts.port)))
    if host_ascii.count(".") >= 4:
        sig.append(UrlSignal("deep_subdomains", 0.12, host_ascii))
    if host_ascii.count("-") >= 2 and not is_official:
        sig.append(UrlSignal("many_hyphens", 0.1, host_ascii))
    path = unquote(parts.path + ("?" + parts.query if parts.query else ""))
    if EXEC_EXT.search(parts.path):
        sig.append(UrlSignal("executable_download", 0.5, parts.path.rsplit("/", 1)[-1]))
    if not is_official and LURE_WORDS.search(host_ascii + path):
        sig.append(UrlSignal("lure_keywords", 0.1, LURE_WORDS.search(host_ascii + path).group(0)))
    if len(norm) > 140:
        sig.append(UrlSignal("very_long", 0.05))

    known_bad = reg in malicious_domains or host_ascii in malicious_domains
    if known_bad:
        sig.append(UrlSignal("known_malicious", 0.95, "matches a moderator-verified indicator"))

    risk = 1.0
    for s in sig:
        risk *= 1 - s.weight
    risk = 1 - risk
    if is_official and not known_bad:
        risk = min(risk, 0.1)
    verdict = "NO_OBVIOUS_THREAT_INDICATORS"
    if risk >= 0.55 or known_bad:
        verdict = "DANGEROUS"
    elif risk >= 0.25:
        verdict = "SUSPICIOUS"

    return UrlReport(
        input=raw, normalized=norm, defanged=defang(norm), scheme=scheme, host=host_ascii,
        host_unicode=host_unicode, registrable_domain=reg, suffix=suffix, is_official=is_official,
        official_organization=official_org, signals=sig, risk=round(risk, 3), verdict=verdict,
        known_malicious=known_bad,
    )
