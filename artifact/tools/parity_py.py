"""Reference outputs from the Python engine for tools/parity.mjs (reads JSON lines on stdin)."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))
from app.detection.intel import match_threats  # noqa: E402
from app.detection.pipeline import PipelineOptions, analyze_single_url, analyze_text  # noqa: E402

I = json.loads((ROOT / "artifact/data/intel.json").read_text("utf-8"))


class Intel:  # same behaviour as app.intel_db.DbIntel on the seeded data
    def official_domains(self):
        return {d["domain"]: d for d in I["domains"]}

    def malicious_domains(self):
        return set()

    def related_threats(self, s, c, t):
        return match_threats(I["threats"], s, c, t)

    def contacts_for(self, cats):
        out = [c for c in I["contacts"] if c["category"] in cats]
        out.sort(key=lambda c: cats.index(c["category"]))
        return out


intel = Intel()
for line in sys.stdin:
    case = json.loads(line)
    opts = PipelineOptions(lang=case.get("lang", "ru"))
    r = analyze_single_url(case["text"], intel, opts) if case.get("mode") == "url" else analyze_text(case["text"], intel, opts)
    print(json.dumps(r, ensure_ascii=False, default=str))
