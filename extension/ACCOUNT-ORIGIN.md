# The account from the extension: root cause, the FeltKit change, and its evidence

Recorded 2026-12-29.

- **The FeltKit change:** `rkendel1/feltkit` commit `a490340` on branch `claude/keen-rubin-25sonk`, built on Release
  0.6.15. It adds `auth.trustedOrigins`. Merged to FeltKit `main` as `62de3dd` (PR 311); not yet in a release.
- **BECOME:** `feltkit/app.ts` names its extension there. This replaces the throwaway "trust the extension ID"
  proposal of the first experiment, which is deleted.

## Root cause

**Symptom.** From the extension, every account change (`account:create`, `backup:save`, `account:remove`) is answered
with `403 FORBIDDEN`, `hint: "CSRF"`, "Cross-site request refused." The same request from the iPhone app succeeds.

**The request path (FeltKit `packages/sdk/src/server/index.ts`, `identifyRequest`):**

1. **A bearer token (`Authorization: Bearer`).** FeltKit's own session. No origin check, because a bearer token is not
   an ambient credential. BECOME sends none.
2. **A FeltKit browser-session cookie (`fkb_…`).** `checkCookieRequest`: the same-origin rule, plus the session-bound
   `X-FeltKit-CSRF` HMAC on unsafe methods. BECOME has none.
3. **The app's `auth.authenticate` hook.** BECOME's path. Before the hook runs, on anything but `GET`, `HEAD` or
   `OPTIONS`: `checkSameOrigin(request, auth.session)`.

**What `checkSameOrigin` examines (`session-http.ts`).**
- Only the `Origin` header.
- Absent: passes (a non-browser client: native, server, CLI).
- `"null"`, unparsable, or a host other than the request's `Host`: refused. Behind a trusted proxy (`trustProxy` > 0)
  the first `X-Forwarded-Host` stands in for `Host`.
- It reads no credential and decides nothing about identity or permission.

**Why the hook path has it.** RDY-05 (FeltKit issue 189, fixed in PR 222). A hook may read an ambient credential,
such as the app's own cookie. FeltKit cannot tell whether it does, so it treats every hook-authenticated state change
like a cookie request. Without the check, another site could drive such an app.

The check is **CSRF protection only**; authentication is the hook, and authorization each function's `access`.

**Why the extension is refused and the iPhone is not.** Chrome sends `Origin: chrome-extension://<id>` on an extension
page's POST. Its host is the extension ID, never the instance's host. React Native on iOS sends no `Origin`.

Reproduced: the identical `account:create`, with a valid key, is 200 with no Origin and 200 with the server's own
origin, and 403 with `Origin: chrome-extension://aeehphodfokllflgciepbonnkknimkii`.

**What else was established.**
- **Cookies in extension contexts.** Chrome attaches a site's cookies to an extension page's request when the
  extension has host permission for it. That is why the cookie paths must stay strict. FeltKit's bearer client
  already omits credentials (`credentials: "omit"`).
- **Preflight.** FeltKit serves no CORS. `OPTIONS /api/mutation/<fn>` is answered 404 with no `Access-Control-*`
  header, and nothing runs; `OPTIONS /appport` is answered 204, also without one. A web page on another origin
  therefore cannot send a JSON request with a custom header at all. An extension with host permission is exempt from
  CORS, so the origin check is the only thing standing between it and a hook-authenticated app.
- **Telling extension requests apart.** Browsers forbid page script from setting `Origin`. So a request a browser
  sends with `Origin: chrome-extension://X` came from extension X: other sites cannot produce it, and neither can other
  extensions' pages. Any non-browser client can send any Origin, but it can just as well send none, which already
  passes. The Origin is therefore a statement about which browser context sent the request, not about who the caller
  is.
