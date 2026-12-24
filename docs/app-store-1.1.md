# BECOME 1.1 for the App Store

What changes from `docs/app-store.md`, which describes 1.0. Nothing here has been entered in App Store Connect.

## Decide first

These are the owner's, and are defaults until then. Plans are in `shared/plans.ts`, and nowhere else.

| | Default in the code |
| --- | --- |
| Free | Everything 1.0 did, rehearsing your own words in the mirror, and 60 seconds of AI voice to try |
| Premium | The five guided mirror exercises |
| Pro | Premium, and the AI voice without a limit |
| Prices | None. The app shows only what the App Store returns |

Speech is made on the phone, so nobody pays by use: there is no server, no key and no meter.

## Subscriptions in App Store Connect

1. Business › Agreements: the Paid Apps agreement must be active, with bank and tax details.
2. One subscription group, “BECOME”. Pro at level 1, Premium at level 2, so moving up starts at once.
3. Four auto-renewable subscriptions, with exactly these product IDs, each with a price, a name, a description and a review screenshot:

   | Product ID | Period |
   | --- | --- |
   | `company.boundry.become.premium.monthly` | 1 month |
   | `company.boundry.become.premium.yearly` | 1 year |
   | `company.boundry.become.pro.monthly` | 1 month |
   | `company.boundry.become.pro.yearly` | 1 year |
4. Turn on Billing Grace Period if you want it; the app already honors it.
5. Submit the subscriptions together with version 1.1. Apple requires that for the first ones.
6. Add to the description: `Terms of Service: https://become-chi.vercel.app/terms.html`.

**Test with a sandbox Apple Account on an iPhone, before submitting:** buy each plan; move from Premium to Pro and back; cancel; let one end; delete the app, install it again and restore; refuse a purchase; ask for one that needs a parent's approval. A Simulator in the workflow has no store, so none of this has been seen working yet.

## Listing

- Price: free, with in-app purchases.
- What's New: “Practice in front of the mirror, with your words over the camera. Let BECOME say your scripts in an AI voice made from yours, on your iPhone. Two optional plans; everything you had is still free.”
- Privacy answers stay **Data Not Collected**: the voice is learned and used on the phone, and purchases are Apple's.
- The website's policy and terms must be the new ones on the day 1.1 is released, not before.

## Review notes

> Mirror: Home › Mirror. It shows the front camera and takes no picture or video.
>
> AI voice: Settings › My AI voice. The user agrees, reads a text aloud, and an open-weight model inside the app (Pocket TTS by Kyutai, CC BY 4.0) learns it on the device. There is no network use and no AI service. A sample can only be recorded live in the app; audio cannot be imported. What the voice says is labelled “AI voice” everywhere it appears and in shared file names. The user can delete the sample, the voice, or the voice and everything it said. A free try of 60 seconds needs no purchase.
>
> Subscriptions: Settings › Plans, with restore and manage.

## Before you submit

- **Legal.** The new sections on voice, biometric information and subscriptions in `shared/legal.ts` need someone qualified. Some places (Illinois, Texas, the EU) treat a voiceprint as biometric information.
- **Size.** The voice model adds 146 MB. An iPhone may ask before downloading an app over 200 MB on mobile data.
- **On a real iPhone:** the mirror's picture, how fast the voice speaks, its memory use on the oldest iPhone you support, and whether it sounds like you.
- **Build.** `npm run build:ios -- --prebuild` fetches the model (checked by SHA-256) and makes one small change to Microsoft's ONNX Runtime module so that it compiles with this React Native (`native/host/onnxruntime.cjs`).
