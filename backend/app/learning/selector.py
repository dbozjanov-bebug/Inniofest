"""Next-best-lesson selection and remediation.

Inputs are plain data so the policy is unit-testable without a database.
"""
from __future__ import annotations

from dataclasses import dataclass, field

from .bkt import REMEDIATION_AFTER_FAILURES, target_difficulty


@dataclass
class CompState:
    competency: str
    p_known: float = 0.2
    attempts: int = 0
    consecutive_failures: int = 0
    mastered: bool = False
    review_due: bool = False


@dataclass
class LessonRef:
    key: str
    competency: str
    difficulty: int
    order: int  # competency order, used as a stable tie-breaker


@dataclass
class Recommendation:
    lesson_key: str
    competency: str
    difficulty: int
    reason: str  # remediation|weakest|next_level|not_started|refresh
    score: float
    extra: dict = field(default_factory=dict)


def recommend(
    states: dict[str, CompState],
    lessons: list[LessonRef],
    completed: set[str],
    limit: int = 5,
) -> list[Recommendation]:
    """Rank lessons. Priority, highest first:

    1. remediation — ≥2 consecutive failures in a competency: return to its
       foundation lesson, even if already completed;
    2. lessons whose difficulty matches the learner's estimated level, weighted
       by how much is left to learn (1 − p_known);
    3. lessons already completed are only suggested as a refresh when nothing else remains.
    """
    recs: list[Recommendation] = []
    for les in lessons:
        st = states.get(les.competency) or CompState(les.competency)
        gap = 1.0 - st.p_known
        target = target_difficulty(st.p_known)
        done = les.key in completed
        if st.consecutive_failures >= REMEDIATION_AFTER_FAILURES and les.difficulty == 1:
            recs.append(Recommendation(les.key, les.competency, les.difficulty, "remediation", 10 + gap))
            continue
        if done:
            if not st.mastered:
                recs.append(Recommendation(les.key, les.competency, les.difficulty, "refresh", 0.1 * gap))
            continue
        if st.mastered:
            score = 0.05
            reason = "next_level"
        else:
            # penalise lessons above the learner's level; lessons below are fine but less useful
            mismatch = les.difficulty - min(target, 2)
            penalty = 0.6 * mismatch if mismatch > 0 else 0.25 * (-mismatch)
            score = 1.0 + gap - penalty
            reason = "not_started" if st.attempts == 0 else ("weakest" if gap > 0.5 else "next_level")
        recs.append(Recommendation(les.key, les.competency, les.difficulty, reason, round(score - les.order * 1e-3, 4)))
    recs.sort(key=lambda r: -r.score)
    return recs[:limit]
