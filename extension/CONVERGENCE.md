# One BECOME `.app`: a convergence plan for the two extension experiments

Written 2026-12-29. Updated the same day with the AppBoundry session's answers (its branch at `5d98bdf`).

**Goal.** One artifact, `manifest.json` + `module.wasm` + `assets/`, built from BECOME's source:

- `module.wasm` from `feltkit/`;
- `assets/` from the same React Native screens through Expo's web target.

The same artifact runs, with the same results, in:

- hosted AppBoundry (`appboundry run`);
- the AppBoundry runtime in a Chrome extension (`ArtifactHost` in `rkendel1/appboundry` `packages/appboundry-browser`).

The React Native web build stops being a second implementation and becomes the artifact's frontend build.

**Evidence labels.**
- **[verified]** executed and observed (where).
- **[code]** read in source, not executed.
- **[hypothesis]** not yet tested.

## 1. Where each path stands

| | Path A: BECOME's screens as an extension (`become`, `extension/`) | Path B: AppBoundry runtime in an extension (`appboundry` PR 260) |
| --- | --- | --- |
| What runs | `native/App.tsx` and `shared/`, via react-native-web; FeltDB's file runtime in the page over IndexedDB [verified, 18 Chromium tests] | `ArtifactHost`; artifacts' `module.wasm` in workers; frontends in sandboxed pages [verified, 7 Chromium tests] |
| BECOME's backend | On a separate FeltKit server, reached over HTTP; account works with FeltKit `auth.trustedOrigins` (main `62de3dd`) [verified] | From its `.app`, built **without** its `auth.authenticate` hook; same results as `appboundry run` [verified, by that session] |
| BECOME's UI | All screens, in an extension page with `chrome.*` access [verified] | Only its static marketing pages: the `.app` carries `dist/client`, which is the landing page [verified, by that session] |
| BECOME's local data | In the frontend: `shared/store.ts` over a FeltDB in the page [verified] | None: the artifact holds only accounts and backups |

Neither path is the target. A has the product but no artifact; B has the artifact but none of the product.

## 2. The decisive gap: where BECOME's data lives

**The fact that shapes the plan.**
- On the iPhone, and in path A, every identity, script, take and recording lives in a FeltDB **inside the frontend**
  (`native/lib/db.ts` opens it; `shared/store.ts` uses it through the `State` interface: `all`, `commit`, `compact`,
  `destroy`).
- The backend (`feltkit/`) holds only the optional encrypted backup.

**Why that cannot carry over into a `.app`.** An AppBoundry frontend runs in a sandboxed page with an opaque origin
(`appboundry-browser/src/frontend-frame.ts` header) [code]:
- no extension APIs;
- `connect-src 'none'`;
- `localStorage` and `sessionStorage` replaced by in-memory maps for the frame's lifetime.

So the frontend has no durable storage. IndexedDB is refused in that origin [verified by the AppBoundry session:
`appboundry` `test/e2e/extension.e2e.cjs`, "isolation" (origin "null", no `chrome.*`, `indexedDB.open` and `fetch`
refused)]. BECOME's local data can't stay in the frontend.

**Options:**

1. **Move the store's state behind the artifact (recommended).**
   - `shared/store.ts` already isolates persistence behind `State`.
   - Add BECOME's kinds as `feltkit/` collections, with four functions that implement `State`:
     - `store:all(collection)` (query);
     - `store:commit(operations)` (one transaction);
     - `store:compact`;
     - `store:erase`.
   - In the frontend, a `State` adapter calls them through `/api`.
   - Neither the `Store` nor any screen changes. The iPhone keeps its local file-runtime `State`. Each runtime gets a
     `State` adapter; there is still one model.
   - The host's FeltDB then holds the data, inside the host's authorization, contract and migrations.
2. **A frontend-storage capability from the host.** A new AppBoundry surface. Don't build it unless option 1 fails.
3. **Keep path A's design (FeltDB in the page).** Impossible in a sandboxed frontend.

