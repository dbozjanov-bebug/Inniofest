"""Generate docs/API_SPECIFICATION.md and docs/openapi.json from the running app's OpenAPI schema."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.main import create_app  # noqa: E402

spec = create_app("sqlite://", seed=False).openapi()
(ROOT / "docs" / "openapi.json").write_text(json.dumps(spec, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")

groups: dict[str, list[str]] = {}
for path, ops in sorted(spec["paths"].items()):
    for method, op in ops.items():
        tag = (op.get("tags") or ["other"])[0]
        summary = (op.get("summary") or "").strip()
        groups.setdefault(tag, []).append(f"| `{method.upper()}` | `{path}` | {summary} |")

n = sum(len(v) for v in groups.values())
out = [
    "# QORGAN API specification",
    "",
    f"Generated from the application's OpenAPI schema by `scripts/gen_api_spec.py` ({len(spec['paths'])} paths, {n} operations).",
    "The machine-readable schema is `docs/openapi.json`; a running API serves it at `/api/v1/openapi.json`; the interactive `/api/v1/docs` page exists only outside production.",
    "",
    "## Conventions",
    "",
    "- Base path `/api/v1`. JSON in and out, except image uploads (`multipart/form-data`).",
    "- Auth: server-side session in the `qorgan_session` cookie (httpOnly). State-changing requests from a",
    "  signed-in browser must send `X-CSRF-Token` equal to the `qorgan_csrf` cookie. Anonymous analysis needs neither.",
    "- Errors: `{\"detail\": \"<code>\"}` with a stable machine code (`rate_limited`, `forbidden`, `not_found`, ...).",
    "  Validation errors return 422 with field locations but never echo the submitted values.",
    "- Rate limits return 429 with `Retry-After`. Limits key on the user when signed in, otherwise on a keyed hash of the client IP.",
    "- `/admin/*` routes need a staff role; each checks a named permission (see `app/security.py` `PERMISSIONS`).",
    "- Analysis results: `verdict` is one of `DANGEROUS`, `SUSPICIOUS`, `INSUFFICIENT_INFORMATION`,",
    "  `NO_OBVIOUS_THREAT_INDICATORS`. `risk_index` (0-100) is a detector score, not a probability.",
    "",
]
for tag in sorted(groups):
    out += [f"## {tag}", "", "| Method | Path | Summary |", "|---|---|---|", *groups[tag], ""]
(ROOT / "docs" / "API_SPECIFICATION.md").write_text("\n".join(out), encoding="utf-8")
print(f"{len(spec['paths'])} paths, {n} operations")
