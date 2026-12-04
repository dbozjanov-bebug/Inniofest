"""Analysis endpoints: text, conversation, URL, screenshot (OCR) and QR.

Core safety checks work without an account and without payment.
Raw content is never persisted: only content-free metadata (verdict, signal
ids, latency, content hash) is stored for quality monitoring, plus an opt-in,
PII-masked, encrypted excerpt in the user's own history.
Images are processed in memory and discarded.
"""
from __future__ import annotations

import datetime as dt
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, File, Form, Request, UploadFile, status
from pydantic import BaseModel, Field

from ..config import get_settings
from ..detection import media
from ..detection.pipeline import Message, PipelineOptions, analyze_text
from ..models import Analysis, AnalysisFeedback, AnalysisHistory, utcnow
from ..security import OptionalAuth, encrypt, log_security, rate_limit
from .common import DB, Intel, Lang, bad_request, fetcher_override

router = APIRouter(prefix="/analyze", tags=["analysis"])
Channel = Literal["sms", "whatsapp", "telegram", "email", "call", "social", "marketplace", "web", "qr", "other"]
EXCERPT_CHARS = 280


class TextIn(BaseModel):
    text: str = Field(min_length=1, max_length=8000)
    lang: Lang = "ru"
    channel: Channel = "other"
    save_to_history: bool = False
    live_url_inspection: bool = False


class MessageIn(BaseModel):
    text: str = Field(min_length=1, max_length=4000)
    sender: Literal["me", "other"] = "other"


class ConversationIn(BaseModel):
    messages: list[MessageIn] = Field(min_length=1, max_length=40)
    lang: Lang = "ru"
    channel: Channel = "other"
    save_to_history: bool = False


class UrlIn(BaseModel):
    url: str = Field(min_length=3, max_length=2048)
    lang: Lang = "ru"
    live_url_inspection: bool = True
    save_to_history: bool = False


def _opts(request: Request, lang: str, channel: str, live: bool) -> PipelineOptions:
    s = get_settings()
    return PipelineOptions(lang=lang, channel=channel, live_url_inspection=bool(live and s.url_live_inspection),
                           fetch_timeout=s.url_fetch_timeout, fetch=fetcher_override(request))


def _persist(db, request: Request, auth, result: dict, input_type: str, channel: str, save: bool) -> dict:
    total_ms = int(sum(result.get("timings_ms", {}).values()))
    a = Analysis(user_id=auth.user.id if auth.user else None, input_type=input_type, channel=channel,
                 language=result["language"]["detected"], verdict=result["verdict"], category=result.get("category"),
                 risk_index=result["risk_index"], ml_score=result["components"].get("ml"),
                 signal_ids=result.get("signal_ids", []), disagreement=bool(result.get("disagreement")),
                 injection_detected=bool(result.get("injection_detected")), model_version=result["model_version"] or "none",
                 latency_ms=total_ms, content_hash=result["content_hash"])
    db.add(a)
    db.flush()
    if result.get("injection_detected"):
        log_security(db, "prompt_injection", request=request, user_id=auth.user.id if auth.user else None,
                     details={"analysis_id": a.id})
    for u in result.get("urls", []):
        live = u.get("live") or {}
        if live.get("blocked_reason"):
            log_security(db, "ssrf_blocked", request=request, details={"reason": live["blocked_reason"][:200]})
    saved = False
    if save and auth.user is not None and auth.user.preferences and auth.user.preferences.history_enabled:
        prefs = auth.user.preferences
        db.add(AnalysisHistory(
            user_id=auth.user.id, analysis_id=a.id, excerpt_enc=encrypt(result["masked_text"][:EXCERPT_CHARS]),
            result_summary={"verdict": result["verdict"], "verdict_label": result["verdict_label"],
                            "category": result.get("category"), "category_label": result.get("category_label"),
                            "risk_index": result["risk_index"], "input_type": input_type,
                            "reasons": [r["title"] for r in result["reasons"][:5]]},
            expires_at=utcnow() + dt.timedelta(days=prefs.history_retention_days)))
        saved = True
    result["analysis_id"] = a.id
    result["saved_to_history"] = saved
    result["disclaimer"] = "risk_index_is_not_a_probability"
    return result


LIMIT = [Depends(rate_limit("analyze", 30, 60))]


@router.post("/text", dependencies=LIMIT)
def analyze_text_ep(body: TextIn, request: Request, auth: OptionalAuth, db: DB, intel: Intel):
    res = analyze_text(body.text, intel, _opts(request, body.lang, body.channel, body.live_url_inspection))
    return _persist(db, request, auth, res, "text", body.channel, body.save_to_history)


@router.post("/conversation", dependencies=LIMIT)
def analyze_conversation(body: ConversationIn, request: Request, auth: OptionalAuth, db: DB, intel: Intel):
    if sum(len(m.text) for m in body.messages) > get_settings().max_text_chars:
        raise bad_request("too_long", status.HTTP_413_REQUEST_ENTITY_TOO_LARGE)
    msgs = [Message(m.text, m.sender) for m in body.messages]
    res = analyze_text(None, intel, _opts(request, body.lang, body.channel, False), messages=msgs, source="conversation")
    return _persist(db, request, auth, res, "text", body.channel, body.save_to_history)


@router.post("/url", dependencies=LIMIT)
def analyze_url_ep(body: UrlIn, request: Request, auth: OptionalAuth, db: DB, intel: Intel):
    res = analyze_text(body.url.strip(), intel, _opts(request, body.lang, "web", body.live_url_inspection), source="url")
    if not res["urls"]:
        raise bad_request("no_url_found", status.HTTP_422_UNPROCESSABLE_CONTENT)
    return _persist(db, request, auth, res, "url", "web", body.save_to_history)


