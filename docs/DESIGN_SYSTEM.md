# QORGAN design system

The source of truth is `web/app/globals.css` (`@theme` tokens) and `web/components/`. This document
explains the choices; if the two disagree, the code wins and this file is out of date.

## Idea

QORGAN's job is to show *why* a message is a scam. The signature element is the **annotated message**:

- The user's own text is shown as a document, separate from the interface.
- Each warning sign is highlighted in the original wording, like a marker on paper.
- Each highlight carries a number that matches the explanation beside it (or below it on a phone).

Everything else stays quiet, so attention goes to the evidence. There are no gradients, no glow and
no stock illustrations, and no testimonials or user counts.

## Colour (v2, 2026-12)

The palette follows the frontend specification: deep green brand, light neutral background, status colours.
Where a specification colour is too light for small text, it is used only as a **fill** (icons, bars, meters)
and a darker text variant of the same hue carries the words.

| Token | Hex | Used for |
|---|---|---|
| `brand` | `#123c38` | Primary buttons, active navigation, headings, dark panels |
| `brand-2` | `#1f665b` | Hover state of primary buttons, secondary icons |
| `accent` | `#36a98c` | Fills only: meters, bars, the logo gate. Never text (2.9:1 on white) |
| `accent-soft` | `#e3f3ee` | Icon tiles, selected options |
| `mint` | `#a8dccb` | Text and buttons on `brand` panels |
| `ink` | `#172321` | Body text |
| `ink-soft` | `#4f5f59` | Secondary text |
| `ink-faint` | `#5c6b66` | Metadata, counters |
| `paper` | `#f5f7f6` | Page background |
| `felt` | `#ffffff` | Cards, inputs |
| `line` | `#e3eae6` | Dividers, card borders |
| `line-strong` | `#7a8c85` | Form-control borders (3.5:1, meets the 3:1 rule for UI components) |
| `mark` / `mark-soft` | `#f2c14e` / `#fbe7b2` | Evidence highlight and its numbered notes |
| `danger` / `-fill` / `-soft` | `#b23a3a` / `#d94c4c` / `#fbe9e8` | Verdict: Dangerous |
| `caution` / `-fill` / `-soft` | `#8a5a12` / `#e4a23d` / `#fcf1dc` | Verdict: Suspicious |
| `clear` / `-fill` / `-soft` | `#1f7558` / `#278767` / `#e2f2ec` | Verdict: No obvious threat indicators |
| `unknown` / `-soft` | `#4f5f68` / `#e8ecee` | Verdict: Insufficient information |
| `sky` / `info-fill` | `#2f6c99` / `#4786b8` | Links and the focus ring / informational fills |

**Verdicts are never colour-only.** Each verdict band also carries an icon shape, a written label and
a sentence about how sure the result is.

### Measured contrast (WCAG 2.1)

| Pair | Ratio |
|---|---|
| ink on paper / white | 15.0 / 16.2 |
| ink-soft on paper / white | 6.3 / 6.7 |
| ink-faint on paper / white | 5.2 / 5.6 |
| brand on paper / white | 11.3 / 12.1 |
| sky on paper / white | 5.2 / 5.6 |
| danger on danger-soft | 5.0 |
| caution on caution-soft | 5.3 |
| clear on clear-soft | 4.8 |
| unknown on unknown-soft | 5.6 |
| white on brand / brand-2 | 12.1 / 6.8 |
| mint on brand (and brand on mint) | 8.0 |
| mark on brand | 7.2 |
| ink on mark | 9.6 |

axe (WCAG 2.1 A/AA) reports no serious or critical violations on the 16 pages in `web/e2e/a11y.spec.ts`,
on desktop and on a Pixel 7 viewport.

## Type

- **Inter** for the interface and body text.
- **Onest** for headings. The specification asked for Manrope, but Manrope has no ә ғ қ ң ұ, so Kazakh
  headings would fall back to another font mid-word. Onest covers the full Kazakh alphabet
  (checked with fontTools) and has a similar geometric character.
- Both are self-hosted through `@fontsource`, with no third-party font requests.

| Token | Size |
|---|---|
| `text-xs` | 13 px |
| `text-sm` | 15 px |
| `text-base` | 16 px (body) |
| `text-lg` | 19 px |
| `text-xl` | 23 px |
| `text-2xl` | 30 px |
| `text-3xl` | 40 px |
| `text-4xl` | 54 px (landing hero) |

Body line height is 1.6. Running text is capped near 68 characters (`.prose-measure`). There are no
all-caps labels, because Kazakh and Russian words are long and capitals slow reading.

## Layout

- **Routes:** the public site (`/`, `/login`, `/register`, `/forgot-password`, `/onboarding`) has a top header and
  footer. The product lives under `/app/*` with five primary sections: Overview, Scanner, Academy, Challenges, Radar.
  Old addresses (`/check`, `/academy`, `/leaderboard`, …) redirect permanently.
- **Desktop:** a 256 px left sidebar (primary sections, then History, Profile, Family; Settings, Help, language and
  account at the bottom) and a sticky header with notifications. Content is left-aligned.
- **Mobile:** a bottom bar (Home, Scanner, Academy, Challenges, Profile) and a right-side drawer for everything else.
  The scanner tabs become a 2×2 grid so nothing scrolls sideways.
- **Radii:** fields 10 px, sheets 16 px. Sheets have a 1 px `line` border and a very soft shadow.
- **States:** every data view has a skeleton loader, an error with "Try again", and an empty state that says what
  to do next. An offline banner appears when the browser goes offline; hosted demos show a data warning banner.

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
- `Check.tsx`: `ScannerPage` (title, tabs, workspace), `TextChecker` (paste, clear, counter, validation), `FileField`
  (drag and drop, type and size check before upload, preview).
- `Icon.tsx`: one stroke icon set, plus one icon per Academy competency.
- `ui.tsx`: `Page`, `Note`, `ErrorNote`, `Loading` (skeletons), `Empty`, `Stat`, `Toggle` (`role="switch"`), `Meter` (`role="meter"`), `Segmented`.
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
