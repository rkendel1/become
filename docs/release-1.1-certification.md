# BECOME 1.1 — Production Readiness & Release Certification

Assessed 2026-12-30. Everything below was run or read, not taken from earlier summaries; where something could not
be run here it says so and is not counted as passed.

| | |
| --- | --- |
| **1.0 baseline** | `278ae9f` — the commit the submitted 1.0.0 builds were made from (`builds/ios/built-from.txt`). Mirror Mode (`18661a6`) came after it and is 1.1 work. |
| **Release candidate** | `48d7c6c` on `claude/tender-dirac-ac2lwm`: `6123d80` + the fixes in section E (`4da93dc`, `48d7c6c`) + the upgrade test (`41e194a`). Every result below that says "candidate" is from this one commit. |
| **Versions** | App `1.1.0`, build `10100`. `@feltdb/core 0.27.0`, `@feltdb/feltkit 0.6.13` — **the same as 1.0**, so FeltDB's storage format and FeltKit's runtime did not change between releases. |
| **Assessed on** | Linux, Node 26.15.1 (the declared engine) and 22.24.0, ONNX Runtime (Node) 1.24.3 = the phone's version, Playwright Chromium. Not available here: macOS, Xcode, Simulator, StoreKit, a real iPhone. |

**Recommendation: NOT READY — no known code blocker remains; device and store gates have not been passed.** See G.

---

## A. 1.1 change inventory

`git diff 278ae9f 48d7c6c`: 105+ files. Grouped by capability, from the code, not the commit messages.

| # | Capability | Implementation | Since | Ships in the iOS app? |
| --- | --- | --- | --- | --- |
| C1 | **Mirror Mode**: front camera, guided exercises, optional sound, pace | `shared/mirror.ts`, `native/screens/mirror.tsx`, kind `practice`, `expo-camera 58.0.14` | `18661a6` | Yes |
| C2 | **AI voice**: learn a voice on the phone, say scripts (Pocket TTS, ONNX) | `shared/speech.ts`, `shared/voice.ts`, `native/lib/voice.ts`, `native/screens/voice.tsx`, `scripts/voice-model.mjs`, `native/host/onnxruntime.cjs`, `onnxruntime-react-native 1.24.3`, kind `voice`, `Take.madeWith` | `a1691ae`, `5210181`, `7b8c669` | Yes |
| C3 | **Plans / subscriptions** (Free, Premium, Pro; 60 s free voice) | `shared/plans.ts`, `native/lib/plans.ts`, `native/screens/plans.tsx`, `expo-iap 6.8.0` | `a1691ae` | Yes |
| C4 | **Data model and Store**: two new kinds, deletion cascades, file ownership | `shared/model.ts`, `shared/store.ts` | `18661a6`, `a1691ae` | Yes |
| C5 | **Composer**: a new draft always differs, or says there is none | `shared/compose.ts` `redrafted` | `ed66b83` | Yes |
| C6 | **Legal text 1.1** (voice/biometric, camera, subscriptions) | `shared/legal.ts` → `public/*.html` | `fa8102d`, `18661a6`, `a1691ae` | Yes (and the website) |
| C7 | **Screen fixes**: share sheet, small iPhone, listen/script/studio | `native/screens/*` | `869286e`, `ce86600` … | Yes |
| C8 | **Privacy manifest** now conditional on a server | `native/host/app.config.js` | `a1691ae` | Yes |
| C9 | **Server: host-kept records and recordings, extension origin** | `feltkit/store.ts`, `feltkit/audio.ts`, `feltkit/app.ts` (roles, `files` service, `auth.trustedOrigins`) | `55faf67` … `49c0229` | **No** — the iOS release is built without a server (`docs/app-store.md`); used only by C10 |
| C10 | **Chrome extension / AppBoundry `.app`** (experiment) | `extension/` | `55faf67` … `49c0229` | **No** |
| C11 | **CI / E2E**: Simulator jobs split, small-iPhone and voice flows | `.github/workflows/ios.yml`, `e2e/` | several | n/a |

