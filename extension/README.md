# BECOME as a Chrome extension

The same BECOME the iPhone runs (`native/App.tsx`, its screens, `shared/`, FeltDB's own file runtime), rendered by
Expo's web target inside a Manifest V3 extension's side panel. Nothing in `native/` or `shared/` is changed or copied.
`feltkit/app.ts` gains one declaration, the extension's origin in `auth.trustedOrigins`, for the optional account. What the phone has and a browser does not is supplied at one boundary, `host/metro.config.js`, by the
modules in `runtime/`.

Results, the compatibility matrix and what this says about FeltKit: [FINDINGS.md](FINDINGS.md). The account's origin
problem and its FeltKit fix: [ACCOUNT-ORIGIN.md](ACCOUNT-ORIGIN.md).

## Build

Node 26 or later, after `npm install` at the root.

```bash
npm run build:extension
```

That writes `dist/extension`. It has no account, like an iOS build made without a server address. With the
optional account, on a FeltKit instance of `feltkit/`:

```bash
npm run build:extension -- --instance https://become.example.com
```

The build runs, in order:

1. `feltkit build ios --prepare` (FeltKit's own Expo project, as `npm run build:ios` makes it).
2. A copy of that project in `.feltkit/extension` (gitignored), with Expo's three web packages, pinned in `build.mjs`.
3. A typecheck of the extension's code with FeltKit's native paths and Chrome's types.
4. `expo export --platform web`.
5. The manifest, the service worker and the icons.
6. `feltkit target:browser-extension --check` (FeltKit's MV3 validator).

It takes about 30 s, or about a minute the first time because of `npm install`.

## Install

Open `chrome://extensions` and turn on **Developer mode**. Click **Load unpacked** and choose `dist/extension`. Then
click BECOME's toolbar button: it opens in the side panel.

The extension's ID is FeltKit's stable one from `identity.json` (`aeehphodfokllflgciepbonnkknimkii`), so its data
survives rebuilds and reloads. For the Chrome Web Store, zip the folder's contents without the manifest's `key`
(the store assigns its own ID).

The optional account needs a FeltKit with `auth.trustedOrigins` (not yet released; BECOME pins 0.6.13, which refuses
the extension). To try it now, install that FeltKit build in place of the pinned one: `npm install --no-save
<path to the packed @feltdb/feltkit>`.

Permissions are `storage`, `unlimitedStorage` (recordings, and no eviction of someone's words under disk pressure),
`sidePanel`, `alarms` and `notifications` (routine reminders). Host access goes only to the instance, and only when
the build names one. There are no content scripts, and the CSP is `script-src 'self'; object-src 'self'`.

## Test

```bash
npm test                 # BECOME's own suite (Node), unchanged
npm run test:extension   # builds dist/extension-test against http://localhost:3310, then 18 tests in Chromium
```

`test:extension` needs Playwright's Chromium. It runs BECOME's backend under `feltkit dev` in a temporary copy, so
your own dev data is untouched. The microphone is Chromium's fake device.

| File | What it covers |
| --- | --- |
| `test/journey.test.mjs` | `e2e/journey.yaml` (the Simulator journey), step for step, with the same test IDs: identity, drafted script, recording, mix, playback, tabs, reflection, routine, export, legal pages, reopen, erase |
| `test/lifecycle.test.mjs` | Page closed right after each commit, two pages at once, service worker stopped, browser restarted, deletion, network gone, microphone refused |
| `test/account.test.mjs` | The account on BECOME's real server with the FeltKit installed: with `auth.trustedOrigins` (FeltKit `a490340`), create, back up, restart, offline, restore on a second profile, delete, and another extension refused; with 0.6.13 (the pin), a plain refusal. See ACCOUNT-ORIGIN.md |

## Layout

| Path | What |
| --- | --- |
| `build.mjs` | The pipeline above |
| `host/index.ts` | The page's entry: takes BECOME's folder, loads it, then starts FeltKit's generated `host.tsx` unchanged |
| `host/metro.config.js` | The runtime boundary: which phone module the extension replaces, and with what |
| `host/background.ts` | The service worker: opens the side panel, shows reminders. It holds no state |
| `runtime/` | The browser's versions of what the phone has (see FINDINGS.md, "The runtime boundary") |
| `static/pcm-capture.js` | The AudioWorklet the WAV recorder uses |
| `identity.json` | The extension's stable ID, written by `feltkit target:browser-extension`. Commit it |
| `evidence/` | Screens from a test run |
