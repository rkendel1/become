/** The one source of the privacy policy, terms and support text: shown in the app, and written to public/ by scripts/legal.mjs. */
export interface Document { title: string; updated: string; intro: string; sections: Array<{ heading: string; text: string[] }> }
/** Where people can reach whoever runs BECOME. */
export const CONTACT = "https://github.com/rkendel1/become/issues";
const updated = "December 23, 2026";

export const PRIVACY: Document = {
  title: "Privacy Policy", updated,
  intro: "BECOME works on your iPhone, without an account. Your voice never leaves it unless you share it yourself.",
  sections: [
    { heading: "What stays on your iPhone", text: [
      "Your identities, scripts, reflections, routines, listening history, voice recordings and finished audio are stored in the app’s own folder on your iPhone. BECOME does not upload your recordings, and it does not send your words to any artificial intelligence service. Drafts are written by the app itself, on your iPhone.",
      "Like other apps, this folder is protected by iOS and is part of the device backups you make with iCloud or a computer, if you have turned those on. Apple’s terms apply to those backups.",
    ] },
    { heading: "The microphone", text: ["BECOME uses the microphone only on the recording screen, after you press Record. It stops recording when you leave the app."] },
    { heading: "Notifications", text: ["If you turn on a routine, iOS shows its reminders. They are scheduled on your iPhone. Nothing about them is sent to us."] },
    { heading: "The optional backup account", text: [
      "You can create an account to back up your words: identities, scripts, their earlier versions, and reflections. Recordings, routines and listening history are never included.",
      "No name, email address or phone number is asked for. The app makes a recovery code and keeps it in your iPhone’s Keychain. Before anything is sent, your words are encrypted with a key made from that code. We receive the encrypted text, an identifier derived from your code, and the times the account was created and last saved. We do not receive the code, so we cannot read your backup or recover it for you.",
      "When it opens, the app checks whether our server can be reached, even if you have no account. That request carries none of your words and nothing about what you do in the app.",
      "Like any server, ours sees the network address a request comes from while it is answering it. We do not use it to identify or follow you.",
    ] },
    { heading: "What we do not do", text: ["No advertising. No analytics or tracking software. No selling or sharing of personal information."] },
    { heading: "Deleting your information", text: [
      "In the app you can delete any recording, script, identity or reflection, or everything at once under Settings › Delete everything.",
      "Settings › Account › Delete account removes your account and its backup from our live database immediately and permanently. Encrypted fragments can remain for a limited time in the server’s technical history and in hosting backups, where nobody can read them without your recovery code. Deleting the app does not delete the account, so delete the account first.",
      "Copies you exported or shared are yours to delete.",
    ] },
    { heading: "Taking your information with you", text: ["Settings › Export my words gives you a file you can read, with everything you have written. Any finished recording can be shared as an ordinary audio file."] },
    { heading: "Children", text: ["BECOME is not directed to children under 13."] },
    { heading: "Changes and contact", text: ["If this policy changes, the new version will appear here with a new date. Questions or requests: " + CONTACT + ". That page is public, so please do not post anything private there."] },
  ],
};

export const TERMS: Document = {
  title: "Terms of Service", updated,
  intro: "By using BECOME you agree to these terms. Please read them; they are short.",
  sections: [
    { heading: "What BECOME is", text: ["BECOME helps you write a script about the person you are practicing being, record it in your own voice, and listen to it. It is a tool for reflection and practice."] },
    { heading: "What it is not", text: ["BECOME is not medical, psychological or other professional care, and it does not promise any result. If you are struggling, please talk to someone qualified to help. If you may be in danger, contact your local emergency services.", "Do not listen while driving or doing anything that needs your full attention."] },
    { heading: "What you make is yours", text: ["You own your words and recordings. You give us no rights to them, apart from storing the encrypted backup you choose to make.", "Record only your own voice, or someone else’s with their permission, and do not use BECOME for anything unlawful."] },
    { heading: "The background sounds", text: ["The background sounds were made for BECOME. You may keep and share recordings that include them. You may not offer the sounds on their own."] },
    { heading: "Your account and recovery code", text: ["The backup account is optional. Your recovery code is the only way into it. We do not have it, and we cannot replace it. You can delete the account in the app at any time."] },
    { heading: "Availability and responsibility", text: ["BECOME is provided as it is. The backup service may be interrupted or ended; what is on your iPhone does not depend on it. To the extent the law allows, we are not liable for lost recordings, lost text or indirect losses. Nothing here limits rights the law does not let you give up."] },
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
    { heading: "I moved to a new iPhone", text: ["An iCloud or computer backup of your iPhone brings everything, recordings included. If you made a BECOME account, your recovery code brings back your words, without recordings."] },
    { heading: "I lost my recovery code", text: ["While the app is still on your iPhone, the code is under Settings › Account. Otherwise nobody can recover it, including us."] },
    { heading: "How do I delete my account?", text: ["Settings › Account › Delete account. It happens at once."] },
    { heading: "Reminders do not arrive", text: ["Check that BECOME may send notifications in the Settings app, and that no Focus is silencing it."] },
  ],
};