**Consequences of option 1 to resolve, not assume:**

| # | Question | Why it matters | How to settle it |
| --- | --- | --- | --- |
| D1 | Does the host's FeltDB keep deleted words? **Yes, in the extension host** [code, confirmed by both sessions] | BECOME promises deleted words leave the disk (its test "compaction rewrites the files"). The extension host commits through `db.transaction` (`CollectionHost`). FeltDB 0.27's IndexedDB runtime writes every value on that path into its `changes` store and never prunes it (`indexeddb-db.js` around line 239). Only the single-mutation path prunes, and it keeps the last 10,000. Not yet measured on disk | A FeltDB change, which no artifact can make: compaction for the IndexedDB runtime, or no values kept in its change log. With its own test. Then BECOME's deletion test against `store:*` in both hosts. `appboundry run` (FeltDB's Node runtime, which compacts) is still to be checked |
| D2 | Where do recordings (WAV, megabytes each) live? | They are files beside FeltDB today, not records. The studio reads them at any offset while mixing | Find what the AppBoundry host offers for files (FeltKit's file-link contract is served by `web.ts`: `POST /api/files/<link>`) [code]. Measure a 45-minute take. Until settled, this is the largest unknown |
| D3 | Is the iPhone still local-first? | Option 1 changes only the `.app`'s `State` adapter; the iPhone keeps its own | The existing iOS suite and `npm test` stay unchanged and green |
| D4 | One writer | Path A needed a Web Lock because two pages each held a copy. With the host owning state, every page is a client of one store | A two-page test in the host |

## 3. The other gaps

| # | Gap | Evidence | Plan |
| --- | --- | --- | --- |
| G1 | **Frontend packaging.** The AppBoundry build copies `options.client` (normally `dist/client`, Vite) into `assets/` and hashes it (`feltkit packages/sdk/src/appboundry/build.ts` around line 1035) [code] | Expo's export is a classic `<script>` bundle; its one lazy chunk (`feltdb_wasm`) and its assets load by **absolute** paths (`/_expo/static/js/web/…`, `/assets/…`) [verified in `dist/extension`]. The frame rewrites the entry HTML's static `src`/`href` before the document is written [verified with Frame]. A script element created at run time is rewritten only by a `MutationObserver`, after insertion, when the browser has already started fetching it [code, the AppBoundry session]. **The lazy chunk would probably 404 first** [hypothesis] | Point the artifact build at the Expo export, then in M0 try, in order: (a) **an export with no lazy chunk.** It is FeltDB's WASM backend, which BECOME does not use, and once data moves behind the artifact (§2) the frontend no longer loads FeltDB at all. (b) Only if needed: intercepting `HTMLScriptElement.prototype.src`/`setAttribute` in the frame, small and offered by the AppBoundry session. Web fonts from a CDN are blocked (`connect-src 'none'`), as on `appboundry run` |
| G2 | **Identity.** FeltKit refuses `--target appboundry` for `auth.authenticate` (`build.ts:553`) [verified: `feltkit build --target appboundry` on BECOME exits 1] | Two different identities are mixed up today. The **local person** is already provided by the host (`local_<uuid>`, path B) and is all local data needs. The **backup account** (account key → remote instance) is a second, remote concern | For the `.app`, local data uses the host principal and no hook. Scope the remote backup **out** of the first acceptance, as an iOS build without a server address already does. Decide later: FeltKit identity hooks for the AppBoundry target, or BECOME backups on AppBoundry/AuthBoundry sessions. This is your call, recorded as a decision |
| G3 | **Phone capabilities inside a sandboxed frontend** | Path A used `chrome.*` and page APIs from a privileged extension page. A sandboxed frontend has none of them [code] | Each becomes a host capability, per path B §8's proposal: AppPort providers the extension hosts, granted per application. Inventory below |
| G4 | **Marketing pages as the frontend** | BECOME's `index.html` is the landing page, and `dist/client` is what the AppBoundry build packages today | The `.app`'s frontend is the app. The landing page stays the website (`vercel.json`) |

**Capabilities a sandboxed BECOME would need.** Untested inside the frame unless marked. The frame's sandbox tokens are
`allow-scripts allow-forms` [code]. Chrome forbids only `allow-same-origin` for a sandbox page, so adding
`allow-downloads` or `allow-modals` is a one-line manifest change [code, untested].

| Capability | Path A used | In a sandboxed frame |
| --- | --- | --- |
| Microphone | `getUserMedia` + AudioWorklet | The frame's `<iframe>` (`app.html`) has no `allow` attribute, and nothing delegates the permission [code]. Whether Chrome prompts an opaque-origin document inside an extension page is untested. Likely answer: capture on the privileged page, with the audio handed to the frontend, as a host capability. Worklet code from `blob:` is allowed by the sandbox CSP |
| Playback | `<audio>` with `blob:` | Allowed (`media-src blob:`); background play is a host question |
| Reminders | `chrome.alarms`, `chrome.notifications` in the service worker | Unavailable: a host capability (`browser.notifications.show` plus scheduling) |
| Recovery code (Keychain role) | `chrome.storage.local` | Unavailable; only needed with the account (G2) |
| Export ("share") | an `<a download>` | Blocked without `allow-downloads` [code]: either that token or a host capability (`browser.downloads.save`) |
| Confirm dialogs | `window.confirm` | Blocked without `allow-modals` [code]: that token, or an in-app dialog in the runtime adapter. BECOME confirms every deletion with it |

## 4. Milestones

Each milestone ends with a test, not a build.

**M0. Packaging spike** (days, no new architecture). Expected outcome, from the AppBoundry session's code reading:
the lazy chunk fails and FeltDB cannot open (no IndexedDB). Both are confirmations, not new risks.
- Put the existing Expo web export (from `extension/build.mjs`, step 3) into the `assets/` of BECOME's hookless
  backend artifact. Load it in path B's extension. Run the same artifact on `appboundry run`.
- **Exit:** the shell renders. If not, the exact refusal: a chunk that doesn't load, a font, a CSP violation.
- Expected, and itself evidence: BECOME's "could not open what it has saved" screen, because its FeltDB cannot open in
  the sandbox (§2).
- Settles G1, and whether IndexedDB exists in the frame.

### M0 results (2026-12-29)

Executed: `extension/m0/m0.e2e.cjs`, in headless Chromium. Both hosts were built from `rkendel1/appboundry` at
`5d98bdf` (the PR 260 branch).

**The artifact [verified].**
- `node extension/build.mjs --app-frontend` builds the same screens as a single bundle: 795 modules, 1.8 MB, no lazy
  chunk (`EXPO_NO_BUNDLE_SPLITTING=1`).
- `node extension/m0/build-app.mjs` passes that to FeltKit 0.6.13's own `buildAppBoundry` as the frontend.
- Result: `become.app`, 20 MB: 5 functions, 2 collections, 21 hashed frontend files, entry `index.html`.
- `appboundry run` verified it ("manifest, module.wasm, program section and 21 frontend files verified").
- Two deviations from `feltkit build --target appboundry`:
  - the client directory: FeltKit's CLI has no option for it;
  - the account-key hook removed (G2).

**On `appboundry run` [verified]:**
- The backend's functions work for a host-session user (`account:status`, `account:create`).
- The frontend renders over HTTP and the screens work: Home, the identity form, an identity saved, a drafted script.
- The icon font loads. Deleting asks first and deletes.

**In the extension [verified]:**
- The artifact installs ("BECOME 1.0.0 installed.").
- **As built at `5d98bdf`, nothing renders:** the bundle fails with `SyntaxError: Identifier 'location' has already
  been declared`.
  - The frame treats any `.js` asset whose first 4 KB contain the word `import` or `export` as an ES module, and
    prepends `const location = …` (`frontend-frame.ts` line 138).
  - BECOME's bundle is classic: `index.html` loads it without `type="module"`. The word comes from a string in Metro's
    runtime, `"[unknown optional import]"`.
  - With a three-line frame change, the screens render and work as on `appboundry run`. The change: a script the entry
    loads without `type="module"` is never given the prelude (`extension/m0/appboundry-frame-classic-scripts.patch`;
    applied only locally, not committed; owned by the AppBoundry branch).
  - Reverting it makes the test fail again: verified.
- **Icons are blank.** Expo loads the Material Symbols font through `FontFace` with an absolute `/assets/…` URL. The
  frame maps `fetch`, HTML attributes and `src` assignments to blobs, but not that, so the font 404s at the
  extension's own origin. A frame gap.
- **Confirmations are dead.** Chrome logs "Ignored call to 'confirm()'… the 'allow-modals' keyword is not set", so
  "Delete identity" does nothing.
- **Nothing persists.** After a reload, the identity is gone. That's the expected M0 behavior: the frame has no
  storage, and M1 moves the store behind the artifact.
- **The frontend's FeltKit client** (FeltKit's generated host, built without an instance) tries
  `http://localhost:3000/api/session`, and the sandbox blocks it (`connect-src 'none'`). The app opens offline, as
  designed. In a `.app`, that client must address the artifact's own `/api` instead: M1.

