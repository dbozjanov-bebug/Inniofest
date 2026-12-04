"""Image validation, OCR (Tesseract kaz+rus+eng) and QR decoding. Images are never stored."""
from __future__ import annotations

import io
import re
import shutil
from dataclasses import dataclass, field

from PIL import Image, ImageOps

MAGIC = {
    b"\x89PNG\r\n\x1a\n": "png",
    b"\xff\xd8\xff": "jpeg",
    b"RIFF": "webp",  # confirmed below by WEBP marker
}


class MediaError(ValueError):
    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


def sniff(data: bytes) -> str:
    for magic, kind in MAGIC.items():
        if data.startswith(magic):
            if kind == "webp" and data[8:12] != b"WEBP":
                continue
            return kind
    raise MediaError("unsupported_image_type")


def load_image(data: bytes, max_bytes: int, max_pixels: int) -> Image.Image:
    if not data:
        raise MediaError("empty_file")
    if len(data) > max_bytes:
        raise MediaError("image_too_large")
    sniff(data)
    Image.MAX_IMAGE_PIXELS = max_pixels
    try:
        with Image.open(io.BytesIO(data)) as probe:
            w, h = probe.size
            if w * h > max_pixels:
                raise MediaError("image_too_many_pixels")
            probe.verify()
        img = Image.open(io.BytesIO(data))
        img.load()
    except MediaError:
        raise
    except Image.DecompressionBombError as exc:
        raise MediaError("image_too_many_pixels") from exc
    except Exception as exc:
        raise MediaError("corrupt_image") from exc
    img = ImageOps.exif_transpose(img)  # orientation only; EXIF itself is discarded
    return img.convert("RGB")


@dataclass
class OcrResult:
    text: str
    mean_confidence: float
    word_count: int
    low_confidence: bool
    available: bool = True
    languages: str = "kaz+rus+eng"
    warnings: list[str] = field(default_factory=list)


def ocr_available() -> bool:
    return shutil.which("tesseract") is not None


def run_ocr(img: Image.Image, timeout: int = 20) -> OcrResult:
    if not ocr_available():
        return OcrResult("", 0.0, 0, True, available=False, warnings=["ocr_unavailable"])
    import pytesseract

    gray = ImageOps.grayscale(img)
    if gray.width < 1200:
        scale = min(3.0, 1200 / max(1, gray.width))
        gray = gray.resize((int(gray.width * scale), int(gray.height * scale)), Image.LANCZOS)
    gray = ImageOps.autocontrast(gray)
    # Dark-mode screenshots: invert when the background is dark
    hist = gray.histogram()
    dark = sum(hist[:96]) > sum(hist[160:])
    if dark:
        gray = ImageOps.invert(gray)
    try:
        data = pytesseract.image_to_data(
            gray, lang="kaz+rus+eng", config="--psm 3", output_type=pytesseract.Output.DICT,
            timeout=timeout,
        )
    except RuntimeError:
        return OcrResult("", 0.0, 0, True, warnings=["ocr_timeout"])
    lines: dict[tuple, list[str]] = {}
    confs = []
    for i, word in enumerate(data["text"]):
        word = (word or "").strip()
        conf = float(data["conf"][i])
        if not word or conf < 0:
            continue
        key = (data["block_num"][i], data["par_num"][i], data["line_num"][i])
        lines.setdefault(key, []).append(word)
        confs.append(conf)
    text = "\n".join(" ".join(ws) for _, ws in sorted(lines.items()))
    text = re.sub(r"[ \t]+", " ", text).strip()
    mean = sum(confs) / len(confs) if confs else 0.0
    warnings = []
    if mean < 60:
        warnings.append("low_ocr_confidence")
    if len(confs) < 3:
        warnings.append("little_text_found")
    return OcrResult(text, round(mean, 1), len(confs), mean < 60 or len(confs) < 3, warnings=warnings)


@dataclass
class QrPayload:
    raw: str
    kind: str  # url|wifi|tel|sms|email|vcard|geo|payment|text
    format: str
    details: dict = field(default_factory=dict)


def classify_qr(text: str, fmt: str = "QRCode") -> QrPayload:
    t = text.strip()
    low = t.lower()
    if re.match(r"^(https?://|www\.)", low):
        return QrPayload(t, "url", fmt)
    if low.startswith("wifi:"):
        ssid = re.search(r"S:([^;]*)", t)
        enc = re.search(r"T:([^;]*)", t)
        return QrPayload(t, "wifi", fmt, {"ssid": ssid.group(1) if ssid else None,
                                          "encryption": enc.group(1) if enc else None})
    if low.startswith("tel:"):
        return QrPayload(t, "tel", fmt, {"number": t[4:]})
    if low.startswith(("sms:", "smsto:")):
        return QrPayload(t, "sms", fmt)
    if low.startswith("mailto:"):
        return QrPayload(t, "email", fmt)
    if low.startswith("begin:vcard"):
        return QrPayload(t, "vcard", fmt)
    if low.startswith("geo:"):
        return QrPayload(t, "geo", fmt)
    if low.startswith(("bitcoin:", "ethereum:", "usdt:", "tron:")) or re.match(r"^000201", t):
        return QrPayload(t, "payment", fmt)
    if re.match(r"^[a-z0-9\-]+(\.[a-z0-9\-]+)+(/\S*)?$", low):
        return QrPayload(t, "url", fmt)
    return QrPayload(t, "text", fmt)


def decode_qr(img: Image.Image) -> list[QrPayload]:
    import zxingcpp

    results = zxingcpp.read_barcodes(img)
    out = []
    for r in results:
        if r.text:
            out.append(classify_qr(r.text, str(r.format).split(".")[-1]))
    return out
