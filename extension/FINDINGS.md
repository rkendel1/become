# Can a FeltKit-native application become a browser extension? BECOME, measured

Recorded 2026-12-29 with FeltKit 0.6.13, FeltDB 0.27.0, Expo SDK 58, Playwright 1.63 Chromium (headless) and Node
26.15.1, on Linux.

## Verdict

**Yes for the application, no for FeltKit's extension tooling as it stands.** BECOME's own code runs unchanged in a
Chrome MV3 side panel:

- the React Native screens, through Expo's web target;
- the product logic in `shared/`;
- FeltDB's own file runtime, with the same journal, transactions, compaction and recovery as on the iPhone.

The full Simulator journey passes in Chromium, and so do the extension's lifecycle cases. 18 automated tests,
all real; no FeltDB, server or capability is mocked.

What it took is 745 lines of runtime adapters at one declared boundary, none in `native/`, `shared/` or `feltkit/`.
None of that came from FeltKit's existing extension target, which assumes a different kind of app.

Three things stand between this and a credible "FeltKit apps are portable to extensions" claim:

1. **The optional account does not work against FeltKit 0.6.13.** BECOME's server refuses every change from the
   extension: 403 "Cross-site request refused." A three-edit FeltKit change fixes it, and it is proven in tests. It is
   proposed here, not applied.
2. **FeltKit's `target:browser-extension` "verifies" a BECOME extension that contains no app.** It packaged the
   marketing page.
3. **FeltDB's browser runtime (IndexedDB) cannot keep BECOME's deletion guarantee**, so this experiment had to run the
   file runtime over IndexedDB instead.

## What was built

```
Chrome side panel (chrome-extension://aeehphodfokllflgciepbonnkknimkii/sidepanel.html)
 └─ extension/host/index.ts      take the folder (Web Lock), load files + secrets, then:
     └─ FeltKit's generated host.tsx (unchanged)
         └─ native/App.tsx (unchanged) → native/screens, native/lib, native/ui (unchanged)
             ├─ shared/store.ts, compose.ts, audio.ts, vault.ts (unchanged)
             └─ @feltdb/core file-db (FeltDB's own file runtime, unchanged)
                 └─ native/feltdb/fs.ts → shared/feltdb-fs.ts (unchanged)
                     └─ expo-file-system ──[boundary]──> extension/runtime/file-system.ts → IndexedDB
Service worker (extension/host/background.ts): side-panel button, reminders. No app state.
```

The bundle is 793 modules (1.8 MB of JavaScript, plus 13 MB of bundled background sounds). It is the same bundle
Metro makes for iOS, built for `platform: web`.

### The runtime boundary

The whole boundary is this table, from `host/metro.config.js`. It applies only to imports made by BECOME's own code
and FeltKit's generated host. Every substitution was driven by an observed failure or a documented absence in the
package; none is speculative.

| The phone's module | The extension's | Why (evidence) | Belongs in |
| --- | --- | --- | --- |
| `expo-file-system` | `runtime/file-system.ts`: an in-memory folder, written to IndexedDB in one strict-durability transaction by `flush()` | Expo's web build logs "expo-file-system is not supported on web" (`ExpoFileSystem.web.js`) | Runtime |
| `shared/feltdb-state.ts`, wrapped not replaced | `runtime/feltdb-state.ts`: the same `openState`, then it waits for `flush()` after commit, compact and erase | The phone's OS persists synchronously; a page must wait for IndexedDB | Runtime |
| `expo-secure-store` | `runtime/secure-store.ts`: `chrome.storage.local`, `TRUSTED_CONTEXTS` | Its web build exports `{}` | Runtime |
| `expo-audio` (recorder only) | `runtime/audio.ts`: WAV 16-bit/32 kHz via an AudioWorklet, written while recording. Players get `blob:` URLs for `file://` sources | The web recorder makes WebM (MediaRecorder); `shared/audio.ts` mixes WAV | Runtime |
| `expo-asset` | `runtime/asset.ts`: `downloadAsync` copies the bundled bytes into the cache folder | The studio reads the background sound as a file at any offset | Runtime |
| `expo-sharing` | `runtime/sharing.ts`: a download | No share sheet in an extension | Runtime |
| `expo-notifications` | `runtime/notifications.ts` + `background.ts`: `chrome.alarms` and `chrome.notifications`, rescheduled weekly in local time | iOS keeps the schedule on the phone; here Chrome does | Runtime |
| `@react-native-community/datetimepicker` | `runtime/time-picker.tsx`: `<input type="time">` | No web implementation | Runtime |
| `@react-navigation/bottom-tabs/unstable` | `runtime/tabs.tsx`: React Navigation's JavaScript tabs | Page error: "Native Bottom Tabs are not supported on this platform." | Runtime |
| `expo-symbols` | `runtime/symbols.tsx`: SF name → Material Symbol, for every symbol BECOME uses | On web it draws only `{ web: name }` and nothing for an SF name (`SymbolView.js`) | Runtime |
| `react-native` `Alert` | `runtime/alert.ts`: `window.confirm` / `window.alert` | react-native-web's `Alert.alert` is a no-op. BECOME confirms every deletion with it | Runtime |
| `react-native` `Linking.openSettings` | `runtime/linking.ts`: Chrome's site settings for the extension | The iOS Settings app does not exist | Runtime |

