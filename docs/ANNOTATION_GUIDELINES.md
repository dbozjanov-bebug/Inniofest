# Annotation guidelines

These rules are for people who label samples in the admin **Dataset** tab. Labelled samples train and evaluate the detection engine, so a careless label does real damage. A wrong "legit" teaches the system to miss a scam. A wrong "scam" teaches it to frighten people about a genuine bank message.

## What you see and what you must not do

- You only ever see **masked** text: `[CARD]`, `[PHONE]`, `[IIN]`, `[EMAIL]`, `[IBAN]` and `[CODE]` stand in for what was removed. The server masks text before it stores it. Raw message content is never stored.
- **Never try to recover what was masked.** Don't call or message numbers, don't open links from a sample in your normal browser, and don't search for names that appear in a sample. To judge a link, read its domain as text.
- A sample is evidence about a **message pattern**. It is not evidence about a person or an organisation. Labels never create a public accusation (see the moderation rules in `THREAT_MODEL.md`).
- If a sample still contains personal data that the masker missed, an analyst presses **Reject sample**. If you are not an analyst, don't label the sample; tell an analyst its ID. Don't copy the text anywhere.

## Sources

| `source` | Where it comes from |
|---|---|
| `public_advisory` | Text paraphrased from a published warning by an official body (bank, regulator, police). The advisory URL is recorded in the threat entry, not in the sample. |
| `synthetic` | Written by the team to cover a known pattern. Mark obviously artificial wording as `unclear`. Don't "fix" it. |
| `report` | Masked text from a community report that a moderator approved for the dataset. |
| `feedback` | Masked text a user chose to share alongside feedback on an analysis. This is opt-in; without consent nothing reaches the dataset. |

## Labels

Choose the label from **the text alone**. Ignore what the detector said, and ignore where the sample came from.

### `scam`
Choose `scam` when the message tries to get money, credentials, codes, remote access or personal documents by deceiving the reader. Typical signs, and one sign is often enough when it is unambiguous:

- It asks you to tell, forward or type a code from an SMS. Banks and eGov never do this.
- It claims to be the "bank security service", the police or the NSB, and pushes you to move money to a "safe account".
- It sends you to a look-alike domain (for example `kaspi-bonus.top` or `egov-kz.site`) to "confirm" or "unblock" something.
- Prize, compensation or "social payment" messages that charge a fee or ask for card details first.
- A "relative" with a new number who urgently needs money and can't talk on the phone.
- Investment offers that promise guaranteed or very high returns, or a "personal manager" on Telegram or WhatsApp.
- It asks you to install an APK or a remote-access app (AnyDesk, RustDesk and similar).

### `legit`
Choose `legit` when the message is an ordinary genuine communication **and** it asks for nothing that a legitimate sender would never ask for. Common cases that are easy to get wrong:

- **An OTP SMS that says "never share this code"** is `legit`. A code being present is not suspicious. Asking you to *share* it is.
- **Marketing** (discounts, cashback, new products) that links to the sender's real domain and asks for no codes or card data is `legit`, even if it is pushy.
- **A family member asking for money from a known context**, with no new-number story and no urgency trick, is `legit`. If you can't tell, choose `unclear`.
- **Delivery notifications** from known couriers that link to the real domain are `legit`. The same text with a payment link on an unrelated domain is `scam`.

### `unclear`
Choose `unclear` when the masked text doesn't contain enough information to decide. Typical reasons:

- Masking removed the deciding detail, for example the link domain.
- The message is a fragment.
- It could be either, depending on who sent it.
- You don't read the language well enough. In that case it's better to leave the sample for someone who does.

`unclear` is an honest answer. Never guess to avoid it. Samples with an `unclear` label are never accepted automatically.

### Category (optional, API only)
The admin screen records only the label. The API (`POST /admin/dataset/{id}/annotate`) also takes an optional `category`; the analyst's `resolve` call takes a `final_category`. Only send a category with `scam`, and only use the detection engine's keys: `phishing`, `fake_banking`, `fake_government`, `delivery_scam`, `fake_employment`, `investment_fraud`, `account_takeover`, `otp_scam`, `tech_support`, `social_engineering`, `identity_impersonation`, `remote_access`, `fake_prize`, `marketplace_fraud`, `multi_stage`. If none fits, leave it out; don't invent keys.

## Language

Each sample's language is set when it is added (`kk`, `ru`, `en`, `mixed` for code-switching inside one message, which is common in Kazakhstan, or `unknown`). Kazakh written in Latin script is still `kk`. If you don't read the language, leave the sample to someone who does. If the recorded language is wrong, tell an analyst; a wrong language skews the per-language results.

## Process: blind double annotation

1. Every sample needs **two independent labels**. You can't see the other annotator's label, and the server rejects a second label from you on the same sample (`409 already_annotated`).
2. If both labels match and neither is `unclear`, the sample becomes **accepted** with that label.
3. Otherwise it becomes **disputed**. An analyst (`dataset:manage`) presses **Resolve as scam**, **Resolve as legit** or **Reject sample**. An analyst can also reject a sample at any stage before it is accepted. Closed samples refuse further labels (`409 sample_closed`). Every resolution is written to the audit log.
4. Agreement (pairs, Cohen's kappa, raw agreement and counts per status) is shown at the top of the **Dataset** tab. Only accepted samples appear in the export.

### Quality gate before a batch is used

- Don't use a batch for evaluation until **kappa ≥ 0.70** over at least **50 double-labelled pairs**. Below that, discuss the disputed samples, update these guidelines, and re-label a fresh batch. Never re-label the same samples until the numbers look better. This gate is a team rule: the server reports kappa but does not enforce it.
- Kappa includes `unclear` as a category, so a high `unclear` rate lowers it. That's intentional.

## Test-set hygiene

- The **sealed test set** (`ml/data/test_sealed.jsonl`) is **not** filled from this tool and must never be. Samples you annotate here can be used for training and development evaluation only.
- Don't paste dataset text into prompts, notes or tickets outside the admin tool.
- If a sample is a near-duplicate of a public advisory that is already in the sealed set, reject it, so the sealed set stays independent.
- `BENCHMARK_REPORT.md` explains why development-set results must never be reported as independent test performance.
