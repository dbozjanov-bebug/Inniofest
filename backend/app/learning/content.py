"""Academy content: schema validation, seeding and answer-free public views.

Content lives in app/content/academy/*.json and is copied into `content_items`
on startup (insert-only: admin edits in the DB are never overwritten by a
restart). Every item is validated with Pydantic, both here and when an editor
saves through the admin API.
"""
from __future__ import annotations

import copy
import json
from functools import lru_cache
from pathlib import Path
from typing import Annotated, Any, Literal

from pydantic import BaseModel, Field, StringConstraints, field_validator, model_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import ContentItem, utcnow

CONTENT_DIR = Path(__file__).resolve().parent.parent / "content" / "academy"
LANGS = ("en", "ru", "kk")
COMPETENCIES = (
    "phishing", "social_engineering", "identity_verification", "financial_safety",
    "link_qr_safety", "otp_protection", "app_permissions", "ai_impersonation",
)
SIM_MODES = ("inbox", "spot_red_flag", "decision", "conversation", "multi_stage", "advanced_mastery")
Text = Annotated[str, StringConstraints(min_length=1, max_length=2000)]


class L10n(BaseModel):
    en: Text
    ru: Text
    kk: Text


class Option(BaseModel):
    id: Annotated[str, StringConstraints(pattern=r"^[a-z]$")]
    text: L10n
    correct: bool
    feedback: L10n | None = None


def _one_correct(options: list[Option]) -> list[Option]:
    if sum(o.correct for o in options) != 1:
        raise ValueError("exactly one option must be correct")
    if len({o.id for o in options}) != len(options):
        raise ValueError("option ids must be unique")
    return options


class Question(BaseModel):
    context: L10n | None = None
    prompt: L10n
    options: Annotated[list[Option], Field(min_length=2, max_length=5)]
    _v = field_validator("options")(classmethod(lambda cls, v: _one_correct(v)))


class DiagnosticItem(Question):
    key: str
    competency: Literal[COMPETENCIES]  # type: ignore[valid-type]
    difficulty: int = Field(ge=1, le=3)
    explanation: L10n


class Scenario(BaseModel):
    channel: Annotated[str, StringConstraints(pattern=r"^[a-z_]{2,20}$")]
    sender: str
    message: L10n


class Decision(BaseModel):
    prompt: L10n
    options: Annotated[list[Option], Field(min_length=2, max_length=5)]
    _v = field_validator("options")(classmethod(lambda cls, v: _one_correct(v)))

    @model_validator(mode="after")
    def _feedback(self):
        if any(o.feedback is None for o in self.options):
            raise ValueError("every decision option needs feedback")
        return self


class Lesson(BaseModel):
    """The eight-part lesson: objective → explanation → fictional situation →
    decision → feedback (per option) → correct-decision debrief → transfer task;
    the eighth part, later revision, is the spaced-repetition review scheduled
    for the competency."""

    key: str
    competency: Literal[COMPETENCIES]  # type: ignore[valid-type]
    difficulty: int = Field(ge=1, le=3)
    minutes: int = Field(ge=1, le=15)
    title: L10n
    objective: L10n
    explanation: L10n
    scenario: Scenario
    decision: Decision
    debrief: L10n
    transfer: Question


class SimScenario(BaseModel):
    key: str
    mode: Literal[SIM_MODES]  # type: ignore[valid-type]
    competency: Literal[COMPETENCIES]  # type: ignore[valid-type]
    difficulty: int = Field(ge=1, le=3)
    title: L10n
    debrief: L10n
    model_config = {"extra": "allow"}

    @model_validator(mode="after")
    def _shape(self):
        x = self.model_extra or {}
        if self.mode == "spot_red_flag":
            segs = x.get("segments") or {}
            assert set(segs) == set(LANGS), "segments need en/ru/kk"
            flags = {lang: [bool(s[1]) for s in segs[lang]] for lang in LANGS}
            assert all(sum(f) >= 1 for f in flags.values()), "at least one red flag"
            assert len({sum(f) for f in flags.values()}) == 1, "same number of flags in every language"
        elif self.mode == "decision":
            Decision.model_validate({"prompt": x["situation"], "options": [
                {**o, "feedback": o["outcome"]} for o in x["options"]]})
        elif self.mode == "conversation":
            assert 0 <= int(x["answer_index"]) < len(x["messages"])
        elif self.mode == "multi_stage":
            assert len(x["stages"]) >= 2
            for st in x["stages"]:
                _one_correct([Option.model_validate(o) for o in st["options"]])
        return self


class InboxItem(BaseModel):
    id: str
    label: Literal["scam", "legit"]
    competency: Literal[COMPETENCIES]  # type: ignore[valid-type]
    sender: str
    text: L10n
    why: L10n


SCHEMAS: dict[str, type[BaseModel]] = {
    "lesson": Lesson, "diagnostic": DiagnosticItem, "scenario": SimScenario, "inbox": InboxItem,
}