One detail cost a debugging round. Expo's web Babel preset rewrites `import { Alert } from "react-native"` to
`react-native-web/dist/exports/Alert` before Metro resolves anything. So the boundary names those two exports, not
`react-native` as a whole; a substitution of `react-native` silently never applied.

**Persistence model.** There is still exactly one database: FeltDB, with its journal and snapshot files. IndexedDB is
the disk under it, as `expo-file-system` is on the phone, not a second store. Every FeltDB commit resolves only after
its files are in IndexedDB, so "a screen shows a change only once it is committed" holds in the extension. Only one
page may hold the folder (a Web Lock). A second page shows "BECOME is open in another window" and writes nothing.

## Compatibility matrix

The classifications are the ones you asked for. "Verified" means a test or a command in this document, not a
reading of the code.

| Dependency or capability | Classification | Evidence |
| --- | --- | --- |
| `shared/` (model, store, compose, audio, vault, routines, legal) | Already browser-compatible | Imports nothing platform-specific; exercised by the journey (draft, measure, mix, encryption) |
| React Native screens (`native/screens`, `native/ui`) | Browser-compatible with configuration (Expo web, react-native-web) | Journey passes; screenshots in `evidence/` |
| FeltDB file runtime (`@feltdb/core/file-db`) | Requires an adapter (fs over IndexedDB, reusing `shared/feltdb-fs.ts`) | Journey, lifecycle (eight closes right after commits, browser restart), compaction test |
| FeltDB's Node imports (`fs`, `path`, `os`, `crypto`, `Buffer`, `process`) | Requires an adapter, already written for iOS (`native/feltdb/*`) and reused unchanged | Same babel config as iOS |
| FeltDB browser runtime (`IndexedDbJsDb`) | Available but unsuitable for BECOME | Its `changes` store keeps every written value, up to 10,000 entries (`indexeddb-db.js`); `journal.retainOperations` is refused in the browser (`db.js`). Deleted words would stay. Not used |
| `feltkit/` backend (functions, collections, auth hook) | Requires remote execution (by design) | Runs under `feltkit dev`; reached over HTTP |
| FeltKit native client (`createNativeClient`) | Browser-compatible with configuration (secure-store adapter) | Account tests |
| Account mutations from an extension origin | Blocked: fundamentally refused by FeltKit 0.6.13's origin rule; fixed by the proposed FeltKit change | `account.test.mjs` pins 403 as shipped, and passes the full flow with the proposal |
| AppPort | Not exercised by BECOME | `feltkit dev` reports "AppPort … (0 capabilities)"; no capability in `feltkit/` |
| Microphone | Browser-compatible with configuration (WAV recorder adapter) | Journey records, measures and mixes. A denial shows BECOME's own notice |
| Playback | Already browser-compatible (expo-audio web), plus the `file://` → `blob:` adapter | Journey: position advances. Stops when the panel closes (below) |
| Lock-screen / background audio | Fundamentally incompatible in a side panel without an offscreen document | Not built |
| Local notifications (routines) | Requires an adapter (`chrome.alarms`) | Lifecycle: the alarm fires with the worker stopped, a new worker shows it and reschedules it |
| Secure storage (Keychain) | Requires an adapter, with weaker guarantees | `chrome.storage.local`: a profile file, not hardware-backed |
| Share sheet | Requires an adapter (download) | Journey: "BECOME, my words.txt" with the words |
| Haptics, keep-awake, safe area, SVG, slider | Already browser-compatible (Expo web) | Rendered and used in the journey |
| Time picker, native tabs, SF Symbols, `Alert` | Requires an adapter | See the boundary table |
| Network, workers, dynamic module loading | Not exercised (no workers; a lazy `feltdb_wasm` chunk exists but never loaded: no CSP error in any run) | Page error lists are empty and asserted |
| Environment variables | Build-time only (`EXPO_PUBLIC_FELTKIT_URL`), as on iOS | `--instance` |

## Test commands and results

Results as recorded in this session.