async def _read_image(file: UploadFile):
    s = get_settings()
    data = await file.read(s.max_image_bytes + 1)
    try:
        return media.load_image(data, s.max_image_bytes, s.max_image_pixels)
    except media.MediaError as e:
        raise bad_request(e.code, status.HTTP_413_REQUEST_ENTITY_TOO_LARGE if e.code == "too_large"
                          else status.HTTP_415_UNSUPPORTED_MEDIA_TYPE) from None
    finally:
        del data


@router.post("/image", dependencies=[Depends(rate_limit("analyze_image", 10, 60))])
async def analyze_image(request: Request, auth: OptionalAuth, db: DB, intel: Intel,
                        file: Annotated[UploadFile, File()], lang: Annotated[Lang, Form()] = "ru",
                        channel: Annotated[Channel, Form()] = "other",
                        save_to_history: Annotated[bool, Form()] = False):
    """Screenshot analysis: OCR (kk+ru+en) + QR decoding, in memory only."""
    img = await _read_image(file)
    qrs = []
    try:
        qrs = media.decode_qr(img)
    except Exception:  # noqa: BLE001 - QR decoding is best-effort
        qrs = []
    if not media.ocr_available():
        if not qrs:
            raise bad_request("ocr_unavailable", status.HTTP_503_SERVICE_UNAVAILABLE)
        ocr = None
    else:
        ocr = media.run_ocr(img)
    text = (ocr.text if ocr else "").strip()
    extra = [q.raw for q in qrs if q.raw not in text]
    combined = "\n".join([t for t in [text, *extra] if t])
    if not combined:
        raise bad_request("no_text_found", status.HTTP_422_UNPROCESSABLE_CONTENT)
    ocr_info = {"confidence": ocr.mean_confidence if ocr else None, "words": ocr.word_count if ocr else 0,
                "low_confidence": ocr.low_confidence if ocr else None, "warnings": ocr.warnings if ocr else [],
                "qr": [{"kind": q.kind, "format": q.format} for q in qrs]}
    res = analyze_text(combined, intel, _opts(request, lang, channel, False), source="image", ocr_info=ocr_info)
    return _persist(db, request, auth, res, "image", channel, save_to_history)


@router.post("/qr", dependencies=[Depends(rate_limit("analyze_image", 10, 60))])
async def analyze_qr(request: Request, auth: OptionalAuth, db: DB, intel: Intel,
                     file: Annotated[UploadFile, File()], lang: Annotated[Lang, Form()] = "ru",
                     live_url_inspection: Annotated[bool, Form()] = False):
    img = await _read_image(file)
    qrs = media.decode_qr(img)
    if not qrs:
        raise bad_request("no_qr_found", status.HTTP_422_UNPROCESSABLE_CONTENT)
    q = qrs[0]
    res = analyze_text(q.raw, intel, _opts(request, lang, "qr", live_url_inspection and q.kind == "url"),
                       source="qr", ocr_info={"qr": [{"kind": x.kind, "format": x.format, "details": x.details}
                                                     for x in qrs]})
    res["qr_payload"] = {"kind": q.kind, "format": q.format, "details": q.details, "count": len(qrs)}
    return _persist(db, request, auth, res, "qr", "qr", False)


class QrTextIn(BaseModel):
    """For clients that decode QR on-device (camera): only the payload is sent."""
    payload: str = Field(min_length=1, max_length=4096)
    lang: Lang = "ru"
    live_url_inspection: bool = False


@router.post("/qr-payload", dependencies=LIMIT)
def analyze_qr_payload(body: QrTextIn, request: Request, auth: OptionalAuth, db: DB, intel: Intel):
    q = media.classify_qr(body.payload)
    res = analyze_text(q.raw, intel, _opts(request, body.lang, "qr", body.live_url_inspection and q.kind == "url"),
                       source="qr", ocr_info={"qr": [{"kind": q.kind, "format": "client", "details": q.details}]})
    res["qr_payload"] = {"kind": q.kind, "format": "client", "details": q.details, "count": 1}
    return _persist(db, request, auth, res, "qr", "qr", False)


# --------------------------------------------------------------------------- feedback
feedback_router = APIRouter(prefix="/analyses", tags=["analysis"])


class FeedbackIn(BaseModel):
    label: Literal["correct", "false_positive", "false_negative", "unsure"]
    comment: str | None = Field(default=None, max_length=500)
    share_masked_text: bool = False
    text: str | None = Field(default=None, max_length=8000)


@feedback_router.post("/{analysis_id}/feedback", status_code=201,
                      dependencies=[Depends(rate_limit("feedback", 20, 3600))])
def feedback(analysis_id: str, body: FeedbackIn, auth: OptionalAuth, db: DB):
    from ..detection.pii import mask
    from ..detection.pipeline import _content_hash

    a = db.get(Analysis, analysis_id)
    if a is None:
        raise bad_request("not_found", status.HTTP_404_NOT_FOUND)
    if a.user_id and (auth.user is None or auth.user.id != a.user_id):
        raise bad_request("not_found", status.HTTP_404_NOT_FOUND)
    masked_enc = None
    if body.share_masked_text:
        # The user re-sends the text and explicitly agrees to share a masked copy.
        if not body.text or _content_hash(body.text) != a.content_hash:
            raise bad_request("text_does_not_match_analysis")
        masked_enc = encrypt(mask(body.text)[0])
    comment = mask(body.comment)[0] if body.comment else None
    fb = AnalysisFeedback(analysis_id=a.id, user_id=auth.user.id if auth.user else None, label=body.label,
                          comment=comment, masked_text_enc=masked_enc)
    db.add(fb)
    db.flush()
    return {"id": fb.id, "stored_masked_text": masked_enc is not None}