@lru_cache(maxsize=1)
def competencies() -> list[dict]:
    return json.loads((CONTENT_DIR / "competencies.json").read_text("utf-8"))


@lru_cache(maxsize=1)
def simulator_slots() -> dict[str, list[str]]:
    return json.loads((CONTENT_DIR / "simulator.json").read_text("utf-8"))["slots"]


def load_files() -> list[tuple[str, dict]]:
    """Return (kind, data) pairs after validation. Raises on any invalid item."""
    out: list[tuple[str, dict]] = []
    for f in ("lessons_a.json", "lessons_b.json"):
        for item in json.loads((CONTENT_DIR / f).read_text("utf-8")):
            out.append(("lesson", Lesson.model_validate(item).model_dump(exclude_none=True)))
    for item in json.loads((CONTENT_DIR / "diagnostic.json").read_text("utf-8")):
        out.append(("diagnostic", DiagnosticItem.model_validate(item).model_dump(exclude_none=True)))
    sim = json.loads((CONTENT_DIR / "simulator.json").read_text("utf-8"))
    for item in sim["scenarios"]:
        SimScenario.model_validate(item)
        out.append(("scenario", item))
    for item in sim["inbox_bank"]:
        out.append(("inbox", InboxItem.model_validate(item).model_dump()))
    keys = [(k, d.get("key") or d.get("id")) for k, d in out]
    if len(keys) != len(set(keys)):
        raise ValueError("duplicate content keys")
    return out


def validate_item(kind: str, data: dict) -> dict:
    schema = SCHEMAS.get(kind)
    if schema is None:
        raise ValueError(f"unknown content kind {kind!r}")
    if kind == "scenario":
        schema.model_validate(data)
        return data
    return schema.model_validate(data).model_dump(exclude_none=True)


def seed(db: Session) -> int:
    """Insert missing items; never overwrite edited ones. Returns number inserted."""
    existing = {(k, key) for k, key in db.execute(select(ContentItem.kind, ContentItem.key))}
    n = 0
    for kind, data in load_files():
        key = data.get("key") or data["id"]
        if (kind, key) in existing:
            continue
        db.add(ContentItem(
            kind=kind, key=key, competency=data.get("competency"),
            difficulty=int(data.get("difficulty", 1)), data=data,
            translation_review={"kk": "pending_native_review", "ru": "pending_native_review"},
            published=True, version=1, updated_at=utcnow(),
        ))
        n += 1
    db.flush()
    return n


def items(db: Session, kind: str, *, published_only: bool = True) -> list[ContentItem]:
    q = select(ContentItem).where(ContentItem.kind == kind)
    if published_only:
        q = q.where(ContentItem.published.is_(True))
    return list(db.scalars(q.order_by(ContentItem.competency, ContentItem.difficulty, ContentItem.key)))


def get_item(db: Session, kind: str, key: str) -> ContentItem | None:
    return db.scalar(select(ContentItem).where(ContentItem.kind == kind, ContentItem.key == key,
                                               ContentItem.published.is_(True)))


# --------------------------------------------------------------------------- public (answer-free) views
def _strip_options(options: list[dict]) -> list[dict]:
    return [{"id": o["id"], "text": o["text"]} for o in options]


def public_question(data: dict) -> dict:
    out = {k: v for k, v in data.items() if k not in ("options", "explanation")}
    out["options"] = _strip_options(data["options"])
    return out


def public_lesson(data: dict) -> dict:
    """Lesson without answers, feedback or debrief: those are returned only after
    the learner commits to a decision (server-side grading)."""
    d = copy.deepcopy(data)
    d["decision"] = {"prompt": d["decision"]["prompt"], "options": _strip_options(d["decision"]["options"])}
    d.pop("debrief", None)
    d["transfer"] = public_question(d["transfer"])
    return d


def public_scenario(data: dict) -> dict:
    d = copy.deepcopy(data)
    mode = d["mode"]
    if mode == "spot_red_flag":
        d["segments"] = {lang: [s[0] for s in segs] for lang, segs in d["segments"].items()}
        d["flag_count"] = sum(1 for s in data["segments"]["en"] if s[1])
    elif mode == "decision":
        d["options"] = [{"id": o["id"], "text": o["text"]} for o in d["options"]]
    elif mode == "conversation":
        d.pop("answer_index", None)
    elif mode == "multi_stage":
        d["stages"] = [{"situation": s["situation"], "options": _strip_options(s["options"])} for s in d["stages"]]
    d.pop("debrief", None)
    return d


def correct_option(options: list[dict]) -> str:
    return next(o["id"] for o in options if o["correct"])


def pick(l10n: dict | None, lang: str) -> Any:
    if not isinstance(l10n, dict):
        return l10n
    return l10n.get(lang) or l10n.get("en")
