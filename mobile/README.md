# QORGAN mobile

QORGAN on a phone only sees what the user **chooses to share** with it, plus (on iOS,
if the user turns it on) SMS from senders who are not in their contacts, and (on Android 10+,
if the user grants the call-screening role) the fact that a number that is not in their
contacts is calling. It cannot read WhatsApp, Telegram, iMessage or any inbox, and it requests
no SMS, call-log, contacts, phone-state, accessibility or notification-listener access.

## What is verified, and how

| Piece | Status | Evidence |
|---|---|---|
| PWA share target (web) | **Working** | `web/public/manifest.webmanifest` `share_target` → `/share`; checked in the browser |
| Android `:core` (share parsing, API client, copy, call companion logic) | **Tested** | 24 JUnit tests, including a live round trip against the real backend (`QORGAN_TEST_API`) and `CallCompanionTest` |
| Android call companion (`CallGuardService`, `CompanionActivity`) | **Type-checked; APK built in CI; not run on a device** | See `docs/CALL_COMPANION.md`. Behaviour during a real incoming call still needs a device test |
| Android `:app` (`ShareActivity`, manifest) | **Type-checked; debug APK built in CI; not run on a device** | `:appcheck` compiles the real source against Android 15 framework classes (Robolectric `android-all`) and tests the manifest permission policy; CI runs `:app:assembleDebug`. Nothing has run on a device or emulator |
| iOS on-device SMS filter rules | **Tested (reference)** | `ios/reference/` Python evaluator + 18 pytest cases on the same JSON rules the Swift code loads |
| iOS Swift (`QorganCore`, Share Extension, Message Filter, container app) | **Not built, not run** | No Swift toolchain was available. Swift tests mirror the reference tests and must be run on macOS |

## Android

```
mobile/android
├── core/       plain Kotlin/JVM: ShareParser, QorganClient (HttpURLConnection), Copy, CallCompanion
├── app/        Android app: ShareActivity (ACTION_SEND text/plain, image/png|jpeg|webp),
│               CallGuardService (call screening: allows every call, notifies for unknown numbers),
│               CompanionActivity (one question at a time during a call)
└── appcheck/   type-checks app/ without the SDK and checks the manifest requests nothing but
                INTERNET and POST_NOTIFICATIONS
```

```bash
cd mobile/android && ./gradlew :core:test
```

With a backend running locally, include the live test:

```bash
cd mobile/android && QORGAN_TEST_API=http://127.0.0.1:8000 ./gradlew :core:test
```

With the Android SDK installed (`ANDROID_HOME` or `local.properties`), `:app` replaces `:appcheck`:

```bash
cd mobile/android && ./gradlew :app:assembleDebug
```

A release build refuses to start without an HTTPS API address. There is no default production host:

```bash
cd mobile/android && ./gradlew :app:assembleRelease -PqorganApiUrl=https://YOUR-API-HOST
```

Privacy and security in the app:

- Requests are anonymous and always set `save_to_history=false`.
- `allowBackup=false`.
- Cleartext HTTP is allowed only in debug builds, and only to the emulator loopback.
- Shared images are read with an 8 MB cap and kept in memory only.

## iOS

```
mobile/ios
├── QorganCore/      Swift package: DeviceFilter, ShareParser, QorganClient, Copy (+ XCTest)
├── ShareExtension/  share-sheet extension (text, one link, one screenshot)
├── MessageFilter/   IdentityLookup SMS filter, on-device only
├── App/             container app with usage instructions
├── reference/       Python reference for the filter rules (the tested spec)
└── project.yml      XcodeGen spec
```

```bash
cd mobile/ios/QorganCore && swift test
```

```bash
cd mobile/ios && xcodegen generate
```

**Message filter design.** iOS calls the filter only for SMS/MMS from unknown senders, and only after
the user enables it in Settings. The filter:

- classifies on the device with `QorganCore/Sources/QorganCore/Resources/filter_rules.json`;
- has **no** `ILMessageFilterExtensionNetworkURL`, so message text is never sent to a server;
- either moves a message to Junk or leaves it alone. It never deletes anything.

**Filter quality.** These numbers are on development data only; the sealed test set was not used.

| Data | Junk recall (scams) | Legit sent to Junk |
|---|---|---|
| `ml/data/train.jsonl` (rules were tuned on this) | 449 / 835 = 0.538 | 0 / 389 |
| `ml/data/holdout.jsonl` (not used to tune the filter) | 8 / 59 = 0.136 | 0 / 52 |

The filter is deliberately conservative: zero legit messages to Junk is a hard test, and recall
is low. The holdout figure is the realistic expectation for new wording. Full checks go through the
share flow, which uses the server-side engine.
