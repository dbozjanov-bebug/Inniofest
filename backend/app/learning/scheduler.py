"""Spaced-repetition scheduling per competency (SM-2-style adaptive interval).

Reviews are retrieval practice: the learner answers a question without seeing
the lesson first. The interval grows by `ease` after a correct review and
resets after a lapse; ease adapts to the learner's performance.
"""
from __future__ import annotations

import datetime as dt
from dataclasses import dataclass

MIN_EASE, MAX_EASE = 1.3, 2.8
MAX_INTERVAL_DAYS = 120.0


@dataclass
class ReviewState:
    interval_days: float
    ease: float


def first_schedule(now: dt.datetime) -> tuple[ReviewState, dt.datetime]:
    """Called when a competency is first practised in a lesson: first review next day."""
    st = ReviewState(1.0, 2.3)
    return st, now + dt.timedelta(days=st.interval_days)


def after_review(state: ReviewState, correct: bool, now: dt.datetime, response_ms: int | None = None) -> tuple[ReviewState, dt.datetime]:
    if correct:
        ease = state.ease + (0.1 if (response_ms is None or response_ms < 20000) else 0.0)
        interval = min(max(1.0, state.interval_days * state.ease), MAX_INTERVAL_DAYS)
    else:
        ease = state.ease - 0.2
        interval = 1.0
    ease = min(max(ease, MIN_EASE), MAX_EASE)
    new = ReviewState(round(interval, 2), round(ease, 2))
    return new, now + dt.timedelta(days=new.interval_days)


def is_due(next_review_at: dt.datetime | None, now: dt.datetime) -> bool:
    return next_review_at is not None and next_review_at <= now