**What M0 settled:**
- G1 packaging works with Expo's single-bundle switch, plus one frame fix for classic scripts.
- The relative-chunk problem does not arise.
- Neither runtime needed a redesign.

**For the AppBoundry owner** (the frame):
1. Classic scripts (the patch).
2. `FontFace` and CSS `url()` to blobs.
3. `allow-modals` / `allow-downloads`, or host capabilities for them.

**For FeltKit:** a client-directory option for `--target appboundry`.

**M1. State behind the artifact.**
- Add `store:*` to `feltkit/`, and a `State` adapter over `/api` that the web build selects at the existing Metro
  boundary.
- **Exit:**
  - the journey steps that need no microphone (identity, draft, reflection, routine record, legal pages, erase) pass in
    the extension host **and** on `appboundry run`, with identical records;
  - `npm test` and the iOS bundle are unchanged.

### M1 results (2026-12-29)

**What changed.**
- `feltkit/store.ts`: one `records` collection (owner, collection, key, the record as JSON). Unique per owner,
  collection and key; indexed by owner and collection.
- Functions:
  - `store:all` (query);
  - `store:commit` (one transaction; only BECOME's collections; at most 2,000 operations);
  - `store:erase`.
- `store.*` is granted to `person`.
- In the `.app` build only (`extension/build.mjs --app-frontend`):
  - `shared/feltdb-state.ts` is swapped for `extension/runtime/app/artifact-state.ts`, the same `openState` signature
    over `/api`;
  - `expo-notifications` is swapped for an adapter that reports reminders as unavailable.
- FeltDB is no longer in the frontend bundle: 734 modules, 1.4 MB, down from 1.8 MB.
- Unchanged: `Store`, every screen, `native/` and `shared/`. The iPhone keeps its own FeltDB and doesn't call these
  functions.

**Evidence [verified].**
- **`npm test`: 31 of 31.** Three new tests (`tests/store-on-host.test.ts`):
  - the phone's `Store`, unchanged, over these functions: add, rewrite, setting, reopen, delete with contents, erase;
  - a commit is all or nothing, and only BECOME's collections can be written;
  - two people on one host never see or change each other's records, and nobody signed in is refused.
- **`extension/m1/m1.e2e.cjs`: 3 of 3**, against AppBoundry `5d98bdf` plus the M0 frame patch, applied locally:
  - **The extension:** the journey ran (identity with a trait, drafted script, reflection, privacy page). The records
    are kept by the host, and survive a page reload and a full browser restart on the same profile.
  - **`appboundry run`:** the same `.app` and the same journey, then Erase, after which every collection is empty.
  - **Equal results:** both hosts kept the same records, and with the clock fixed drafted the same 960-character
    script. Compared: 1 identity, 1 script, 0 versions, 1 reflection, the `focus` setting.
- `extension/m0/m0.e2e.cjs` 3 of 3; the extension suite 17 passing and 2 skipped (FeltKit 0.6.13); `npm run build:ios`
  passes.

**Not covered, or still open:**
- **Erase in the extension:** exercised once AppBoundry's frame-fixes branch enabled `confirm()` (see the next section).
- **Deletion on disk:** `store:erase` and deletes remove records. The host's FeltDB on IndexedDB still keeps their
  values (D1/M2). `store:compact` does nothing; it can't.
- **Reminders:** a routine is saved without one (an honest "not available").
- **Recordings:** takes and finished files are still in the frontend's in-memory folder (M3).
- **Sign-in on `appboundry run`:** the test's page sends the person's session as an `Authorization` header. A real
  browser sign-in there (AppBoundry or AuthBoundry sessions) wasn't exercised.
- **Who the person is:** in the extension, whoever installed it.

### The M0 frame gaps, after AppBoundry's fixes (2026-12-29)

The AppBoundry session fixed the three M0 frame gaps on `rkendel1/appboundry` branch `claude/browser-frame-fixes-1798512988`
(`485c478`, on PR 260; not merged). Run against it, with **no local patch** [verified]:

| Test | Result |
| --- | --- |
| `extension/m0/m0.e2e.cjs` | 3 of 3. Assertions updated: BECOME renders; `confirm()` reaches the person and "Delete identity" deletes |
| `extension/m1/m1.e2e.cjs` | 3 of 3, now including **Erase in the extension** (every collection empty afterwards) |

**The icon font, fixed after a second round** [verified]. expo-font writes `@font-face{src:url("/assets/…ttf")}` into
`<style id="expo-generated-fonts">` with `CSSStyleSheet.insertRule` (`expo-font/build/ExpoFontLoader.web.js`), which
`485c478` did not map, so the font 404'd. AppBoundry `e1ae856` (PR 261) maps `url(...)` in `insertRule`,
`replace`/`replaceSync`, text nodes added to a `<style>`, and a `<style>`'s `textContent`.

With BECOME's artifact on `e1ae856`:
- `document.fonts` shows `MaterialSymbols_400Regular loaded`, and the 404 is gone;
- the tab icons and the settings gear render;
- M0 3 of 3 (now asserting the font loads), M1 3 of 3.

Not covered there: a text node whose `.data` changes after it is in the `<style>`.

`extension/m0/appboundry-frame-classic-scripts.patch` is kept only as the record of what M0 needed.

**M2. Deletion and retention (D1): FeltDB work, known to be needed.**
- **Exit:** a FeltDB change: the IndexedDB runtime keeps no deleted values (compaction, or no values in its change
  log), with its own test in `flow_db`.
- Then BECOME's "deleted words are gone" test passes against `store:*` in both hosts.
- Until then, the extension host does not keep BECOME's deletion promise, and must not be described as keeping it.

### M2 results (2026-12-29)

**In FeltDB: done** (task FDB-0045, rkendel1/flow_db#538, merged as `ece1e4b` with all 30
checks passing; not yet released). This is the existing IndexedDB runtime, the one AppBoundry's browser host uses, gaining the contract the
memory and file runtimes already have. No new runtime and no new API:
- `journal.retainOperations` at open, and `db.compact({ retainOperations })`;
- changes older than the window are deleted with their values, inside each commit's own IndexedDB transaction;
- a durable floor; `OPERATIONS_PRUNED` below it; `revision()` monotonic; refused for a store with sync peers;
- transaction-id retention is still unimplemented in the browser, and `capabilities()` now says so.

Evidence [verified]:
- FeltDB's shared retention test runs unchanged on the browser runtime.
- New: with `retainOperations: 0`, a deleted or overwritten value is in **no** IndexedDB object store. 6 of the new
  tests failed before the change.
- All 11 core test files that run the browser runtime pass (174 tests).
- FeltDB's record and contract checks pass.

**Not yet in effect for BECOME.** Three steps remain, each in another repository:
1. **FeltKit: fixed** (rkendel1/feltkit#312, merged as `31c2939`; not yet released) [verified in
   FeltKit's tests]. The manifest now carries `state.history.retainOperations`, computed as FeltKit's server computes it.
   FeltKit's reference artifact host applies it: 1,010 writes against a 1,000 window trim history, while every record
   stays. AppBoundry's parser ignores unknown fields, so current hosts accept the artifact unchanged. What follows was
   the finding:
   **FeltKit: the artifact drops the app's history retention.** BECOME declares `history: { retainOperations: 1000 }`
   (`feltkit/app.ts`). Its `.app` manifest has no such field, and doesn't list it under `omitted` [verified on
   `dist/m0/become.app`]. So no AppBoundry host can apply what the app declared. The artifact should carry it, or at
   least say it was omitted.
2. **AppBoundry: its hosts must open FeltDB with that retention.** The browser host opens its store at
   `appboundry-browser/extension/src/app.ts:43` (`createFeltDB({ browser: true, namespace })`), with no `journal`.
   - `appboundry-host/src/backup.ts:75` lists collections with `exportOperations(0)`, which retention turns into
     `OPERATIONS_PRUNED`.
   - That needs `listCollections()` before retention can be enabled on `appboundry run`.
3. **A FeltDB release** with FDB-0045, and AppBoundry's `@feltdb/core` pin moved to it (it pins 0.27.0).

**Physical layer, outside FeltDB:** Chrome's IndexedDB (LevelDB) keeps removed entries in its files until it compacts
them (measured earlier: 1 of 7 files right after a deletion).

**M3. Recordings (D2).**
- **Exit:** a take is recorded (fake device), measured and mixed with a background sound through host-held files.
  Playback advances.

### M3 results, first pass (2026-12-29): recordings through functions work, and are too slow

**Built** (BECOME, this branch):
- **`feltkit/audio.ts`:** `audio:write`, `audio:read`, `audio:list` and `audio:remove`. A recording is kept in parts
  of at most 512 KB, through the files service (`services: { files: true }`). Each part is stored as the base64 text
  the frontend sends, so the guest never decodes audio. `person` gains `files.read`, `files.write` and
  `files.delete`.
- **`extension/runtime/app/artifact-state.ts`:**
  - when the store opens, the recordings the host keeps are loaded into the frontend's audio folder;
  - every change to that folder is sent before the next commit of records, so a take or recording is never committed
    ahead of its audio, and also shortly after it happens.

**Verified:**
- `npm test` 33 of 33. New: a 1.2 MB recording round-trips byte for byte in three parts, is listed, rewritten and
  removed whole; it is its owner's alone; names and sizes are checked.

**Measured on `appboundry run`** (AppBoundry `e1ae856`, one `audio:write`/`audio:read` per part size):

| Part | Write | Read |
| --- | --- | --- |
| 16 KB | 0.2 s | 0.1 s |
| 64 KB | 0.5 s | 0.4 s |
| 128 KB | 1.1 s | 1.0 s |
| 256 KB | 3.0 s | 2.5 s |
| 512 KB | stopped at the 5 s step limit | — |

About 100 KB/s through the guest, which runs JavaScript in a WASM sandbox with a time limit per step. A one-minute
take (3.8 MB) would take about 35 s to save, and a ten-minute mix about 6 minutes. **Not viable for recordings.**
`extension/m3/m3.e2e.cjs` (record, keep, mix, play, reload) fails at "Make recording" for this reason, and is kept as
M3's acceptance test.

**Also found [verified]:** `appboundry run` serves a frontend with `default-src 'self'` and no `media-src`, so
`blob:` audio is refused there ("Loading media from 'blob:…' violates … default-src 'self'"). The extension frame
allows `media-src blob:`. A one-directive fix, `media-src 'self' blob:`, is in
`extension/m3/appboundry-run-media-src.patch` (now AppBoundry `5ededa3`, second pass below).

**The design to keep: FeltKit's file-link contract**, in which "the host never carries the bytes":
- `files.uploadLink()` and `files.link()` are issued by a function; the bytes go directly between the browser and the
  host's object storage.
- FeltKit's server serves them, and `appboundry run` serves them with `--file-storage` (S3-compatible stores).
- **The extension host has no object storage**, and its frame can't reach the network.
- So the step that remains is AppBoundry's: an object store for its browser host (in the extension's IndexedDB,
  answering the same upload and download links through the frame's bridge). Then BECOME's frontend uses links instead
  of `audio:write`/`audio:read`.

### M3 results, second pass (2026-12-29): recordings through file links, with an object store in the browser host

**Built, in AppBoundry** (rkendel1/appboundry branch `claude/keen-rubin-25sonk`, stacked on #261; no PR yet):
- **`af06287`, the browser host's object store:**
  - `HostOptions.objectStore`: the host accepts an embedder's AppPort Services `FileObjectStore`, used as an
    operator's `--file-storage` grant is.
  - `IndexedDbObjectStore` (`appboundry-browser/src/object-store.ts`) keeps the bytes in IndexedDB on the
    extension's origin, one database per application, removed with it.
  - Its presigned URLs are `/api/objects/<token>`, served by `web.ts` through the frame's bridge, which now carries
    those bodies as bytes.
  - `enrollPerson` makes the extension's person the host's user, so a link they were issued resolves to them when
    redeemed. Found while testing: before, every redemption was refused, because the host could not resolve the
    person who issued the link.
- **`5ededa3`, `appboundry run`'s frontend policy:** it gains `media-src 'self' blob:` (the fix in
  `extension/m3/appboundry-run-media-src.patch`).

**Built, in BECOME:**
- **`feltkit/audio.ts`:** `uploadLink`, `attach` and `link`. A recording is one file, up to 64 MB;
  `services.files.maxBytes` is 64 MB.
- **Parts through functions stay as a fallback** for a host without file links: they are now 128 KB, inside the
  guest's 5-second step limit.
- **`artifact-state.ts`:** sends a recording through FeltKit's own client (`uploadFile`), and through parts only
  when `audio:uploadLink` answers UNAVAILABLE.
- **`native/screens/studio.tsx`:** keep-awake no longer throws on the web when the browser refused the wake lock.

**Verified:**
- **AppBoundry `test/object-store.test.ts`** (a real FeltKit artifact, a real ArtifactHost, FeltKit's client): 3/3,
  and all 3 fail with the store disconnected.
- **AppBoundry's own suites:** browser 14/14; extension e2e 8/8 in Chromium; host tests unchanged (the 2 failing
  files fail identically without the change).
- **BECOME:** `npm test` 34/34. `extension/m3/m3.e2e.cjs` 2/2:
  - **On `appboundry run` (no file storage, parts):** record, pause, resume, keep, mix with Shore, play. The host
    holds the take and the recording complete; after a reload the recording plays.
  - **In the extension:** a 5 MB recording takes 0.2 s up through a link into the object store, and 0.07 s back
    after reopening the application. Function calls carry none of it (through functions it was about 50 s). A
    recording no take refers to is deleted on opening, from the host's store too.
- **No regressions:** M0 3/3; M1 3/3; `npm run test:extension` 17 pass, 2 skipped as before; `build:ios` passes.

**Not proven:**
- **The microphone in the extension:** the frame has no microphone delegation (M4). Its recording is written
  through the frame's API as BECOME's frontend writes it, not recorded.
- **`appboundry run --file-storage` with BECOME:** not tested. No S3-compatible store is available here.
  AppBoundry's own S3 test covers the contract.
- **A link used as `<audio src>`:** not fetched through the frame's bridge. BECOME fetches and plays from a
  `blob:` URL.
- **FeltKit's client uses an upload target's URL as given.** A relative store URL works only for a frontend on the
  host's own origin, which is the case for every `.app` frontend.

**M4. Capabilities (G3).**
- **Exit:** each table row above is either working through a host capability, with a grant test, or listed as
  unsupported with the reason. Nothing is reported as working because its interface exists.

**M5. Account decision (G2).**
- You choose between FeltKit identity hooks for the AppBoundry target and BECOME on AppBoundry/AuthBoundry sessions;
  then implement and test.

## 5. The acceptance test

One `.app`, built by one command from BECOME's repository at one commit, passes:

1. **Same artifact, two hosts.** Identical `manifest.json` hash and `module.sha256` in the extension host and on
   `appboundry run`.
2. **The journey.** `e2e/journey.yaml`'s steps, through the frontend in the sandboxed frame: identity, draft, record
   (fake device), mix, play, reflection, routine, export, legal, erase. The same IDs as the Simulator journey and path
   A's `journey.test.mjs`.
3. **Equal results to the reference runs.** The same records, drafts, level verdicts and mix lengths as path A and as
   `appboundry run`, compared from data, not screenshots. The first draft is seeded by the clock
   (`native/screens/script.tsx`: `Date.now() % 997`, by design), so the comparison fixes the clock or the seed.
   Different drafts across hosts are otherwise expected (seen in M0).
4. **Lifecycle.**
   - offline start;
   - restart recovery (a page closed during a commit; a browser restart);
   - an update to a new artifact with state kept, and rollback;
   - removal deletes the data.
5. **Isolation.**
   - the frontend cannot reach extension storage, the network or another application's data (path B's isolation
     probe, extended to BECOME);
   - permissions refused without a grant.
