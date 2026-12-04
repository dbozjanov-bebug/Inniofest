"""Bayesian Knowledge Tracing (Corbett & Anderson, 1995) per user × competency.

Parameters are conservative defaults, not fitted values: there is no learner
data yet. They are documented in ARCHITECTURE.md and should be re-estimated
(EM / grid search on LearningAttempt rows) once enough data exists.
"""
from __future__ import annotations

from dataclasses import dataclass

MASTERY_THRESHOLD = 0.95
DEMASTERY_THRESHOLD = 0.80  # mastery is revoked if repeated review failures push p below this
REMEDIATION_AFTER_FAILURES = 2


@dataclass(frozen=True)
class BKTParams:
    p_init: float = 0.20
    p_transit: float = 0.15
    p_slip: float = 0.10
    p_guess: float = 0.25  # most items have 3-4 options


DEFAULT = BKTParams()


def posterior(p_known: float, correct: bool, params: BKTParams = DEFAULT) -> float:
    """P(L | observation) before the learning transition."""
    s, g = params.p_slip, params.p_guess
    if correct:
        num = p_known * (1 - s)
        den = num + (1 - p_known) * g
    else:
        num = p_known * s
        den = num + (1 - p_known) * (1 - g)
    return num / den if den > 0 else p_known


def update(p_known: float, correct: bool, *, learning: bool = True, params: BKTParams = DEFAULT) -> float:
    """Posterior followed by the learning transition.

    `learning=False` is used for the diagnostic: it measures, it does not teach,
    so no transition is applied.
    """
    p = posterior(p_known, correct, params)
    if learning:
        p = p + (1 - p) * params.p_transit
    return min(max(p, 0.001), 0.999)


def is_mastered(p_known: float, transfer_correct: int) -> bool:
    """Mastery requires high estimated knowledge AND at least one correct transfer item,
    so a learner cannot master a competency by repeating the same familiar question."""
    return p_known >= MASTERY_THRESHOLD and transfer_correct >= 1


def target_difficulty(p_known: float) -> int:
    """Adaptive difficulty: 1 = foundation, 2 = applied, 3 = advanced (simulator)."""
    if p_known < 0.5:
        return 1
    if p_known < 0.85:
        return 2
    return 3