```
$ npm test                                   # BECOME's own suite, Node
ℹ tests 28  ℹ pass 28  ℹ fail 0

$ npm run build:ios                          # the existing runtime, after all of this
✓ typecheck native screens  2.8s
✓ compile JavaScript (Hermes bytecode)  13.6s   (3.6 MB)
  (.feltkit/native unchanged against git)

$ npm run test:extension                     # build + 18 tests in Chromium, 56 s
✔ FeltKit 0.6.13: the server refuses the extension, plainly, and nothing on this browser changes
✔ with the proposed FeltKit change: the whole account works from the extension
✔ what the proposal trusts, exactly: this extension's ID, and nothing else that FeltKit 0.6.13 refuses
✔ an identity, in the person's own words
✔ a script drafted from those words (shared/compose.ts, unchanged)
✔ recorded in the extension's own WAV recorder, paused and resumed, kept
✔ mixed with a background sound and played
✔ the tabs, a reflection and a routine
✔ settings, exporting the words (the share sheet becomes a download), and the legal pages
✔ everything is still there after the page is closed and opened again
✔ erasing everything leaves none of the words in storage
✔ closed straight after each change, eight times: every change is there
✔ two pages of the extension at once: the second says so and changes nothing
✔ the service worker stopped: the app does not need it, and a reminder still arrives and is set for next week
✔ the browser restarted: everything is still there
# Chrome's IndexedDB files still holding the deleted name right after deletion: 1 of 7
✔ deleting an identity takes its words out of storage, not only off the screen
✔ the network gone: everything BECOME keeps works the same
✔ the microphone refused: a plain explanation, a way to change it, and the script is kept
ℹ tests 18  ℹ pass 18  ℹ fail 0
```

The suite was run four times in this session (the last three in a row, as above) with the same result.

## Cross-runtime comparison

iOS evidence here is limited to what runs on Linux: the typecheck and the Hermes bundle above. The iOS app was **not
run** in this session (no macOS or Simulator); its runtime evidence is the repository's Maestro journey and
`builds/ios/`, from an earlier commit. The rows compare the code paths and what was verified for each.

| | iOS (existing) | Extension (this experiment) |
| --- | --- | --- |
| Initialization | FeltKit host → `App` → `openStore()` on Documents | Same host and `App`; folder loaded from IndexedDB first; a second page is refused |
| UI | UIKit via React Native; native tabs; SF Symbols | Same screens through react-native-web; JavaScript tabs; Material Symbols |
| Actions and business logic | `shared/` | The same `shared/`, unchanged. Same drafts, same mix and level verdicts |
| Data operations | FeltDB file runtime, one transaction per change | The same, over IndexedDB; a commit resolves after IndexedDB's |
| Errors | `Alert`, notices | The same notices; `Alert` is the browser's dialog |
| Persistence and durability | Survives a kill; the last change can be lost on power loss (no `fsync` from JS) | Survives page close at any moment (tested 8×), worker stop and browser restart; strict durability per commit |
| Deletion | Compaction removes words from FeltDB's files | Same at FeltDB level (asserted). Chrome's LevelDB still had the bytes in 1 of 7 files right after (measured) |
| Authentication (account) | Key header; works | Refused by FeltKit 0.6.13 (403); works with the proposal |
| Capability invocation | None (AppPort unused) | None |
| Reminders | iOS local notifications | `chrome.alarms` + notifications. Tapping one opens the panel: written, **not tested** |
| Background playback | Continues when locked | Stops when the panel closes |

## Findings

1. **FeltKit's extension target assumes a different kind of app.** `feltkit target:browser-extension` builds the
   project's `index.html` with Vite as a React DOM client of a remote instance. For BECOME it reported "✓ Verified …
   compliant Manifest V3 extension", but it had packaged the marketing page (`index.html` has no module script). No
   app code was in it. A green build was not evidence; this is why this experiment does not use that target for the
   app. It does reuse the target's validator (`--check`) and stable identity (`identity.json`).

2. **The account is refused from the extension (FeltKit core).** Apps that authenticate with `auth.authenticate`
   must pass `checkSameOrigin` on every unsafe request (`server/index.js`, `identifyRequest`). Chrome sends
   `Origin: chrome-extension://<id>`; iOS sends none. Reproduced with curl: same request, no Origin → 200, extension
   Origin → 403. BECOME shows FeltKit's message, "Cross-site request refused.", and keeps no recovery code, so no
   orphaned account is left behind (tested). There is no configuration for it in 0.6.13 (`auth.session` has only
   `trustProxy`). The fix is proposed below.

3. **FeltDB's browser runtime cannot keep BECOME's privacy promise.** The IndexedDB runtime logs every value it
   writes, with no compaction and no `retainOperations`. Running FeltDB's file runtime over an IndexedDB-backed file
   layer kept the promise at FeltDB's level. Below that, Chrome's LevelDB compacts when it chooses, so deleted bytes
   can remain on disk for a while. On iOS, APFS gives a comparable, unmeasured caveat. Stated, not hidden.