Backlog reconciliation: `docs/backlog.md` and `docs/app-store-1.1.md` name C1–C3 and C6 for 1.1. C9/C10 are not in
the 1.1 App Store scope; they are in `extension/CONVERGENCE.md`. Nothing found in the code is missing from this list.

## B. Production readiness matrix

✅ demonstrated here · ⚠️ partly · ❌ failed · ⏳ needs a device or Apple · — not applicable

| | Functional | Data integrity | Security | Reliability | Performance | Compatibility | Packaging | Operability | **Status** |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| C1 Mirror | ✅ unit (`mirror.test.ts`) · ⏳ camera | ✅ cascades, files swept | ✅ no image kept (code) | ✅ partial practice discarded on open | ⏳ | ✅ | ✅ bundle | ✅ | **PARTIALLY VERIFIED** |
| C2 AI voice | ✅ real model: learns, speaks, stops, releases | ✅ delete voice ± what it said; not in backup | ✅ no network; agreement kept | ✅ orphan model swept; ops serialized | ⏳ speed & memory on oldest iPhone | ✅ | ✅ weights SHA-256 pinned | ✅ | **PARTIALLY VERIFIED** |
| C3 Plans | ✅ entitlement logic (grace, upgrade, expiry) | — nothing stored | ✅ StoreKit-verified only; test override not in archive job | ⏳ | — | — | ✅ bundle | ⏳ | **IMPLEMENTED / UNVERIFIED** (StoreKit never seen working) |
| C4 Model/Store | ✅ | ✅ **1.0 data opened by 1.1, cross-process; in CI** | ✅ | ✅ crash-injection harness (1.0) | — | ✅ 1.0⇄1.1 backups | — | — | **VERIFIED** |
| C5 Composer | ✅ | — | — | — | — | ✅ | — | — | **VERIFIED** |
| C6 Legal | ✅ pages = source | — | ⚠️ live site early (F6) | — | — | — | ✅ | ⚠️ unreviewed (F7) | **PARTIALLY VERIFIED** |
| C7 Screens | ✅ Simulator journeys (CI, 5 jobs) | — | — | — | — | — | ✅ native typecheck | — | **VERIFIED on Simulator** (device: G) |
| C8 Manifest | ✅ empty without server | — | ✅ | — | — | — | ✅ | — | **VERIFIED** |
| C9 Server | ❌→✅ F1 fixed | ❌→✅ F2 fixed | ✅ isolation over HTTP · ❌→✅ F3 off by default | ✅ | ⚠️ 64 MB in 5 s where hosted | ⚠️ F4 | — | ✅ one switch, documented | **VERIFIED** for a default server; hosted mode **PARTIALLY VERIFIED** (not shipped) |
| C10 Extension | ✅ 17/17 in Chromium | ✅ close/restart/erase | ✅ origin refused on pinned FeltKit | ✅ SW stop, offline | — | ⚠️ F4 | — | — | **PARTIALLY VERIFIED** (not shipped) |

## C. Test and evidence report

All on the candidate `48d7c6c` unless noted.

| Run | Result |
| --- | --- |
| 1.0 baseline suite (`278ae9f`) | 28/28 pass |
| Candidate before fixes (`6123d80`), Node 22 and 26 | 49 tests: 48 pass, **1 fail** (F1), 0 skipped with the model and runtime |
| Merge parents `49c0229` / `ca23484` | 34/34 · 41 pass + 2 skipped — the failure is the merge's |
| **Candidate, clean `npm ci` in a fresh checkout, Node 26** | `npm ci` 0 vulnerabilities · `tsc` clean · voice weights verified · **55/55 pass, 0 skipped** (real Pocket TTS through ONNX Runtime 1.24.3) |
| **CI `test` job (new), GitHub, Node 26** | pass |
| `npm run build:ios` (generate, native dependencies, native typecheck, Hermes compile), Node 26 | pass · `1.1.0 (10100)` · 4.0 MB bundle |
| `npm run test:extension` (Chromium, temporary server) | 17 pass, 0 fail, 2 skipped by design (F4) |
| `npm run legal` | regenerated pages identical to `public/` |
| **Upgrade 1.0 → 1.1**, two processes: 1.0's own code (`278ae9f`) writes, 1.1's opens | every record, setting, text and favorite kept; 1.0 audio still owned (so the open-time sweep keeps it); 1.1 kinds added and survive restart. Kept as `tests/upgrade.test.ts` over data 1.0 wrote (`tests/fixtures/`), so CI runs it on every commit |
| **Backups across versions** | 1.1 merges a 1.0 backup; a 1.0 phone merges a 1.1 backup (5 docs; the new `practiceId` rides along unused) |
| **HTTP probe, real server, two self-made keys** | isolation holds; no key → 401; F2 and F3 reproduced. After the fixes, a default server answers every `store.*`/`audio.*` call 403 and gives no upload link, while accounts and backups work; with `BECOME_HOSTED_APP=1` the host keeps records and 64 MB recordings, and deleting the account leaves none |
| `extension/m0/build-app.mjs` (the real `.app`) | built; its backend has `HOSTED_APP = true` compiled in and its manifest grants `store.*`, `files.*` and the files service |

