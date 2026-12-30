# BECOME

*Hear the person you’re becoming.* An iPhone app: describe who you are practicing being, write a script, record it in your own voice, and listen to it, offline and with the screen locked.

A FeltKit application, for iOS, built with Expo. No code in this repository is Swift; Expo generates the Xcode project in `.feltkit/native/ios`.

| Where | What |
| --- | --- |
| `native/` | The app: React Native screens, and what they need from the phone. `App.tsx` is where FeltKit's native host hands over. |
| `native/feltdb/` | What lets FeltDB's own file runtime work on the phone, over `expo-file-system`. |
| `native/host/` | iOS settings `native.json` has no key for: microphone text, background audio, icon, launch screen. |
| `shared/` | The product, without a phone: data model, store, script composer, audio mixing, backup encryption, legal text. Tested directly. |
| `feltkit/` | The server: an optional account that holds an encrypted backup of someone's words, and can be deleted. |
| `e2e/` | The whole journey, driven on a Simulator by Maestro. |
| `extension/` | An experiment: the same app as a Chrome extension, with the browser's versions of what the phone has. `npm run build:extension`, `npm run test:extension`. Results in `extension/FINDINGS.md`. |
| `docs/app-store.md` | Everything App Store Connect asks for, the release steps, and the known limitations. |
| `docs/app-store.md` | Everything App Store Connect asks for, the release steps, and the known limitations. `docs/app-store-1.1.md` has what changes for 1.1. |

## Run it

Node 26 or later. For the Simulator, a Mac with Xcode 26.

```bash
npm install
npm run dev          # the server, for accounts. The app works without it.
npm run ios          # build for the Simulator
npm run ios:metro    # Expo's dev server
```

```bash
npm test             # server, store, FeltDB on the phone's file layer, audio, composer, encryption
npm run voice        # fetch the voice model (146 MB), which some tests and every build need
npm run typecheck    # after one `npm run build:ios`, which installs the native packages
npm run build:ios    # generate, typecheck and bundle, on any OS
```

Every push builds the app and runs the journey on a Simulator (`.github/workflows/ios.yml`).

## The iOS builds

`builds/ios/` holds the Release app for the Simulator and the device archive, both made by the workflow from the commit named in `built-from.txt`. The archive is unsigned, so it cannot be installed or uploaded as it is, and it was made without a server address, so it has no account. `docs/app-store.md` has the steps for the signed one.

```bash
ditto -x -k builds/ios/BECOME-1.0.0-simulator.app.zip . && xcrun simctl install booted BECOME.app && xcrun simctl launch booted company.boundry.become
```

## How it holds together

- **Where things live.** One FeltDB in the app's Documents folder holds all words and records; audio files sit beside it. Every change is one FeltDB transaction, and a screen shows it only once it is committed. FeltDB journals each commit, so closing the app at any moment loses nothing confirmed. iOS gives JavaScript no `fsync`, so a sudden power loss can cost the last moment's change.
- **Deleting.** After a deletion FeltDB rewrites its files, so the words are gone from the disk, not only the screen.
- **Audio.** Voices are recorded as 32 kHz WAV. A finished recording is mixed once, in TypeScript, into one file: the same file plays in the app, on the lock screen and when shared. Trims and levels never alter the original.
- **Drafts.** Deterministic. `shared/compose.ts` arranges the person's own answers; no model, no network.
- **The mirror.** `shared/mirror.ts` arranges the exercises; the screen shows the front camera and keeps no picture.
- **The AI voice.** `shared/speech.ts` is the whole of [Pocket TTS](https://huggingface.co/kyutai/pocket-tts) around its five ONNX models: tokenizer, voice, generation, sample rate. The runtime is handed in: Microsoft's ONNX Runtime on the phone, its Node version in the tests. `scripts/voice-model.mjs` fetches the weights (Kyutai, CC BY 4.0) before a build and checks them. Nothing about a voice leaves the phone.
- **Plans.** `shared/plans.ts` says what each one opens. StoreKit is the only authority on which one someone has; the app stores nothing about it.
- **The account.** Optional. The phone makes a recovery code; keys derived from it name the account and encrypt the backup (XChaCha20-Poly1305) before it is sent. Recordings are never sent.
- **The server's other half.** `feltkit/store.ts` and `feltkit/audio.ts` keep the records and recordings of an AppBoundry `.app` on its host. They are off unless `BECOME_HOSTED_APP=1`; never set it on a server strangers can reach, since anyone can make a key. The `.app` build turns them on in its own copy.
- **Legal text.** `shared/legal.ts` is the only copy. The app shows it, and `npm run legal` writes the web pages in `public/`.
