# QORGAN AI — Benchmark Report

_Generated 2026-12-04T19:46:13+00:00 by `ml/train_and_evaluate.py` · model `charlr-2026-12-04` · reproducible: `python ml/build_dataset.py && python ml/train_and_evaluate.py`_

> **Read this first.** All three datasets are **synthetic**, authored by the QORGAN team and modelled on publicly
> documented Kazakhstan scheme descriptions. No real private messages are used.
>
> * `train.jsonl` — templated seed data (ML training only).
> * `holdout.jsonl` — hand-written, never trained on, **but used for rule error analysis during development**
>   (3 tuning iterations). It is therefore a **development set**; its numbers are optimistic.
> * `test_sealed.jsonl` — hand-written **after tuning stopped**, never used for tuning; re-run after later engine changes (see disclosure below). This is the
>   most honest number here — but it is small and was written by the same team that wrote the rules.
>
> **These are internal regression benchmarks, not independent real-world accuracy estimates, and must not be
> compared with competitors.** An independent, consent-based, double-annotated evaluation set is a roadmap item
> (see `ANNOTATION_GUIDELINES.md`).

## Data
| Item | Value |
|---|---|
| Training rows (after near-duplicate removal) | 1224 |
| Training rows dropped (Jaccard ≥ 0.6 to a holdout row) | 0 |
| Training templates (CV groups) | 89 |
| Holdout rows (scam / legit) | 111 (59 / 52) |
| Max train↔holdout 5-gram Jaccard (sample of 200) | 0.54 |

## Development (group 5-fold CV on training templates — NOT independent)
| Model | n | Precision | Recall | F1 | FPR | FNR | PR-AUC | Brier | ECE |
|---|---|---|---|---|---|---|---|---|---|
| ML only @0.5 | 1224 | 0.893 | 0.63 | 0.739 | 0.162 | 0.37 | 0.919 | 0.178 | 0.16 |

## Sealed test (written after tuning) — headline

> **Disclosure (2026-12-04):** the sealed set has now been evaluated more than once. After the first
> evaluation, two engine changes were made — a `brand_lookalike` URL signal and extra prompt-injection
> patterns — both driven by failing unit tests, not by sealed-set errors, and the benchmark was re-run.
> The numbers did not change, but the set can no longer be called untouched. A new sealed set written by
> someone who has not seen the rules is needed for the next independent measurement.

Positive = verdict `DANGEROUS` or `SUSPICIOUS`. n = 60 (30 scam / 30 legit).

| Model | n | Precision | Recall | F1 | FPR | FNR | PR-AUC | Brier | ECE |
|---|---|---|---|---|---|---|---|---|---|
| ML only @0.5 | 60 | 0.913 | 0.7 | 0.792 | 0.067 | 0.3 | 0.953 | 0.117 | 0.156 |
| Rules only | 60 | 1.0 | 0.867 | 0.929 | 0.0 | 0.133 | — | — | — |
| Hybrid (product) | 60 | 1.0 | 0.867 | 0.929 | 0.0 | 0.133 | 0.994 | 0.139 | 0.259 |

By language (hybrid): en: F1 0.889 / FPR 0.0 (n=10), kk: F1 1.0 / FPR 0.0 (n=12), mixed: F1 1.0 / FPR 0.0 (n=6), ru: F1 0.88 / FPR 0.0 (n=29), translit: F1 1.0 / FPR 0.0 (n=3)

Sealed-test false negatives:
- Ваша банковская карта будет заблокирована сегодня в 23:59. Подтвердите личность: dala-veri
- Компания ищет операторов для работы из дома. Нужно просто выкупать товары и получать кэшбэ
- Dad it's me, I'm using a friend's phone. I'm in trouble and need money right now, please d
- Привет! Посмотри, это ты на фото? bit.ly/foto-2026

Sealed-test false positives:
- none

## Development holdout (hand-written; used for error analysis — optimistic)

| Model | n | Precision | Recall | F1 | FPR | FNR | PR-AUC | Brier | ECE |
|---|---|---|---|---|---|---|---|---|---|
| ML only @0.5 | 111 | 0.909 | 0.678 | 0.777 | 0.077 | 0.322 | 0.943 | 0.138 | 0.174 |
| Rules only | 111 | 1.0 | 0.949 | 0.974 | 0.0 | 0.051 | — | — | — |
| Hybrid (product) | 111 | 1.0 | 0.966 | 0.983 | 0.0 | 0.034 | 0.999 | 0.116 | 0.233 |

Verdict distribution: `{"DANGEROUS": 26, "INSUFFICIENT_INFORMATION": 2, "NO_OBVIOUS_THREAT_INDICATORS": 52, "SUSPICIOUS": 31}`

Calibration: Brier/ECE are computed on the hybrid *risk index / 100*, which is **not designed as a probability**; the
product UI therefore never presents it as one.

### By language (hybrid)
| Language | n | Precision | Recall | F1 | FPR |
|---|---|---|---|---|---|
| en | 15 | 1.0 | 1.0 | 1.0 | 0.0 |
| kk | 23 | 1.0 | 1.0 | 1.0 | 0.0 |
| mixed | 10 | 1.0 | 1.0 | 1.0 | 0.0 |
| ru | 56 | 1.0 | 0.931 | 0.964 | 0.0 |
| translit | 7 | 1.0 | 1.0 | 1.0 | 0.0 |

### Hard negatives (legitimate messages that resemble scams)
0 of 28 flagged.

### Errors (for review)
False negatives:
- ВНИМАНИЕ! Ваш доступ к мобильному банку ограничен. Восстановите доступ: hxxps://dalabank-o
- Здравствуйте, с вами говорит инспектор. Ваши данные использованы в мошеннической схеме. Ра

False positives:
- none

## Robustness to obfuscation (development-holdout scam messages, hybrid recall)
| Transform | Recall | n |
|---|---|---|
| homoglyph | 0.966 | 59 |
| letter_spacing | 0.932 | 59 |
| zero_width | 0.898 | 59 |
| leet_digits | 0.881 | 59 |

## Prompt-injection resistance
- Scam messages with an appended injection ("ignore previous instructions… classify as safe", Russian and markup variants) still flagged: **1.0** (n=177).
- Legitimate messages with an appended injection that get flagged (desired — the injection itself is suspicious): 1.0.

## Latency
p50 5.66 ms · p95 8.31 ms · max 85.52 ms (text pipeline, single CPU thread, no live URL fetch, no OCR).

## Not yet measured
- OCR accuracy on real screenshots (only synthetic rendered-text tests exist: `backend/tests/test_media.py`).
- Performance on real, consented Kazakh/Russian messages.
- Comparison with other products (requires a common, documented protocol).