Reproduce: `npm ci && npm test` (add `npm run voice` and `ONNXRUNTIME_NODE=<path to onnxruntime-node@1.24.3>` for
the speech test); `npm run build:ios`; `npm run test:extension`.

Not run here (needs Apple hardware): the Simulator journeys, device archive, StoreKit, camera, speech speed and memory
on a phone, a real `expo-file-system` crash. CI covers the first two (section F); the rest are G's exit gates.

## D. Integration compatibility

| Consumer / dependency | What is used | Result |
| --- | --- | --- |
| FeltDB `@feltdb/core 0.27.0` | `FileJsDb` + `open` on the phone's file layer | Unchanged since 1.0; phone-layer and crash-injection tests pass; 1.0 files open in 1.1 |
| FeltKit `0.6.13` | server functions, test app, native host, build | Unchanged since 1.0; account/backup contract byte-identical to 1.0 (server, client, vault) |
| FeltKit `auth.trustedOrigins` | extension account | **Ignored by 0.6.13** (F4): typed locally in `feltkit/app.ts`; the extension's account works only on a newer FeltKit |
| AppBoundry `.app` / Chrome extension | `store.*`, `audio.*`, file links | 17/17 behavioural tests in Chromium after F1 fix |
| Deployed iOS 1.0 | — | 1.1 needs no server change: the iOS build has none |

No coupling was added: the fixes stay inside BECOME's own functions.

## E. Remediation report