4. **App text is iPhone-specific (application).** `shared/legal.ts` and some copy say "on your iPhone", "protected by
   iOS", "iCloud". In the extension these statements are false. Publishing the extension needs legal and copy changes
   that are yours to make. They were not made.

5. **Single-writer.** Two in-memory copies of the folder would overwrite each other, so one page holds it (Web Locks,
   released by Chrome when the page goes). The panel and a tab of BECOME cannot both be open.

6. **Not verified (environment).**
   - Chrome's microphone prompt inside a real side panel (automation used `--use-fake-ui-for-media-stream`; with
     prompts denied, BECOME's notice and "Open Settings" were verified).
   - The toolbar opening the side panel (`setPanelBehavior`; the page was driven as a tab).
   - Notification click → panel.
   - Firefox.
   - The physical microphone (the fake device's tone was correctly judged "too loud").

## Answers

1. **Is FeltKit runtime-independent?** The application model is: `shared/`, the screens and FeltDB's file runtime ran
   unchanged. FeltKit's *hosts* are not interchangeable. The extension host is "React DOM web client of an instance".
   The native host is "React Native, local-or-remote". A native-first, local-first app fits only the second.
2. **What is tied to Node?** In what BECOME uses: FeltDB's file runtime (`fs`, `path`, `os`, `crypto`, `Buffer`,
   `process`), already isolated for iOS by `native/feltdb/*` and reused here. The FeltKit server (`feltkit/`) is Node
   by design and stays remote. The FeltKit client is not tied to Node.
3. **Necessary or historical?** The file runtime's synchronous `fs` contract is a real design choice (journal
   semantics). Its four imports are thin and were adaptable twice, for iOS and now the browser. The origin rule is
   deliberate security, but its assumption that every non-same-origin caller is a website is historical.
4. **Can runtime dependencies be isolated without changing semantics?** Yes, demonstrated: one resolver table, zero
   changes to `native/`, `shared/` or `feltkit/`. The semantics that did change are platform facts (playback in the
   background, Keychain strength, single page), each listed above.
5. **Does FeltKit support a browser runtime cleanly?** For React DOM apps, yes: that is `target:browser-extension`.
   For React Native apps, no: there is no host for Expo web, and its target would ship the wrong frontend while
   reporting success.
6. **The smallest additive change:** trust the app's own extension IDs in `checkSameOrigin` for hook-authenticated
   requests (below). Second, make `target:browser-extension` refuse an `index.html` with no module entry.
7. **Would it benefit other runtimes?** The origin change benefits any extension client of a hook-authenticated FeltKit
   app, React DOM ones included. FeltKit's own bearer sessions are unaffected. For AppBoundry it is **unverified**:
   AppBoundry serves the artifact through `@appport/appboundry`, which is not in this checkout, so whether it applies
   the same rule is unknown.
8. **Firefox and other extension environments:**
   - The adapters use IndexedDB, Web Locks, AudioWorklet, `chrome.alarms`/`notifications`/`storage`, all available
     under `browser.*` in Firefox.
   - Differences: Firefox MV3 uses an event page (`background.scripts`), not a service worker, and `sidebar_action`,
     not `side_panel`. `storage.local.setAccessLevel` does not exist there.
   - Origins are `moz-extension://<random per-install UUID>`, so the proposed ID-based trust **cannot** identify a
     Firefox install; Firefox would need another proof (e.g. FeltKit's bearer session).
   - Safari: unexamined.

## Recommendation: minimal FeltKit changes (proposed, not applied)

**A. Trust the app's own extensions in the origin check (FeltKit server).**
- **Deficiency:** finding 2.
- **Change:** three edits in `extension/feltkit-proposal/apply.mjs`. When an `auth.authenticate` request carries
  `Origin: chrome-extension://<id>` and `<id>` is in `trustedExtensionIds(runtime)` (`auth.extensions` ∪
  `extension/identity.json`, the set provider sign-in already trusts), `checkSameOrigin` passes it.
- **Compatibility:** additive; apps with no trusted extension behave exactly as before. FeltKit's own cookie path is
  untouched (still refused from extensions, as its docs require).
- **Tests:** `account.test.mjs` "what the proposal trusts, exactly" — trusted ID 200; an untrusted ID, another site and
  `null` all 403; without the proposal everything with an Origin 403. In FeltKit itself, the matching unit test
  belongs beside `checkSameOrigin`'s.

**B. Make the extension target refuse a frontend it cannot find (FeltKit CLI).** A small validator change: when
`index.html` loads no module script, refuse "no app entry" instead of reporting success.

**Not recommended yet:** promoting `extension/runtime/` into FeltKit as an "Expo web extension host". It is general
(nothing in it is BECOME's logic), but one application is not enough evidence of the right shape. Revisit when a
second native-first FeltKit app needs it. The FeltDB browser runtime's retention gap (finding 3) belongs to FeltDB,
not FeltKit.
