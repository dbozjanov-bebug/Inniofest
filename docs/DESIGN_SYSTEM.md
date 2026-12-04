# QORGAN design system

The source of truth is `web/app/globals.css` (`@theme` tokens) and `web/components/`. This document
explains the choices; if the two disagree, the code wins and this file is out of date.

## Idea

QORGAN's job is to show *why* a message is a scam. The signature element is the **annotated message**:

- The user's own text is set like a document in a serif face.
- Each warning sign is highlighted in the original wording, like a marker on paper.
- Each highlight carries a number that matches the explanation beside it (or below it on a phone).

Everything else stays quiet, so attention goes to the evidence. There are no gradients, no glow and
no stock illustrations, and no testimonials or user counts.

## Colour

| Token | Hex | Used for |
|---|---|---|
| `ink` | `#14313a` | Text, primary buttons, the rail |
| `ink-soft` | `#3d5862` | Secondary text |
| `ink-faint` | `#576a70` | Metadata, counters |
| `paper` | `#edf1ef` | Page background |
| `felt` | `#fafbfa` | Sheets: message, cards, inputs |
| `line` | `#cdd8d4` | Borders, dividers |
| `mark` / `mark-soft` | `#f2c14e` / `#fbe7b2` | Evidence highlight and its numbered notes. Used for nothing else |
| `danger` / `-soft` | `#a52a21` / `#f6e1de` | Verdict: Dangerous |
| `caution` / `-soft` | `#8a5d0c` / `#f7ecd4` | Verdict: Suspicious |
| `clear` / `-soft` | `#2f6b5e` / `#dcebe6` | Verdict: No obvious threat indicators |
| `unknown` / `-soft` | `#5a6670` / `#e3e7ea` | Verdict: Insufficient information |
| `sky` | `#2e6f96` | Links and the keyboard focus ring |

**Verdicts are never colour-only.** Each verdict band also carries an icon shape, a written label and
a sentence about how sure the result is.

### Measured contrast (WCAG 2.1)

| Pair | Ratio |
|---|---|
| ink on paper / felt | 12.0 / 13.2 |
| ink-soft on paper / felt | 6.7 / 7.3 |
| ink-faint on paper / felt | 5.0 / 5.5 |
| sky on paper / felt | 4.8 / 5.3 |
| danger on danger-soft | 5.7 |
| caution on caution-soft | 4.9 |
| clear on clear-soft | 5.0 |
| unknown on unknown-soft | 4.7 |
| ink on mark / mark-soft | 8.2 / 11.2 |
| felt on ink (primary button) | 13.2 |

`ink-faint` was `#6b828a` until axe found it below 4.5:1 on every background (3.2–3.9). It was darkened
along the same hue.

## Type

- **Golos Text** for the interface: a sans with complete Cyrillic and Kazakh letters (ә ғ қ ң ө ұ ү һ і).
- **PT Serif** only for quoted evidence (the user's message, scenario texts), so evidence never looks like interface.
- Both are self-hosted through `@fontsource`, with no third-party font requests.

| Token | Size |
|---|---|
| `text-xs` | 13 px |
| `text-sm` | 15 px |
| `text-base` | 17 px (body) |
| `text-lg` | 20 px |
| `text-xl` | 24 px |
| `text-2xl` | 32 px |
| `text-3xl` | 44 px |

Body line height is 1.55. Running text is capped near 68 characters (`.prose-measure`). There are no
all-caps labels, because Kazakh and Russian words are long and capitals slow reading.

## Layout

- **Desktop:** a fixed left rail with the four primary destinations (Check, Academy, Simulator, Scam radar), then the
  secondary ones. Content is left-aligned in a single readable column. The result view puts the annotated
  message and its numbered reasons side by side.
- **Mobile:** a top bar with the language switch, and a bottom bar with the same four destinations plus "More".
  The reasons stack under the message.
- **Radii:** fields 6 px, sheets 12 px. Shadows are not used; sheets are separated by a 1 px `line` border.

## Components (`web/components`)

- `AnnotatedMessage`: highlight runs are computed on code points, so emoji and Kazakh letters are never split.
- `ResultView`, in this order:
  1. the verdict band;
  2. the annotated message and the "Why" list;
  3. pressure tactics;
  4. defanged links (`hxxp://…[.]top`, never clickable);
  5. "What to do now" with official contacts, each showing its source and check date;
  6. feedback;
  7. report.
- `ui.tsx`: `Page`, `Note`, `ErrorNote`, `Toggle` (`role="switch"`), `Meter` (`role="meter"`), `Segmented`.
- Admin views reuse the same tokens with denser tables. They are English-only, and the page says so.

## Writing

- Never say "safe". The best verdict is **"No obvious threat indicators"**, followed by the line "This does not
  prove the message is safe."
- The risk index is always labelled as a detector score, not a probability.
- Errors say what happened and what to do, in plain words, without apology.
- Buttons name the action ("Check message", "Send report", "Download my data").
- Examples use invented organisations (Dala Bank, Saryarqa Bank, Bazar24) and say so on screen.
- kk and ru copy is pending native-speaker review (tracked per item in the admin content view).

## Motion and accessibility

- There is no decorative motion. Transitions are short state changes (toggle, focus) and are disabled under
  `prefers-reduced-motion`.
- Keyboard focus is a 3 px `sky` outline on every control, text fields included. Fields used to show only a
  20%-opacity ring, which was replaced after testing.
- Touch targets are at least 44 px high. The page has a skip link, landmark regions, labelled forms and
  `aria-live` for results and errors.
- Checked automatically on 12 pages (desktop and Pixel 7), with no serious or critical axe violations for
  WCAG 2.1 A/AA and no horizontal overflow. See `web/e2e/a11y.spec.ts`.
