"""Statistical scam-likeness model: hashed character n-grams + logistic regression.

* Features are computed on the normalised `tr` and `lat` views, so the model sees Kazakh,
  Russian, romanised and obfuscated text in one folded space.
* Weights are stored as a compressed NumPy archive (no pickle → no code execution on load).
* The score is a model output, not a calibrated fraud probability; calibration is measured
  and reported in docs/BENCHMARK_REPORT.md.
"""
from __future__ import annotations

import json
import math
import re
import zlib
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

import numpy as np

from .textnorm import normalize

N_FEATURES = 2 ** 18
NGRAM_RANGE = (2, 5)
MODEL_DIR = Path(__file__).resolve().parent.parent / "ml_model"
DIGITS = re.compile(r"\d")
URLISH = re.compile(r"\S+\.\S{2,}/?\S*")


def _prep(view_text: str) -> str:
    t = URLISH.sub(" urltoken ", view_text)
    t = DIGITS.sub("0", t)
    return re.sub(r"\s+", " ", t).strip()


def featurize(text: str) -> dict[int, float]:
    nt = normalize(text)
    counts: dict[int, float] = {}
    for prefix, view in (("t", nt.tr.text), ("l", nt.lat.text)):
        for word in _prep(view).split(" "):
            w = f" {word} "
            for n in range(NGRAM_RANGE[0], NGRAM_RANGE[1] + 1):
                if len(w) < n:
                    break
                for i in range(len(w) - n + 1):
                    h = zlib.crc32(f"{prefix}{w[i:i + n]}".encode()) % N_FEATURES
                    counts[h] = counts.get(h, 0.0) + 1.0
    # sublinear tf + l2 normalisation
    for k, v in counts.items():
        counts[k] = 1.0 + math.log(v)
    norm = math.sqrt(sum(v * v for v in counts.values())) or 1.0
    return {k: v / norm for k, v in counts.items()}


@dataclass
class ModelInfo:
    version: str
    trained_on: str
    n_train: int
    notes: str


class ScamModel:
    def __init__(self, coef: np.ndarray, intercept: float, info: ModelInfo):
        self.coef = coef.astype(np.float32)
        self.intercept = float(intercept)
        self.info = info

    def score(self, text: str) -> float:
        feats = featurize(text)
        if not feats:
            return 0.5
        idx = np.fromiter(feats.keys(), dtype=np.int64)
        val = np.fromiter(feats.values(), dtype=np.float32)
        z = float(np.dot(self.coef[idx], val)) + self.intercept
        return 1.0 / (1.0 + math.exp(-max(-30.0, min(30.0, z))))

    @classmethod
    def load(cls, directory: Path = MODEL_DIR) -> "ScamModel | None":
        wpath, ipath = directory / "weights.npz", directory / "model.json"
        if not wpath.exists() or not ipath.exists():
            return None
        with np.load(wpath, allow_pickle=False) as data:
            coef = data["coef"]
            intercept = float(data["intercept"][0])
        meta = json.loads(ipath.read_text())
        info = ModelInfo(meta["version"], meta["trained_on"], meta["n_train"], meta.get("notes", ""))
        return cls(coef, intercept, info)

    def save(self, directory: Path = MODEL_DIR) -> None:
        directory.mkdir(parents=True, exist_ok=True)
        np.savez_compressed(directory / "weights.npz", coef=self.coef,
                            intercept=np.array([self.intercept], dtype=np.float64))
        (directory / "model.json").write_text(json.dumps(self.info.__dict__, indent=2))


@lru_cache(maxsize=1)
def get_model() -> ScamModel | None:
    return ScamModel.load()
