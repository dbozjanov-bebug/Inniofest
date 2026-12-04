"""SSRF protections of the live URL inspector, and in-memory OCR/QR handling."""
import io
import ipaddress
import socket

import pytest
from PIL import Image, ImageDraw, ImageFont

from app.detection import fetcher, media


def resolver_for(mapping):
    def resolve(host, port, *a, **k):
        ips = mapping[host]
        out = []
        for ip in ips:
            fam = socket.AF_INET6 if ":" in ip else socket.AF_INET
            out.append((fam, socket.SOCK_STREAM, 6, "", (ip, port)))
        return out
    return resolve


class Resp:
    def __init__(self, status, headers=None, body=b""):
        self.status, self.headers, self._body = status, headers or {}, body

    def read(self, n, decode_content=True):
        return self._body[:n]


@pytest.mark.parametrize("ip", ["127.0.0.1", "10.1.2.3", "172.16.0.5", "192.168.1.1", "169.254.169.254",
                                "100.64.0.1", "0.0.0.0", "::1", "fe80::1", "fc00::1", "::ffff:127.0.0.1",
                                "2002:7f00:1::1", "224.0.0.1"])
def test_private_and_special_ips_blocked(ip):
    assert not fetcher.ip_is_public(ipaddress.ip_address(ip))
    res = fetcher.inspect("http://evil.example/", resolver=resolver_for({"evil.example": [ip]}),
                          opener=lambda *a: pytest.fail("must not connect"))
    assert res.blocked_reason and not res.ok


def test_mixed_dns_answers_blocked():
    # one public + one private answer: must refuse (DNS rebinding style)
    res = fetcher.inspect("https://x.example/", resolver=resolver_for({"x.example": ["93.184.216.34", "10.0.0.1"]}),
                          opener=lambda *a: pytest.fail("must not connect"))
    assert res.blocked_reason


def test_non_standard_port_and_scheme_blocked():
    for url in ("http://x.example:8080/", "ftp://x.example/", "file:///etc/passwd", "http://user@x.example@10.0.0.1/"):
        res = fetcher.inspect(url, resolver=resolver_for({"x.example": ["93.184.216.34"]}),
                              opener=lambda *a: pytest.fail("must not connect"))
        assert not res.ok


def test_redirect_to_private_is_blocked_after_first_hop():
    calls = []

    def opener(scheme, ip, host, port, path, timeout):
        calls.append((host, ip))
        return Resp(302, {"Location": "http://internal.example/admin"})
    res = fetcher.inspect("http://public.example/", opener=opener,
                          resolver=resolver_for({"public.example": ["93.184.216.34"], "internal.example": ["10.0.0.7"]}))
    assert calls == [("public.example", "93.184.216.34")]
    assert res.blocked_reason and not res.ok


def test_redirect_limit_and_pinned_ip():
    seen = []

    def opener(scheme, ip, host, port, path, timeout):
        seen.append(ip)
        return Resp(302, {"Location": "http://a.example/next"})
    res = fetcher.inspect("http://a.example/", resolver=resolver_for({"a.example": ["93.184.216.34"]}), opener=opener)
    assert res.error == "too_many_redirects"
    assert set(seen) == {"93.184.216.34"} and len(seen) == fetcher.MAX_REDIRECTS + 1


def test_title_only_from_html_and_capped():
    def opener(*a):
        return Resp(200, {"Content-Type": "text/html; charset=utf-8"}, b"<html><title> Kaspi&amp;Bonus </title>")
    res = fetcher.inspect("https://ok.example/", resolver=resolver_for({"ok.example": ["93.184.216.34"]}), opener=opener)
    assert res.ok and res.title == "Kaspi&Bonus"

    def bin_opener(*a):
        return Resp(200, {"Content-Type": "application/vnd.android.package-archive"}, b"<title>x</title>")
    res = fetcher.inspect("https://ok.example/app.apk", resolver=resolver_for({"ok.example": ["93.184.216.34"]}),
                          opener=bin_opener)
    assert res.ok and res.title is None and res.content_type == "application/vnd.android.package-archive"


# --------------------------------------------------------------------------- media
def _png(img: Image.Image) -> bytes:
    b = io.BytesIO()
    img.save(b, "PNG")
    return b.getvalue()


def test_image_sniffing_rejects_non_images_and_bombs():
    with pytest.raises(media.MediaError):
        media.load_image(b"GIF89a....", 10_000_000, 40_000_000)
    with pytest.raises(media.MediaError):
        media.load_image(b"%PDF-1.7", 10_000_000, 40_000_000)
    big = _png(Image.new("L", (3000, 3000), 255))
    with pytest.raises(media.MediaError):
        media.load_image(big, 10_000_000, 1_000_000)
    with pytest.raises(media.MediaError):
        media.load_image(big, 100, 40_000_000)


def render(text: str, size=(1100, 220)) -> Image.Image:
    img = Image.new("RGB", size, "white")
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 34)
    ImageDraw.Draw(img).multiline_text((20, 20), text, fill="black", font=font, spacing=12)
    return img


@pytest.mark.skipif(not media.ocr_available(), reason="tesseract not installed")
def test_ocr_reads_russian_and_kazakh():
    res = media.run_ocr(render("Служба безопасности банка.\nСообщите код из СМС."))
    assert "безопасности" in res.text.lower() and "код" in res.text.lower()
    assert res.mean_confidence > 50
    kk = media.run_ocr(render("Картаңыз бұғатталды. Кодты айтыңыз."))
    assert "картаңыз" in kk.text.lower()


@pytest.mark.skipif(not media.ocr_available(), reason="tesseract not installed")
def test_ocr_dark_mode_screenshot():
    img = render("Ваша карта заблокирована").convert("L")
    from PIL import ImageOps
    res = media.run_ocr(ImageOps.invert(img).convert("RGB"))
    assert "карта" in res.text.lower()


def qr_image(text: str) -> Image.Image:
    import numpy as np
    import zxingcpp
    b = zxingcpp.create_barcode(text, zxingcpp.BarcodeFormat.QRCode)
    arr = np.array(zxingcpp.write_barcode_to_image(b, scale=8))
    return Image.fromarray(arr).convert("RGB")


def test_qr_decode_and_classify():
    out = media.decode_qr(qr_image("https://kaspi-bonus.top/pay"))
    assert out and out[0].kind == "url" and out[0].raw == "https://kaspi-bonus.top/pay"
    assert media.classify_qr("WIFI:S:CafeFree;T:WPA;P:12345678;;").kind == "wifi"
    assert media.classify_qr("tel:+77011234567").kind == "tel"
    assert media.classify_qr("00020101021226...").kind == "payment"


def test_qr_png_bytes_roundtrip():
    img = media.load_image(_png(qr_image("hello world")), 10_000_000, 40_000_000)
    assert media.decode_qr(img)[0].kind == "text"