6. **Deletion.** Erased words are absent from FeltDB's records in the host (M2).
7. **The other runtimes are unchanged.** `npm test` 28/28; the iOS bundle builds; path A's suite still passes until it
   is retired.

**Not counted as proven by this test:**
- the real side panel or toolbar;
- a physical microphone;
- background or lock-screen audio;
- notification interactions;
- Chrome Web Store review;
- Firefox and Safari;
- AuthBoundry sign-in;
- discovery from the portal.

Each needs its own evidence.

## 6. What not to do

- Don't change `ArtifactHost` or the asset model for Expo before M0 shows a concrete failure.
- Don't move `extension/runtime/` (path A's adapters) into FeltKit or AppBoundry. Most of it becomes host capabilities
  (G3) or disappears (FeltDB in the page, Web Locks).
- Don't make the iPhone depend on a backend for its local data. Option 1 is a `State` adapter per runtime, not a
  different application.
- Don't count path A's account result toward the `.app`. It ran against a separate FeltKit server, not an artifact.

## 7. Who owns what

| Work | Repository |
| --- | --- |
| `store:*` functions, the web `State` adapter, the frontend build into the artifact | `rkendel1/become` |
| Building with a non-Vite client; identity hooks for the AppBoundry target (if chosen, M5) | `rkendel1/feltkit` |
| Frame and host capabilities, grants, the extension host | `rkendel1/appboundry` |
| Retention of deleted values (D1, if needed) | FeltDB (`rkendel1/flow_db`) |

**Decisions that are yours:** M5 (the account model), and whether a D1 weakening is acceptable if FeltDB can't be
fixed promptly.
