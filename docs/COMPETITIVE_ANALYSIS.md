# QORGAN AI — Competitive Analysis

_Research date: 2026-12-04. Sources are listed per section. Claims about competitors are taken from their public documentation or press coverage; we have not independently benchmarked any competitor. No competitor branding, code, datasets or assets are used in QORGAN._

## 1. Summary

The global market has moved quickly: on-device scam detection is now built into Android's Google Messages, WhatsApp warns about screen sharing with unknown contacts, and security vendors (Bitdefender, Avast, Truecaller) offer AI "scam checkers" that accept pasted text, screenshots and links. **Detection alone is becoming a commodity.**

What none of the analysed products do well for Kazakhstan:

| Gap | Why it matters | QORGAN response |
|---|---|---|
| Kazakh-language and Kazakh–Russian code-switched understanding | Global products launch English-first; KZ scams mix `сіздің картаңыз` with `срочно` and Latin transliteration | Native kk/ru/mixed lexicons, script-aware normalization, transliteration views, per-language evaluation |
| Local scheme knowledge (eGov 1414 codes, fake NBK "safe account", OLX "получить оплату" links, fraudulent loans) | Explanations are generic ("this may be phishing") | Source-cited Kazakhstan threat records, category playbooks with locally sourced official contacts |
| Teaching the user | Verdict-only tools create dependency; the next scam in a new form succeeds | DETECT → EXPLAIN → PROTECT → TEACH → MEASURE → IMPROVE cycle, adaptive Academy with BKT and spaced repetition |
| Measurable outcomes | No vendor publishes learner competency gains | Per-competency mastery estimates, retention checks, monthly reassessment |
| Privacy posture for KZ law | Cloud LLM checkers send content abroad | No raw content stored by default, PII masking before any storage, no third-party LLM by default, KZ data residency in deployment design |

## 2. Product-by-product

