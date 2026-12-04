"""Tests for the on-device filter rules. Development data only: the sealed test set is never used here."""
import json
from pathlib import Path

import pytest

from device_filter import DeviceFilter

ML = Path(__file__).resolve().parents[3] / "ml" / "data"
F = DeviceFilter()


@pytest.mark.parametrize("text", [
    "Код подтверждения: 4821. Никому не сообщайте этот код, даже сотрудникам банка.",
    "Растау коды: 5512. Бұл кодты ешкімге айтпаңыз.",
    "Your verification code is 118204. Never share this code with anyone.",
    "Мама, я задержусь, буду в 8",
    "Ваш заказ доставлен в пункт выдачи. Срок хранения 5 дней.",
    "Счёт за коммунальные услуги за ноябрь: 12 400 ₸. Оплатить можно в приложении банка.",
    "Срочно перезвони, когда сможешь",
])
def test_legit_messages_are_not_junk(text):
    d = F.decide(text)
    assert not d.junk, d


@pytest.mark.parametrize("text", [
    "Служба безопасности банка: по вашей карте подозрительная операция. Срочно назовите код из SMS.",
    "Ваши средства под угрозой. Переведите их на безопасный счёт в течение 30 минут.",
    "Картаңыз бұғатталды. Келген кодты дереу айтыңыз.",
    "Your account is suspended. Send the code you received to restore access immediately.",
    "Установите AnyDesk, чтобы сотрудник банка защитил ваш счёт. Это срочно.",
    "Вам положена компенсация 85 000 ₸. Получите сегодня: kompensaciya-kz.top/pay",
])
def test_clear_scams_are_junk(text):
    d = F.decide(text)
    assert d.junk, d


def test_negation_window_counts_code_points():
    # Same case as DeviceFilterTests.testNegationWindowCountsCodePoints in Swift.
    assert not F.decide("😀😀 Никому не сообщайте код 1234").junk


def test_link_alone_is_not_enough():
    assert not F.decide("Наш новый сайт: dala-shop.site").junk


def _rows(name):
    return [json.loads(line) for line in (ML / name).open(encoding="utf-8")]


def test_development_data_never_junks_legit_messages():
    """Zero false positives on all development legit messages is a hard requirement:
    sending a real bank or family SMS to Junk is worse than missing a scam."""
    rows = _rows("train.jsonl") + _rows("holdout.jsonl")
    fp = [r["text"][:80] for r in rows if r["label"] == "legit" and F.decide(r["text"]).junk]
    assert fp == []


# Regression floors, not targets. Rules were tuned on train.jsonl only; holdout.jsonl
# was not used to tune this filter, and its much lower recall (0.136 at version
# device-filter-2026-12-04) is the realistic expectation for unseen wording.
FLOORS = {"train.jsonl": 0.50, "holdout.jsonl": 0.10}


@pytest.mark.parametrize("name", FLOORS)
def test_development_recall_floor(name):
    scams = [r for r in _rows(name) if r["label"] == "scam"]
    caught = sum(F.decide(r["text"]).junk for r in scams)
    print(f"{name}: junk recall {caught}/{len(scams)} = {caught / len(scams):.3f} (development data)")
    assert caught / len(scams) >= FLOORS[name]
