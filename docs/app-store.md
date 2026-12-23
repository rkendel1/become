# BECOME 1.0 for the App Store

## Listing

| Field | Value |
| --- | --- |
| Name | BECOME: Hear Yourself |
| Subtitle | Scripts in your own voice |
| Bundle ID | company.boundry.become |
| Version / build | 1.0.0 / 10000 |
| Primary / secondary category | Lifestyle / Health & Fitness |
| Age rating | Answer every content question “None”; expected 4+ |
| Price | Free, no in-app purchases |
| Support URL | https://become-chi.vercel.app/support.html |
| Privacy Policy URL | https://become-chi.vercel.app/privacy.html |
| Copyright | Your company name |

**Promotional text**
Write about who you are practicing being. Record it in your own voice. Listen whenever you need reminding.

**Description**

> Some days you already are the person you want to be. BECOME helps you remember how you did it, in the voice you know best.
>
> DESCRIBE WHO YOU’RE BECOMING
> A few honest questions: what this person does, what makes it hard, what they believe. Skip any of them. Come back when you like.
>
> WRITE WORDS YOU CAN BELIEVE
> Start from a draft put together from your own answers, or write your own. No grand promises. Just what you do, said the way you would say it.
>
> RECORD YOUR OWN VOICE
> Read it all at once or one paragraph at a time. Pause, try again, trim. Add a quiet background, choose the pauses, and make one finished recording.
>
> LISTEN ANYWHERE
> Offline, with the screen locked, at your own speed, with a sleep timer. Make playlists. Set a gentle reminder. BECOME never counts what you missed.
>
> LOOK BACK
> A few questions at the end of the day, and a way to turn what happened into your next script.
>
> PRIVATE FROM THE START
> No account. No ads, no analytics. Your words and recordings stay on your iPhone unless you share them.
>
> BECOME is for reflection and practice. It is not medical or psychological care.

**Keywords** (99 characters at most)
`affirmation,identity,voice,recorder,confidence,habit,mindset,journal,reflection,self talk,routine`

**What’s New**
The first version of BECOME.

**Screenshots**
Six, in order: `docs/listing/iphone-6.3/` (1206 × 2622) for the 6.1"/6.3" slot, and `docs/listing/` (1320 × 2868) for 6.9". No iPad set is needed because the app is iPhone only. They frame real screens from the Simulator: `listing/` fills the app, takes the screens and composes the pictures. The 6.3" set is the larger one scaled down with `sips -z 2622 1206`. App previews (video) are optional; there are none.

**Creative assets** (Asset Library), made by `listing/creative.mjs`: `docs/listing/universal-5244x2950.png` serves both the product page header and search results. `docs/listing/header-3840x1646.png` is for the header alone. Check both with App Store Connect's preview.

## App Privacy answers

**Data Not Collected.** Version 1.0 is built without a server, so it has no account and sends nothing. A later build with a server would collect a User ID and Other User Content (the encrypted backup), and these answers, the description and `shared/legal.ts` would need to say so.

## Review notes

> BECOME works fully without an account. To see everything: Home › Create your first identity › answer or skip › Write what you want to hear › Draft it from my answers › Record it in your voice › Keep it › Make recording. It then plays; lock the phone to see the lock-screen controls (this is why the app uses the audio background mode).
>
> The microphone is used only on the recording screen after Record is pressed.
>
> There is no account and no sign-in.
>
> Background sounds were synthesized for this app. There is no subliminal audio, no voice cloning, no AI service and no purchase.

## Before you submit

1. **Website.** `vercel.json` publishes the landing, privacy, terms and support pages: `npx vercel deploy --prod`. Redeploy after changing `shared/legal.ts`.
2. **Legal.** Add your company's legal name to `shared/legal.ts`, and have someone qualified read the policy and terms.
3. **Encryption.** App Store Connect will ask. BECOME uses standard encryption (XChaCha20-Poly1305, HKDF-SHA-256) in addition to Apple's, to protect the backup. Answer accordingly; France may need a declaration.
4. **Signing.** `appleTeamId` is set in `native/native.json`. On a Mac with Xcode 26 or later:

   ```bash
   npm run build:ios -- --prebuild
   ```
   ```bash
   cd .feltkit/native/ios && pod install && xcodebuild -workspace BECOME.xcworkspace -scheme BECOME -configuration Release -destination "generic/platform=iOS" -archivePath ../build/BECOME.xcarchive -allowProvisioningUpdates archive
   ```
   Then Xcode › Organizer › Distribute App › TestFlight. Do not pass `--release` to `build:ios`: FeltKit then requires a server.
5. **On a real iPhone**, because a Simulator cannot show it: microphone quality, a phone call during recording, Bluetooth headphones, playback with the screen locked, the lock-screen controls, a reminder arriving, VoiceOver.

## Known limitations

- No account or backup. FeltKit's native host still retries `localhost` on the phone itself every 15 seconds; nothing leaves the phone.
- iPhone only, portrait, English only.
- iCloud and computer backups of the iPhone include them.
- A finished recording is a WAV file, about 4 MB a minute.
- Changing a mix makes the file again. A 15-minute recording takes noticeably longer than a short one.
- Drafts are arranged from the person's answers and a fixed set of lines, so few answers give a plainer draft.
