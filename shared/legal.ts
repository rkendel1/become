/** The one source of the privacy policy, terms and support text: shown in the app, and written to public/ by scripts/legal.mjs. */
export interface Document { title: string; updated: string; intro: string; sections: Array<{ heading: string; text: string[] }> }
/** Where people can reach whoever runs BECOME. */
export const CONTACT = "randy@kendelconsulting.com";
const updated = "December 24, 2026";

export const PRIVACY: Document = {
  title: "Privacy Policy", updated,
  intro: "BECOME works on your iPhone, without an account. It does not send your words or your voice to us.",
  sections: [
    { heading: "What stays on your iPhone", text: [
      "Your identities, scripts, reflections, routines, listening history, mirror practice, voice recordings, AI voice and finished audio are stored in the app’s own folder on your iPhone. BECOME does not upload them, and it does not send your words to any artificial intelligence service. Drafts are written by the app itself, on your iPhone.",
      "Like other apps, this folder is protected by iOS and is part of the device backups you make with iCloud or a computer, if you have turned those on. Apple’s terms apply to those backups.",
    ] },
    { heading: "The microphone", text: ["BECOME uses the microphone only when you record: on the recording screen after you press Record, and in Mirror if you turn on recording. It stops recording when you leave the app."] },
    { heading: "Your AI voice", text: [
      "If you choose to make one, BECOME asks for your agreement, records you reading a short text, and learns a numerical description of your voice from it. This may count as biometric information where you live. The model that does this is part of the app and runs on your iPhone. Neither the recording nor what was learned is sent to us or to anyone else, and neither is used to train anything.",
      "It is used for one purpose: to say your scripts to you. What it says is marked as an AI voice in the app.",
      "It is kept until you delete it. The recording you read is deleted once your voice is learned, unless you ask to keep it. Under Settings › My AI voice you can delete the recording, the voice, or the voice and everything it said. Deleting the voice withdraws your agreement. Device backups made before that may still hold it.",
    ] },
    { heading: "Subscriptions", text: ["Subscriptions are bought from Apple. BECOME asks the App Store on your iPhone which plan you have. We do not receive your name, your payment details or your purchases from the app; Apple gives us sales figures that do not name you."] },
    { heading: "The camera", text: ["Mirror shows you the front camera while it is open, and only then. BECOME takes no picture and no video, does not analyze your face, and keeps nothing the camera sees. Sound is recorded in Mirror only if you turn that on before you begin."] },
    { heading: "Notifications", text: ["If you turn on a routine, iOS shows its reminders. They are scheduled on your iPhone. Nothing about them is sent to us."] },
    { heading: "What we do not do", text: ["No account. No advertising. No analytics or tracking software. No selling or sharing of personal information."] },
    { heading: "Our website and your messages", text: ["Our website uses no cookies and no analytics. It is hosted by Vercel, which sees the network address of a visitor in order to deliver the page.", "If you write to us, we receive your email address and what you wrote, and use them to answer you."] },
    { heading: "Deleting your information", text: [
      "In the app you can delete any recording, script, identity, practice or reflection, or everything at once under Settings › Delete everything. Deleting the app also removes what it stored on your iPhone.",
      "Device backups, and copies you exported or shared, are yours to delete.",
    ] },
    { heading: "Taking your information with you", text: ["Settings › Export my words gives you a file you can read, with everything you have written. Any finished recording can be shared as an ordinary audio file."] },
    { heading: "Children", text: ["BECOME is not directed to children under 13."] },
    { heading: "Changes and contact", text: ["If this policy changes, the new version will appear here with a new date. Questions or requests: " + CONTACT + "."] },
  ],
};

export const TERMS: Document = {
  title: "Terms of Service", updated,
  intro: "By using BECOME you agree to these terms. Please read them; they are short.",
  sections: [
    { heading: "What BECOME is", text: ["BECOME helps you write a script about the person you are practicing being, record it in your own voice, and listen to it. It is a tool for reflection and practice."] },
    { heading: "What it is not", text: ["BECOME is not medical, psychological or other professional care, and it does not promise any result. If you are struggling, please talk to someone qualified to help. If you may be in danger, contact your local emergency services.", "Do not listen while driving or doing anything that needs your full attention."] },
    { heading: "What you make is yours", text: ["You own your words and recordings. You give us no rights to them.", "Record only your own voice, or someone else’s with their permission, and do not use BECOME for anything unlawful."] },
    { heading: "Your AI voice", text: [
      "You may make an AI voice only from your own voice. It is a computer’s imitation and may say words wrongly or sound unlike you.",
      "Do not use what it says to deceive anyone: do not pass it off as a real recording, or use it to pretend to be somebody or to get past a voice check. If you share it, say that it is an AI voice.",
      "It is made with Pocket TTS by Kyutai, used under the Creative Commons Attribution 4.0 license (https://creativecommons.org/licenses/by/4.0/), in a form converted by KevinAHM and adjusted for BECOME.",
    ] },
    { heading: "Subscriptions", text: [
      "BECOME is free to use. Premium and Pro are optional subscriptions, by the month or by the year. The price is shown before you buy, and is charged to your Apple Account when you confirm.",
      "A subscription renews by itself for the same period and at the price then shown, unless you cancel at least 24 hours before it ends. You can cancel or change it in your Apple Account settings, or under Settings › Plans. Deleting the app does not cancel it. Refunds are handled by Apple.",
      "When a plan ends, you keep everything you made. Only the features of that plan stop.",
    ] },
    { heading: "The background sounds", text: ["The background sounds were made for BECOME. You may keep and share recordings that include them. You may not offer the sounds on their own."] },
    { heading: "Availability and responsibility", text: ["BECOME is provided as it is. To the extent the law allows, we are not liable for lost recordings, lost text or indirect losses. Nothing here limits rights the law does not let you give up."] },
    { heading: "Apple", text: ["If you got BECOME from the App Store, Apple’s standard license agreement also applies. Apple is not responsible for the app or for supporting it."] },
    { heading: "Changes and contact", text: ["If these terms change, the new version will appear here with a new date. Questions: " + CONTACT + "."] },
  ],
};

export const SUPPORT: Document = {
  title: "Support", updated,
  intro: "Help with BECOME. For anything not answered here: " + CONTACT + ".",
  sections: [
    { heading: "I pressed “Don’t Allow” for the microphone", text: ["Open the Settings app on your iPhone, choose BECOME, and turn on Microphone."] },
    { heading: "A call interrupted my recording", text: ["Recording pauses and what you had said is kept. Press Resume to go on. If the app was closed, Studio offers the unfinished recording the next time you open it."] },
    { heading: "I moved to a new iPhone", text: ["An iCloud or computer backup of your iPhone brings everything, recordings included."] },
    { heading: "How do I cancel a subscription?", text: ["In BECOME, open Settings › Plans › Change or cancel. Or open the Settings app on your iPhone, tap your name, then Subscriptions."] },
    { heading: "I paid, but BECOME says Free", text: ["Open Settings › Plans and press Restore purchases, signed in to the Apple Account that paid."] },
    { heading: "My AI voice does not sound like me", text: ["Make it again in a quiet room, reading at your ordinary pace, about a hand’s length from the phone. A single passage can also be said again: each time is a little different."] },
    { heading: "How do I delete my information?", text: ["Settings › Delete everything removes all words, recordings and your AI voice from your iPhone. It does not cancel a subscription."] },
    { heading: "Reminders do not arrive", text: ["Check that BECOME may send notifications in the Settings app, and that no Focus is silencing it."] },
  ],
};