- **Application identity at the boundary.** `runtime.app.options` (the app's declaration) is available in
  `identifyRequest`. So is `trustedExtensionIds(runtime)` (`auth.extensions` plus `extension/identity.json`), used for
  provider sign-in.
- **Existing trusted-origin configuration.** None. `auth.session` has `cookie` and `trustProxy` only. There is no
  CORS configuration. `auth.extensions` means "may receive a provider sign-in".
- **`/appport` with a hook.** That route calls the same hook without `checkSameOrigin`; it relies on requiring JSON (so
  a web page needs a preflight, which is refused) and on accepting no cookies except the event stream. It is
  unchanged here, and noted as an inconsistency for FeltKit: an extension with host permission is CORS-exempt, so for
  a hook that reads a cookie, `/appport` is weaker than `/api`.

## The first proposal, assessed

The throwaway proposal let `chrome-extension://<id>` through when `<id>` was in `trustedExtensionIds(runtime)`.

1. **What it guaranteed.** Only that the CSRF check stopped refusing the listed IDs. Authentication and authorization
   were untouched; that part was right.
2. **Spoofing.** Any HTTP client can set `Origin`, but omitting it already passes. So a forged Origin gains a
   non-browser attacker nothing. A browser attacker (another site, another extension) cannot forge it.
3. **Is the extension ID enough?** For CSRF, yes: the browser vouches for it. It is not identity:
   - Chrome derives the ID from the extension's key. The public key is public (`extension/identity.json`), so anyone
     can load an unpacked extension with the same ID in their own browser, with developer mode on. That reaches only
     their own browser, where they could use curl anyway.
   - The Chrome Web Store does not publish a second item under a taken ID.
   - The trust therefore holds for "requests from the app's extension in a person's browser", not for "this caller is
     the app".
4. **Impersonation by another extension.** Not through its pages' requests: Chrome sets their Origin to its own ID.
   Whether another extension can rewrite request headers (declarativeNetRequest) to forge another extension's
   `Origin` was **not tested**. Such an extension would need host permission for the instance, and could send
   requests with no Origin from its service worker regardless.
5. **How identity should be associated with the app.** Explicitly, in the app's declaration. This is where the proposal
   was wrong:
   - **Implicit trust.** It trusted `extension/identity.json`, which `feltkit target:browser-extension` writes on its
     own. BECOME acquired one just by running the generator once. A CSRF relaxation must never appear because a tool
     wrote a file.
   - **Changed meaning.** It reused `auth.extensions`, which means "may receive a provider sign-in". Every app already
     listing an extension would have had its CSRF check relaxed silently.
   - **Extension-only.** A hard-coded `chrome-extension://[a-p]{32}` pattern: Chrome-only, and not a general policy.
6. **Other environments.** A declaration is the same in development and production, which is right for an extension
   ID (it is the same wherever the extension is installed). An unpacked build and a store build have different IDs
   unless the store item uses the same key, so both must be listed. Firefox gives every installation a random
   `moz-extension://<uuid>`, so no static list can name it.
7. **Can an explicit trusted-origin policy do it without extension logic?** Yes. An exact list of serialized origins
   covers `chrome-extension://…` and any other origin a browser sends, with no special case. That is what was built.

## The change (FeltKit `a490340`)

**`auth.trustedOrigins?: readonly string[]`**: exact origins, besides the server's own, from which a request
identified by `auth.authenticate` may change state.

| File | Change |
| --- | --- |
| `packages/sdk/src/origin.ts` (new) | `serializedOrigin(text)`: the text if it is exactly an origin as a browser sends it, else `null`. Lower-case scheme and host, a port only when not the default, no path, trailing `/`, credentials or wildcard. For `http`/`https`: `new URL(text).origin === text`. For other schemes the host is checked directly. No dependencies. |
| `packages/sdk/src/server/session-http.ts` | `checkSameOrigin(request, options, trusted?)`: an `Origin` exactly in `trusted` passes; everything else as before. Re-exports `serializedOrigin`. |
| `packages/sdk/src/server/index.ts` | On the `authenticate` path only: `checkSameOrigin(request, sessionHttp(), trustedOrigins())`, the set read from the declaration per request (a development reload can change it). |
| `packages/sdk/src/app.ts` | The option's type and documentation. `feltkit()` refuses a non-list, an entry that is not an exact origin, and a non-empty list without `authenticate`. |
| `packages/sdk/test/trusted-origins.test.ts`, `test/fixtures/trusted-origins/` | 10 tests, below |
| `docs/AUTH.md` | New section, "Trusted origins (`auth.trustedOrigins`)" |
| `docs/EXTENSION-HOSTS.md` | The CSRF paragraph names the option, and keeps "the cookie is never relaxed" |
| `CHANGELOG.md` | Unreleased entry |

**Not changed:**
- FeltKit's cookie path (`checkCookieRequest`), still same-origin plus CSRF token.
- The consent pages (`external-access.ts`).
- `/appport`.
- CORS: none is served, and `OPTIONS` runs nothing.
- `auth.extensions` and `extension/identity.json`, which still mean only provider sign-in.
- Apps that do not set the option.

The cost is one optional argument and a set lookup.

**Why a new option instead of an existing one.**
- `auth.session` holds cookie and proxy settings, shared by `checkCookieRequest` and the consent pages. Putting
  origins there would relax those paths too.
- `auth.extensions` has another meaning and implicit members.

Neither can carry "relax only the hook's CSRF check, only for these exact origins".

## Evidence

### FeltKit: the new tests, on the real HTTP server and FeltDB

`node --import tsx --import ./test/isolate-env.ts --test test/trusted-origins.test.ts test/hook-csrf.test.ts`: 11 of
11 pass.

| Requirement | Test | Result |
| --- | --- | --- |
| Same-origin succeeds; no Origin succeeds | "unchanged: …" | 200, 200 |
| Trusted extension with valid authentication succeeds | "the trusted extension, with a valid credential" | 200, written |
| Untrusted extension fails; malformed Origin rejected | "an origin not named exactly is refused …": another extension ID, another site, `null`, trailing `/`, upper case, a lookalike host, `moz-extension://` with the same ID, `chrome-extension://`, garbage | all 403 CSRF, nothing written |
| Missing / invalid authentication fails | "trust is not authentication" | 401, 401 |
| Authenticated but not authorized fails | "trust is not authorization" | 403 (not CSRF); the read the role allows is 200 |
| Spoofed Origin grants nothing | "a forged Origin grants nothing" | 401 without a key, 403 with Bob's |
| Preflight; disallowed methods and headers | "preflight and other methods" | `OPTIONS` 404 with no `Access-Control-*`; `PUT`/`PATCH`/`DELETE` 404; a CORS-safelisted content type 400; nothing written |
| CSRF unchanged (FeltKit cookie) | "CSRF unchanged: FeltKit's own browser session …" | from the trusted origin, even with its CSRF token: 403 CSRF; from the page: 200; without the token: 403 |
| CSRF unchanged (hook cookie) | "CSRF unchanged for the hook's own cookie" | another site and another extension 403; the named origin 200, as documented |
| Declaration | "the declaration" | 10 malformed entries refused; refused without `authenticate`; empty list allowed |
| Existing cross-origin behavior | RDY-05 `hook-csrf.test.ts` | passes, unchanged |

**The tests depend on the change.** With `src/server/index.ts` reverted, 5 of the 10 fail: the trusted extension, the
authentication, authorization, forged-Origin and hook-cookie tests are all refused as cross-site before the hook runs.

### FeltKit: the full suite

`npm test` at the repository root (scripts, the SDK, conformance, create-feltkit):
- **1,495 pass, 66 fail, 8 skipped** (SDK unit tests), and conformance 21 of 21.
- The failures are **identical, name for name (67 lines), with the change stashed**: they predate it.
- Most need the SDK built (`dist/`), which `npm test` does not do.

After `npm run build`, the 18 files with failures plus `trusted-origins`, `hook-csrf` and `session-cookies` give
**183 of 191**. The 8 left need what this container lacks:
- six FK-10 agent-sandbox tests (a separate user ID, `prctl`);
- one isolation test;
- one that calls a real model provider.

`npm run typecheck -w @feltdb/feltkit` passes.

### BECOME, against the real FeltKit build

The FeltKit build was packed (`npm pack`, 0.6.15 plus `a490340`) and installed in BECOME without saving it. BECOME's
lockfile stays on 0.6.13.

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | passes |
| `npm test` | 28 of 28 |
| `npm run build:ios` | typecheck and Hermes bundle pass |
| `npm run test:extension` | **18 pass, 1 skipped** (the 0.6.13-only refusal test), 51 s |

The account in Chromium, on BECOME's real backend under `feltkit dev`:
1. **Account creation and authentication:** "Your account is ready", a recovery code.
2. **Account operations:** backup, "Last saved".
3. **The recovery code survives a browser restart.**
4. **Offline backup:** words written offline; the backup says it "could not reach its server"; back online, it saves.
5. **Restore into a second browser profile:** both identities, including the one written offline.
6. **Account deletion,** from the second profile, after which the first is told "This account does not exist."
7. **Untrusted-origin rejection:**
   - in the browser: the same build loaded without its key (so Chrome gives it another ID) is refused, "Cross-site
     request refused.";
   - on the server path: BECOME's ID 200; another extension ID, another site, `null` and the ID with a trailing `/`
     403; from BECOME's origin, no key or a malformed one 401.

**With BECOME's pinned FeltKit 0.6.13 restored** (`npm ci`): the declaration is ignored, the extension is refused
plainly with no recovery code kept, the server-path test sees 403 for every Origin, and the two success tests skip,
saying why. BECOME's branch is green on both.

## Runtimes

| Runtime | Effect of the change | Evidence |
| --- | --- | --- |
| Browser extension (Chrome) | Fixes hook-authenticated apps when they name their extension's origin | BECOME above |
| Ordinary browser application, same origin | None | "unchanged" test, RDY-05 |
| Ordinary browser application on another origin | None: no CORS is served, so its browser refuses the preflight before any request. Listing a web origin does not make cross-origin web calls possible; that would need CORS, which is out of scope | preflight test |
| Node or native clients (no Origin) | None | "unchanged" test; the iOS app sends no Origin |
| FeltKit bearer sessions, any origin | None (never origin-checked) | unchanged code path |
| AppBoundry-hosted applications | **Not applicable today.** The AppBoundry target refuses apps that use `auth.authenticate`: `feltkit build --target appboundry` on BECOME fails with "the identity hook is not yet supported by the AppBoundry target. Identity in an artifact comes from AppBoundry sessions." (`packages/sdk/src/appboundry/build.ts:553`; run here, exit 1). `trustedOrigins` requires that hook, so no AppBoundry artifact can carry it. Nothing AppBoundry-specific was added. AppBoundry's own front door was not examined here. Reported by the AppBoundry browser-runtime session (not verified here): an AppBoundry request never reaches FeltKit's `server/index.ts`. Its front door is `appboundry-host/src/http.ts` (identity from operator- or AuthBoundry-issued sessions; cookie CSRF in `browser-session.ts`), and its behavior for a `chrome-extension://` Origin is untested. Its browser host answers `/api/*` over `postMessage` with no HTTP | Command run in this session; the other session's report |
| Firefox | Cannot be named in advance (per-install `moz-extension://<uuid>`); use FeltKit bearer sessions | Documented in AUTH.md; not tested |

## BECOME's changes

| File | Change |
| --- | --- |
| `feltkit/app.ts` | `auth.trustedOrigins: ["chrome-extension://aeehphodfokllflgciepbonnkknimkii"]`. The hook's code is unchanged and moved into a typed `const auth`, because FeltKit 0.6.13's types do not have the option yet (it ignores it at run time) |
| `extension/test/harness.mjs` | The throwaway FeltKit copy is gone: the server runs with the FeltKit installed in the project. `feltkitTrustsOrigins()` reads the installed FeltKit's public types |
| `extension/test/account.test.mjs` | The flow above; the refusal path for FeltKit without the option; the server-path test; the other-extension test |
| `extension/feltkit-proposal/` | Deleted |

**To finish:** when FeltKit is released with `auth.trustedOrigins`, move BECOME's pin to that version and drop the
type intersection in `feltkit/app.ts`. Until then, the extension's account works only against that FeltKit.