### Google Messages — Scam Detection
- **What:** On-device AI flags suspicious conversation patterns in SMS/MMS/RCS from non-contacts; launched March 2025, English-first (US/UK/Canada); later expanded; secondary reporting (Oct 2026) describes an opt-in cloud (Gemini) mode.
- **Strengths:** Zero-effort, real-time, conversation-level (not single message), on-device privacy by default, report/block flow.
- **Limitations:** Android + Google Messages only; does not cover WhatsApp/Telegram content; language coverage for Kazakh unclear/not announced; verdict-oriented, little education.
- **Opportunity for QORGAN:** Complement, not compete: user-initiated cross-app checking (share from any app), Kazakh language, explanations and training.
- Sources: [Google blog — new AI-powered scam detection](https://blog.google/security/new-ai-powered-scam-detection-features/), [Google blog — staying one step ahead](https://blog.google/security/staying-one-step-ahead-strengthening-androids-lead-in-scam-protection/), [9to5Google, Oct 2026](https://9to5google.com/2026/10/14/google-messages-enhanced-protection-mode/), [BleepingComputer](https://www.bleepingcomputer.com/news/security/android-gets-ai-defenses-against-messaging-scams-fake-calls/amp/)

### WhatsApp (Meta) — scam warnings
- **What:** Warnings when a user tries to share their screen with an unknown contact during a video call (announced Oct 2025).
- **Strengths:** Intervenes at the exact moment of a high-risk action; huge reach.
- **Limitations:** Narrow (screen sharing), no general message analysis; closed platform — third parties cannot read WhatsApp inboxes.
- **Opportunity:** Teach the *mechanism* (remote-access/screen-share fraud) in the Academy; detect remote-access requests in shared text.
- Sources: [9to5Mac](https://9to5mac.com/2025/10/21/whatsapp-will-now-warn-scam-victims-against-screen-sharing-bank-details/), [Which?](https://www.which.co.uk/news/article/beware-whatsapp-screen-sharing-scams-ak3d32L0Zd5D), [Malwarebytes explainer](https://www.malwarebytes.com/cybersecurity/basics/whatsapp-screen-mirroring-fraud)

### Truecaller — Scam Checker / Scamfeed
- **What:** Web + Android checker for numbers, links and messages; follows shortened URLs and redirects to the final destination; community "Scamfeed".
- **Strengths:** Massive number-reputation database, redirect resolution, community intelligence.
- **Limitations:** Number reputation crowdsourcing can mislabel legitimate numbers; India-first rollout; screenshot upload listed as future.
- **Opportunity:** QORGAN community reports require moderation before anything becomes public; no public accusation from a single report.
- Sources: [TechCrunch, Sep 2026](https://techcrunch.com/2026/09/27/truecaller-takes-its-scam-intelligence-to-the-open-web-as-it-looks-beyond-caller-id/), [Business Standard — Scamfeed](https://business-standard.com/content/press-releases-ani/truecaller-introduces-scamfeed-a-user-powered-defence-against-scams-125042900793_1.html)

### Bitdefender Scamio
- **What:** Free AI chatbot; paste text, upload a screenshot, send a link or describe the situation; available via web and messaging platforms; Pro tier bundles more protection.
- **Strengths:** Conversational UX, multimodal input, multi-channel access.
- **Limitations:** Generic LLM explanations; content processed in vendor cloud; no learning progression.
- Sources: [Bitdefender Scamio](https://bitdefender.com/en-cz/consumer/scamio), [Bitdefender Scam Protection](https://www.bitdefender.com/en-us/consumer/scam-protection), [Tom's Guide review](https://tomsguide.com/features/i-review-security-software-for-a-living-and-i-just-found-a-new-way-to-stop-online-scams)

### Avast Scam Guardian
- **What:** Bundled into Avast Free Antivirus; background scanning of websites/emails/messages; Pro adds Email Guard, Deepfake Guard; assistant accepts images, text, URLs.
- **Strengths:** Always-on protection on desktop, deepfake audio/video analysis (Pro).
- **Limitations:** Tied to antivirus suite; paywalled advanced features; no local KZ knowledge.
- Sources: [Avast support](https://support.avast.com/en-be/article/4660), [TechRadar](https://www.techradar.com/pro/security/avast-launches-another-free-scam-protection-tool-but-this-one-is-powered-by-ai-heres-how-to-use-it)

### Apple — SMS/MMS message filtering (IdentityLookup)
- **What:** A Message Filter app extension can classify SMS/MMS **from unknown senders only**; never iMessage, never contacts; user must enable it in Settings; only one extension active; the extension cannot export message contents outside its container (network deferral to the developer's server is a controlled exception).
- **Opportunity / constraint:** QORGAN iOS can offer a filter for unknown-sender SMS using on-device rules, plus a Share Extension for user-initiated checks. We must not claim WhatsApp or iMessage coverage.
- Sources: [Apple — SMS and MMS message filtering](https://developer.apple.com/documentation/identitylookup/sms-and-mms-message-filtering), [Apple — creating a message filter extension](https://developer.apple.com/documentation/identitylookup/creating-a-message-filter-app-extension), [WWDC 2017 session 249](https://developer.apple.com/videos/play/wwdc2017/249)

### Kazakhstan: telecom and financial-sector anti-fraud
- **Kcell / Kazakhtelecom:** network-level anti-fraud (FRAUDCHASER system per Kazakhtelecom ITU submission), cooperation with Ministry of Internal Affairs on SIM-box takedowns (Kostanay region, 2026); joint bank + operator public statement that bank staff never ask for passwords/codes and never call from foreign numbers. Sources: [ITU160 — Kazakhstan](https://www.itu.int/160/vision/partner-insights/kazakhstan/), [bes.media](https://bes.media/news/kcell-pomog-viyavit-uzel-telefonnih-moshennikov-sim-box-izyat-v-kostanayskoy-oblasti-0e56bc/), [Joint statement (Nurbank)](https://nurbank.kz/en/bank/press-center/releases/1615-sovmestnoe-obraschenie-kazahstanskih-bankov-i-mobilnyh-operatorov/)
- **National Bank Anti-Fraud Centre:** connects 270+ participants (banks, regulators, law enforcement, telecoms); reported prevented fraudulent operations of 127 bn KZT as of 1 Sep 2026. Sources: [digitalbusiness.kz](https://digitalbusiness.kz/2026-09-14/moshenniki-pitalis-ukrast-127-mlrd-tenge-kto-v-kazakhstane-ostanovil-ih/amp/), [kapital.kz](https://kapital.kz/finance/155525/antifrod-centr-nacbanka-predotvratil-hisheniya-na-130-mlrd-tengge.html)
- **SaqBol:** our search did not find authoritative public information on a Kazakhstan anti-fraud project called SaqBol. **Status: not verified** — must be researched with primary sources before any comparison is published.
- **Implication:** network-level operators block calls, but do not explain or teach and cannot see messenger content. QORGAN positions as the **citizen-facing education and verification layer** that partners (operators, banks) can embed — not as a replacement for their network controls.

## 3. Positioning statement

> For people in Kazakhstan who receive suspicious messages across SMS, WhatsApp, Telegram and email, QORGAN AI is a digital-safety companion that checks content in Kazakh, Russian and mixed language, explains exactly which words and links are manipulative, recommends a safe action with verified official contacts, and trains the user to recognise the next variant themselves. Unlike verdict-only scam checkers, QORGAN measures and improves the user's own competence — while storing no message content by default.

## 4. Claims policy

- We do **not** claim to be first, most accurate or "AI-proof".
- Any comparative accuracy claim requires the common evaluation protocol in `BENCHMARK_REPORT.md` run against each system on the same holdout set. **Not done yet.**