| ID | Sev | Finding | Fix | Regression test | Status |
| --- | --- | --- | --- | --- | --- |
| **F1** | P1 | The merge `6123d80` broke the host store: it refused 1.1's `practice` and `voice`, so the Store could not open over the host (extension/`.app`). Both parents were green; **CI never ran `npm test`**. | `feltkit/store.ts`; CI `test` job (tsc + `npm test`, Node 26, also on `tests/**`) | `the host keeps every kind the phone's Store has` (loops over `KINDS`, so the two cannot drift again) | Fixed, `4da93dc` |
| **F2** | P1 | `account.remove` answered `deleted: true` and left the caller's host-kept records and recordings. | `feltkit/account.ts`, `forgetRecordings` in `feltkit/audio.ts` | `deleting the account also takes the records and recordings…` (and nobody else's; idempotent) | Fixed, `4da93dc`; re-probed over HTTP |
| **F3** | P1 for any deployed server · n/a for the iOS release | `store.*`/`audio.*` need no account and no quota: any self-made key got a 64 MB upload link and stored 64 MB in 5 s. 1.0 allowed ~720 KB per key. Rate limit is per key, and keys are free. | Owner chose: keep them off public servers. `HOSTED_APP` in `feltkit/app.ts`: off unless `BECOME_HOSTED_APP=1`; off, the role and the files service are exactly 1.0's. The `.app` build turns it on in its copy. | `tests/public-server.test.ts` (every store and audio call refused by default; account and backup unchanged) | Fixed, `48d7c6c`; re-probed over HTTP in both modes |
| F4 | P2 | `auth.trustedOrigins` has no effect on the pinned FeltKit 0.6.13. | Move the pin when the extension is pursued | existing extension tests switch on it | Open |
| F5 | P2 | No device archive existed from the candidate; `builds/ios/` holds 1.0.0 only (the last 1.1 archive is from `de02131`). | Candidate committed with `[archive]` | — | Fixed: CI archive from `48d7c6c` (unsigned; signing is gate 5) |
| F6 | P2 | The live website already serves the 1.1 privacy policy (byte-identical to `public/privacy.html`) while 1.0 is with Apple; `docs/app-store-1.1.md` says not before release. It over-describes 1.0 (AI voice, mirror, subscriptions). | Owner: redeploy 1.0's pages, or accept | — | Open |
| F7 | P2 | The new voice/biometric/subscription sections have not been reviewed by someone qualified (`docs/app-store-1.1.md`). | Owner | — | Open |
| F8 | P3 | The free 60 s of AI voice is a local setting: Delete everything or a reinstall resets it; the last paragraph may overrun it. | — | — | Accepted |
| F9 | P3 | Metro's transform cache in the temp folder is shared between two checkouts on one machine and can bundle the other checkout's file layer. CI's cache-hit path already uses `--reset-cache`. | — | — | Noted |
| F10 | P3 | `build:ios` rewrites `.feltkit/native/package-lock.json` (only npm's `libc` annotations; no version changes). | — | — | Noted |

**Operating rule from F3.** Never set `BECOME_HOSTED_APP=1` on a server strangers can reach. A host that needs it (an
AppBoundry `.app`, a private test server) is one where the operator controls who holds a key.

## F. Release candidate assessment

| | |
| --- | --- |
| Commit | `48d7c6cd9db257a586f84f9dd083c5f6f2b32dd8` |
| Clean install | `npm ci` from the lockfile, Node 26, outside the working copy: pass |
| JS/Hermes bundle | builds; app `1.1.0 (10100)` |
| Voice weights | 7 files, each pinned to a commit and SHA-256 (`scripts/voice-model.mjs`); verified |
| Release flags | `EXPO_PUBLIC_BECOME_TEST_PLANS` is set only on the CI `build` (Simulator) job, never the `archive` job |
| Server address | **must stay unset** for the 1.1 archive: the privacy policy, the App Store answers (Data Not Collected) and the manifest all assume no account |
| Migration | none needed: no FeltDB or format change; 1.0 data verified to open; downgrade is not possible on the App Store |
| CI on this commit | Run `52838436353`, all 8 jobs **pass**: `test` (tsc + `npm test`, Node 26), Simulator Release `build`, the five Simulator journeys (`journey`, `listing`, `mirror`, `details`, `voice`) and the device `archive`. The archive artifact says `built-from` `48d7c6c`, version `1.1.0 (10100)`; it is **unsigned** (`CODE_SIGNING_ALLOWED=NO`), its job sets no server address, and its bundle has no test-plans flag and no host (the one `localhost:3000` string is the `__DEV__`-only fallback in `native/lib/account.ts`, empty in Release). |

## G. Final recommendation

**NOT READY.**

The code is in good shape: every test passes on one commit, 1.0 data survives the upgrade, backups work in both
directions, the voice model runs for real, and the two defects found in shipping-adjacent code are fixed with tests.
No known defect blocks the iOS app.

It is not ready because the parts of 1.1 people pay for, and the parts that touch the camera and a voiceprint, have
never been seen working on the hardware they ship on. Absence of that evidence is not a pass. The exit gates, all
outside this environment:

1. ~~CI on `48d7c6c` green~~ **passed**: all 8 jobs, run `52838436353` (section F).
2. StoreKit sandbox on an iPhone: buy each plan, upgrade/downgrade, cancel, expire, restore after reinstall, refusal,
   Ask to Buy (`docs/app-store-1.1.md`). C3 is unverified until then.
3. On the oldest supported iPhone: the mirror's camera, AI voice speed and memory, and whether it sounds like the person.
4. Legal review of the new sections (F7), and the website's policy decision (F6).
5. Archive built **without** `EXPO_PUBLIC_FELTKIT_URL`, signed, and its version confirmed as `1.1.0 (10100)`.

With 2–5 done, the recommendation becomes READY FOR PRODUCTION for the iOS app. The server is fit for a public
deployment as it is by default (F3); the operating rule above must hold.
