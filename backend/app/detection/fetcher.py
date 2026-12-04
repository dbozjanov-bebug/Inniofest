"""SSRF-hardened live URL inspection (redirect chain, TLS metadata, page title).

Defences (see docs/THREAT_MODEL.md T10):
* only http/https, only ports 80/443;
* every DNS answer must be a public unicast address (private, loopback, link-local,
  CGNAT, multicast, reserved, unspecified, IPv4-mapped/6to4 to those — all rejected);
* the TCP connection is pinned to the vetted IP (no second DNS lookup → no rebinding);
  TLS SNI and certificate verification still use the hostname;
* redirects are followed manually (max 5) and every hop is re-vetted;
* bodies are read only for text/html, capped at 64 KB, and only the <title> is extracted;
  nothing is executed, rendered or stored.
"""
from __future__ import annotations

import html
import ipaddress
import re
import socket
import ssl
import time
from dataclasses import asdict, dataclass, field
from urllib.parse import urljoin, urlsplit

import urllib3

MAX_REDIRECTS = 5
MAX_BODY = 64 * 1024
ALLOWED_PORTS = {80, 443}
UA = "QorganLinkInspector/0.1 (+safety scanner; no content stored)"
TITLE_RE = re.compile(r"<title[^>]*>(.*?)</title>", re.I | re.S)
CGNAT = ipaddress.ip_network("100.64.0.0/10")


class BlockedDestination(Exception):
    pass


@dataclass
class Hop:
    url: str
    status: int | None
    ip: str | None


@dataclass
class LiveResult:
    ok: bool
    final_url: str | None = None
    hops: list[Hop] = field(default_factory=list)
    content_type: str | None = None
    title: str | None = None
    tls: dict | None = None
    error: str | None = None
    blocked_reason: str | None = None
    elapsed_ms: int = 0

    def to_dict(self) -> dict:
        return asdict(self)


def ip_is_public(ip: ipaddress._BaseAddress) -> bool:
    if isinstance(ip, ipaddress.IPv6Address):
        if ip.ipv4_mapped is not None:
            return ip_is_public(ip.ipv4_mapped)
        if ip.sixtofour is not None:
            return ip_is_public(ip.sixtofour)
        if ip.teredo is not None:
            return False
    if isinstance(ip, ipaddress.IPv4Address) and ip in CGNAT:
        return False
    return ip.is_global and not (
        ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_multicast
        or ip.is_reserved or ip.is_unspecified
    )


def resolve_public(host: str, port: int, resolver=socket.getaddrinfo) -> list[str]:
    try:
        literal = ipaddress.ip_address(host.strip("[]"))
        if not ip_is_public(literal):
            raise BlockedDestination(f"non-public address {literal}")
        return [str(literal)]
    except ValueError:
        pass
    try:
        infos = resolver(host, port, proto=socket.IPPROTO_TCP)
    except socket.gaierror as exc:
        raise BlockedDestination(f"dns_failed: {exc}") from exc
    ips = []
    for info in infos:
        ip = ipaddress.ip_address(info[4][0].split("%")[0])
        if not ip_is_public(ip):
            # One bad answer poisons the whole set: refuse rather than pick a "good" one.
            raise BlockedDestination(f"non-public address {ip}")
        ips.append(str(ip))
    if not ips:
        raise BlockedDestination("no addresses")
    return ips


def _check_url(url: str) -> tuple[str, str, int, str]:
    parts = urlsplit(url)
    scheme = parts.scheme.lower()
    if scheme not in ("http", "https"):
        raise BlockedDestination(f"scheme {scheme} not allowed")
    host = parts.hostname
    if not host:
        raise BlockedDestination("no host")
    port = parts.port or (443 if scheme == "https" else 80)
    if port not in ALLOWED_PORTS:
        raise BlockedDestination(f"port {port} not allowed")
    if parts.username or parts.password:
        raise BlockedDestination("credentials in URL")
    path = parts.path or "/"
    if parts.query:
        path += "?" + parts.query
    return scheme, host.encode("idna").decode(), port, path


def _tls_info(resp) -> dict | None:
    try:
        sock = resp.connection.sock  # type: ignore[union-attr]
        cert = sock.getpeercert()
        if not cert:
            return None
        issuer = dict(x[0] for x in cert.get("issuer", ()))
        not_before = ssl.cert_time_to_seconds(cert["notBefore"])
        not_after = ssl.cert_time_to_seconds(cert["notAfter"])
        return {
            "issuer": issuer.get("organizationName") or issuer.get("commonName"),
            "not_before": int(not_before),
            "not_after": int(not_after),
            "age_days": int((time.time() - not_before) / 86400),
            "valid_days": int((not_after - not_before) / 86400),
            "tls_version": sock.version(),
        }
    except (OSError, AttributeError, ValueError, KeyError, TypeError):  # ssl.SSLError is an OSError; TLS info is best-effort
        return None


def inspect(url: str, timeout: float = 4.0, resolver=socket.getaddrinfo, opener=None) -> LiveResult:
    """Follow redirects safely. `opener` is injectable for tests: (scheme, ip, host, port, path, timeout) -> response."""
    t0 = time.monotonic()
    res = LiveResult(ok=False)
    current = url
    try:
        for _ in range(MAX_REDIRECTS + 1):
            scheme, host, port, path = _check_url(current)
            ips = resolve_public(host, port, resolver)
            ip = ips[0]
            resp = (opener or _open)(scheme, ip, host, port, path, timeout)
            res.hops.append(Hop(current, resp.status, ip))
            if 300 <= resp.status < 400 and resp.headers.get("Location"):
                current = urljoin(current, resp.headers["Location"])
                resp.release_conn() if hasattr(resp, "release_conn") else None
                continue
            res.final_url = current
            ctype = (resp.headers.get("Content-Type") or "").split(";")[0].strip().lower()
            res.content_type = ctype or None
            if scheme == "https":
                res.tls = _tls_info(resp)
            if ctype in ("text/html", "application/xhtml+xml"):
                body = resp.read(MAX_BODY, decode_content=True) or b""
                m = TITLE_RE.search(body.decode("utf-8", "replace"))
                if m:
                    res.title = html.unescape(re.sub(r"\s+", " ", m.group(1))).strip()[:160]
            if hasattr(resp, "release_conn"):
                resp.release_conn()
            res.ok = True
            break
        else:
            res.error = "too_many_redirects"
    except BlockedDestination as exc:
        res.blocked_reason = str(exc)
        res.error = "blocked"
    except (urllib3.exceptions.HTTPError, OSError, ssl.SSLError) as exc:
        res.error = type(exc).__name__
    res.elapsed_ms = int((time.monotonic() - t0) * 1000)
    return res


def _open(scheme: str, ip: str, host: str, port: int, path: str, timeout: float):
    headers = {"Host": host if port in (80, 443) else f"{host}:{port}", "User-Agent": UA,
               "Accept": "text/html;q=0.9,*/*;q=0.1"}
    t = urllib3.Timeout(connect=timeout, read=timeout)
    if scheme == "https":
        ctx = ssl.create_default_context()
        pool = urllib3.HTTPSConnectionPool(
            ip, port=port, timeout=t, retries=False, server_hostname=host, assert_hostname=host,
            ssl_context=ctx, cert_reqs="CERT_REQUIRED",
        )
    else:
        pool = urllib3.HTTPConnectionPool(ip, port=port, timeout=t, retries=False)
    return pool.urlopen("GET", path, headers=headers, redirect=False, preload_content=False,
                        retries=False)
