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
| Support URL | `https://<your instance>/support.html` |
| Privacy Policy URL | `https://<your instance>/privacy.html` |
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
> No account needed. No ads, no analytics. Your recordings stay on your iPhone unless you share them. An optional account keeps an encrypted backup of your words, and you can delete it in the app at any time.
>
> BECOME is for reflection and practice. It is not medical or psychological care.

**Keywords** (99 characters at most)
`affirmation,identity,voice,recorder,confidence,habit,mindset,journal,reflection,self talk,routine`

**What’s New**
The first version of BECOME.

**Screenshots**
Six, in `docs/listing/`, in order. 1320 × 2868 (6.9-inch), which the App Store scales for smaller iPhones; no iPad set is needed because the app is iPhone only. They frame real screens from the Simulator: `listing/` fills the app, takes the screens and composes the pictures.

## App Privacy answers

Data used for tracking: none. Collected only if someone creates the optional account, linked to them, for app functionality:

- **User ID**: an identifier derived from the recovery code.
- **Other User Content**: the encrypted text of their backup.

Audio data is *not* collected: recordings never leave the phone except when the person shares a file.

## Review notes

> BECOME works fully without an account. To see everything: Home › Create your first identity › answer or skip › Write what you want to hear › Draft it from my answers › Record it in your voice › Keep it › Make recording. It then plays; lock the phone to see the lock-screen controls (this is why the app uses the audio background mode).
>
> The microphone is used only on the recording screen after Record is pressed.
>
> Account: Home › gear › Account › Create account. There is no email or password; the app shows a recovery code. Account deletion: the same screen, Delete account. It is immediate.
>
> Background sounds were synthesized for this app. There is no subliminal audio, no voice cloning, no AI service and no purchase.

## Before you submit

1. **Server.** Deploy this project's FeltKit instance over https. The policy links and the account need it.
2. **Contact.** `shared/legal.ts` points people to this repository's public issues page. Replace `CONTACT` if you want a private address, add your company's legal name, and have someone qualified read the policy and terms.
3. **Encryption.** App Store Connect will ask. BECOME uses standard encryption (XChaCha20-Poly1305, HKDF-SHA-256) in addition to Apple's, to protect the backup. Answer accordingly; France may need a declaration.
4. **Signing.** Set `appleTeamId` in `native/native.json`, then, on a Mac with Xcode 26:

   ```bash
   npm run build:ios -- --instance https://<your instance> --release --prebuild
   ```
   ```bash
   cd .feltkit/native/ios && pod install && xcodebuild -workspace BECOME.xcworkspace -scheme BECOME -configuration Release -destination "generic/platform=iOS" -archivePath ../build/BECOME.xcarchive -allowProvisioningUpdates archive
   ```
   Then Xcode › Organizer › Distribute App › TestFlight.
5. **On a real iPhone**, because a Simulator cannot show it: microphone quality, a phone call during recording, Bluetooth headphones, playback with the screen locked, the lock-screen controls, a reminder arriving, VoiceOver.

## Known limitations

- FeltKit's native host contacts the server when the app opens, account or not, and retries every 15 seconds while it cannot. It sends no content; the privacy policy says so.
- iPhone only, portrait, English only.
- Recordings are not in the account backup. iCloud and computer backups of the iPhone include them.
- A finished recording is a WAV file, about 4 MB a minute.
- Changing a mix makes the file again. A 15-minute recording takes noticeably longer than a short one.
- The recovery code cannot be replaced if it is lost along with the app.
- Drafts are arranged from the person's answers and a fixed set of lines, so few answers give a plainer draft.
