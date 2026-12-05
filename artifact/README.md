# QORGAN as a Claude artifact

A self-contained, in-browser version of QORGAN: scanner (text, link, QR), call companion ("Мне звонят",
`#call`; `#call-unknown` opens it in quick mode for a call from an unknown number), Academy (lessons,
diagnostic, spaced reviews), simulator, scheme radar and help, in Kazakh, Russian and English.

## How it differs from the web app

- **No server.** The detection engine runs in the page (`engine.js`), a JavaScript port of
  `backend/app/detection`. Message text, links and images never leave the browser and are not stored.
- **Progress only.** Learning progress is saved to the viewer's private store
  (`data/users/<id>/progress`, capabilities `db` + `user`). If the store is unavailable, progress lasts
  for the open tab only, and the footer says so. Checks are never saved.
- **Not included:** OCR of screenshots, accounts, family features, reporting, admin.

## Files

| File | What it is |
| --- | --- |
| `index.html` | Page shell and styles |
| `app.js` | Router, scanner UI, call companion, Academy (BKT, reviews, XP, badges), simulator, radar, help |
| `engine.js` | Detection engine: rules, URL analysis, ML score, PII masking, QR classification |
| `data/engine.json` | Signals, regexes, texts and model weights exported from the backend |
| `data/intel.json` | Public threat entries and official contacts (source-cited or verified only) |
| `data/academy.json` | Competencies, lessons, diagnostic, simulator content, learning parameters |
| `data/ui.json` | Interface strings (web dictionary `dict.ts` + `dict2.ts` + `dict3.ts`, and `ui_extra.json`) |
| `vendor/jsQR.js` | jsQR 1.4.0, Apache-2.0 (see `vendor/jsQR.LICENSE.txt`) |

## Rebuild and verify

From the repository root:

```bash
python3 artifact/tools/export_data.py
```

```bash
node artifact/tools/build_ui.mjs
```

```bash
node artifact/tools/parity.mjs
```

`parity.mjs` runs the Python engine (through `parity_py.py`) and compares the JavaScript engine with the Python engine on 1,705 messages and URLs
(verdict, risk index, category, reasons, spans, URL signals, masked text). It must report 0 differences.
`build_ui.mjs` fails if `app.js` uses a string that is missing in any language.
