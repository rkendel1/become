I’d structure this as a release backlog with a hard boundary between getting BECOME submitted cleanly and building the premium product vision.

The important thing is that voice cloning, Mirror Mode, visualizations, and subscriptions don’t become reasons the initial app misses submission.

The backlog should also preserve architectural decisions now so we don’t create expensive rework later.

BECOME — Product Development Backlog

Product: BECOME
Tagline: Hear yourself. See yourself. Practice becoming.
Platform: Native iOS
Working bundle ID: company.boundry.become
Strategy: Ship a complete, polished, useful native application first. Expand into premium identity-development experiences after initial App Store submission.

⸻

PRODUCT PRINCIPLES

1. Ship working software, not demonstrations.
2. Native iOS experience, not a wrapped web application.
3. Local-first by default.
4. User owns their identity, scripts, recordings, and data.
5. Every visible control must work.
6. No invented APIs or unverified integrations.
7. Preserve an extensible architecture without prematurely building infrastructure.
8. Do not block release on future premium features.
9. Test actual device behavior, not just simulator screenshots.
10. Evidence determines completion.

PHASE 0 — RELEASE READINESS AND BASELINE

Priority: P0 — Immediate

Establish the actual state of the application before adding more functionality.

BE-001 — Repository and build audit

* Inspect existing source and repository structure.
* Identify native application implementation and dependencies.
* Verify build environment and signing configuration.
* Identify existing functionality versus placeholder functionality.
* Identify missing release requirements.
* Establish a reproducible baseline build.

Acceptance criteria:

* Application builds successfully.
* Actual implementation status documented.
* No speculative architecture or API assumptions.
* Release-blocking defects identified.

BE-002 — Scope freeze

* Freeze initial release functionality.
* Separate release blockers from enhancements.
* Prevent premium feature development from delaying submission.
* Record deferred work in this backlog.

Acceptance criteria:

* Agreed MVP scope.
* All release work prioritized.
* Future enhancements have explicit backlog entries.

BE-003 — Design system completion

* Finalize typography.
* Finalize colors and surfaces.
* Establish spacing and component conventions.
* Standardize navigation.
* Implement light and dark appearance.
* Verify accessibility and Dynamic Type.

Acceptance criteria:

* Consistent native design across all screens.
* No placeholder UI.
* No broken layouts on supported iPhone sizes.

PHASE 1 — CORE PRODUCT

Priority: P0 — Required for initial submission

BE-010 — First-launch experience

* Welcome screen.
* Product explanation.
* Clear initial action.
* Optional onboarding.
* No mandatory account creation.
* Contextual permission requests.

Acceptance:

* New user can start using the app without registration.
* No unnecessary permissions requested.

BE-011 — Identity profiles

* Create identity.
* Edit identity.
* Delete identity.
* Define desired traits.
* Define beliefs and behaviors.
* Add personal motivations.
* Associate scripts with identities.
* Persist locally.

Acceptance:

* Identity lifecycle works completely.
* Data survives force quit and restart.
* Deletion works correctly.

BE-012 — Guided identity creation

* Guided prompts.
* Desired traits.
* Behavioral descriptions.
* Situational examples.
* Personal language and motivations.
* Save progress.
* Allow skipped questions.

Acceptance:

* User can complete or partially save an identity.
* No forced lengthy onboarding.

BE-013 — Script studio

* Create scripts manually.
* Generate personalized scripts when AI is configured.
* Support identity, confidence, performance, and reflection modes.
* Edit generated content.
* Estimate reading duration.
* Save versions.
* Associate scripts with identities.

Acceptance:

* Manual script creation always works.
* AI generation has a functional error and fallback path.
* Generated scripts are editable.
* No fake generation functionality.

BE-014 — Native voice recording

* Microphone permission handling.
* Start, pause, resume, and stop.
* Recording timer.
* Playback preview.
* Delete and re-record.
* Save recordings.
* Handle interruptions.
* Recover from interrupted recording sessions where possible.

Acceptance:

* Actual audio is recorded and persisted.
* Recordings play correctly.
* No recording without explicit user action.

BE-015 — Audio production

* Voice playback.
* Optional licensed or original ambient sounds.
* Independent volume controls.
* Fade-in and fade-out.
* Playback speed.
* Pause and resume.
* Audio export where supported.

Acceptance:

* Audio composition works.
* No copyrighted unlicensed assets.
* Audio remains usable offline.

BE-016 — Listening experience

* Personal audio library.
* Favorites.
* Listening history.
* Progress indicator.
* Background playback.
* Lock-screen controls.
* Sleep timer.
* Offline playback.

Acceptance:

* Playback continues with screen locked.
* Playback survives app switching.
* Audio interruptions are handled correctly.

BE-017 — Basic routines

* Create listening routine.
* Configure reminder time.
* Enable and disable reminders.
* Local notifications.
* Basic listening history.

Acceptance:

* Reminders respect user permissions.
* Routine settings persist.
* No punitive streak mechanics.

BE-018 — Basic reflection

* Optional post-listening reflection.
* Record behavioral observations.
* Associate reflection with an identity.
* Review previous reflections.

Acceptance:

* Reflection is saved locally.
* Users can edit and delete reflections.

BE-019 — Privacy and local data management

* Local persistence.
* Data export.
* Delete individual content.
* Delete all application data.
* Clear privacy explanations.
* Verify all network data flows.

Acceptance:

* App is usable without an account.
* No unnecessary transmission of personal information.
* Deletion behavior is verified.

PHASE 2 — APP STORE SUBMISSION

Priority: P0 — Release gate

BE-020 — App identity and branding

* Final app name.
* App icon.
* Launch screen.
* Bundle identifier.
* Version and build configuration.
* Consistent branding.

BE-021 — App Store metadata

* App description.
* Promotional text.
* Keywords.
* Category.
* Support URL.
* Privacy policy.
* Terms of use.
* Review notes.

BE-022 — Privacy and compliance

* Microphone permission descriptions.
* Camera permission description if applicable.
* Notification permission handling.
* Privacy nutrition label.
* Third-party SDK disclosures.
* Data collection review.
* Current App Store guideline compliance.

Acceptance:

* Disclosures accurately reflect implemented behavior.
* No unsupported privacy claims.
* No unnecessary SDKs.

BE-023 — App Store visual assets

* Required iPhone screenshots.
* App icon assets.
* Promotional assets where applicable.
* Accurate representation of actual functionality.

BE-024 — Quality assurance

Test complete user journey:

First launch → create identity → create script → edit script → record voice → produce audio → listen with screen locked → force quit → reopen → verify persistence.

Additional tests:

* Identity CRUD.
* Script CRUD.
* Audio interruptions.
* Background playback.
* Offline operation.
* Export.
* Notifications.
* Accessibility.
* Device compatibility.
* Data deletion.
* Permissions denied.
* Error states.

Acceptance:

* Critical paths pass on a physical iPhone.
* Automated tests pass.
* No known release-blocking defects.

BE-025 — Distribution build

* Configure signing.
* Verify provisioning.
* Verify entitlements.
* Archive application.
* Validate archive.
* Prepare TestFlight distribution.
* Verify install and launch.

BE-026 — App Store submission

* Upload final build.
* Complete App Store Connect information.
* Attach screenshots and metadata.
* Complete compliance questions.
* Submit for review when authorized.
* Record submission confirmation.

Acceptance:

* Build successfully uploaded.
* App Store submission completed.
* Actual review status documented.

Release milestone: BECOME 1.0 submitted to Apple.

Do not hold submission for any Phase 3 or later functionality.

⸻

PHASE 3 — PREMIUM FOUNDATION

Priority: P1 — After initial submission

These enhancements establish the commercial model.

BE-030 — Subscription architecture

* Implement StoreKit 2.
* Define Free, Premium, and Pro entitlements.
* Centralize feature entitlement checks.
* Configure subscription products.
* Implement purchase.
* Implement restore.
* Handle renewal, expiration, grace periods, and billing errors.
* Support upgrades and downgrades.
* Build subscription management UI.

Acceptance:

* Actual transactions work in sandbox.
* Entitlements update correctly.
* Restore purchases works.
* Free functionality remains useful.
* Subscription state is never determined solely by local UI state.

BE-031 — Premium experience and paywall

* Premium feature discovery.
* Pricing presentation.
* Monthly and annual options.
* Pro tier presentation.
* Clear feature comparisons.
* Subscription terms.
* Restore purchases.
* Manage subscription access.

Acceptance:

* No misleading pricing.
* No accidental purchases.
* All premium capabilities correctly gated.

BE-032 — Usage and cost controls

* Establish generation allowances.
* Establish voice generation allowances.
* Establish visualization credits.
* Track usage.
* Handle provider failures.
* Prevent unexpected generation costs.
* Make limits configurable.

Acceptance:

* Users understand their allowances.
* Usage enforcement is reliable.
* Provider costs are measurable.

PHASE 4 — PERSONAL AI VOICE

Priority: P1 — Premium differentiator

BE-040 — Voice provider abstraction

* Define voice generation interface.
* Support provider configuration.
* Separate voice identity from generated audio.
* Handle provider failures.
* Manage generation requests and usage.

BE-041 — Voice cloning onboarding

* Explain the process.
* Explicit consent.
* Verify authorization.
* Record voice sample.
* Validate sample quality.
* Submit to provider.
* Store provider voice identifier securely.

BE-042 — Personal voice generation

* Generate script audio using the user’s cloned voice.
* Support delivery styles.
* Preview output.
* Regenerate selected passages.
* Save generated audio.
* Associate audio with identity and script.

BE-043 — Voice privacy and controls

* Delete voice model.
* Delete source recordings.
* Revoke access.
* Control retention.
* Disclose third-party processing.
* Prevent unauthorized voice use.

Acceptance:

* Only authorized voices can be generated.
* Voice deletion is verifiable.
* No training or reuse without separate consent.

PHASE 5 — MIRROR MODE

Priority: P1 — Signature experience

BE-050 — Native mirror interface

* Front-facing camera preview.
* Full-screen mirror mode.
* Adjustable framing.
* Native camera handling.
* No default video recording.
* Camera permission management.

BE-051 — Guided speaking exercises

* Identity rehearsal.
* Confidence exercises.
* Introduction practice.
* Difficult conversation practice.
* Leadership presence.
* Personal commitment exercises.

BE-052 — Mirror teleprompter

* Display script.
* Adjustable text size.
* Adjustable scroll speed.
* Pause and resume.
* Paragraph progression.
* Hands-free operation where appropriate.

BE-053 — Speaking practice

* Optional microphone-based session recording.
* Playback.
* Speaking duration.
* Pace feedback where reliably measurable.
* Optional reflection.

Acceptance:

* Mirror works without video upload.
* Recording is always explicit.
* No unsupported emotional or personality analysis.

PHASE 6 — FUTURE SELF VISUALIZER

Priority: P2 — Advanced premium experience

BE-060 — Visualizer experience

* Choose identity.
* Choose scenario.
* Select visual style.
* Generate visualization.
* Save to identity.
* Review previous visualizations.

BE-061 — Personal photo integration

* Optional photo selection.
* Explicit consent.
* Secure transmission where required.
* Preserve identity where technically possible.
* Clearly label generated images.
* Delete source photos and generated content.

BE-062 — Scenario library

Initial scenarios:

* Executive leadership.
* Public speaking.
* Professional presentation.
* Entrepreneurship.
* Creative performance.
* Personal achievement.

BE-063 — Visualizer credits and cost management

* Configure generation credits.
* Track usage.
* Control provider costs.
* Handle generation failures.
* Provide regeneration controls.

Acceptance:

* Images are clearly identified as AI-generated.
* No future-outcome guarantees.
* No appearance-ranking mechanics.
* User can delete all visual content.

PHASE 7 — UNIFIED IDENTITY EXPERIENCE

Priority: P2 — Product differentiation

BE-070 — Unified identity timeline

Bring together:

* Identity definitions.
* Script versions.
* Original voice recordings.
* Generated voice audio.
* Mirror sessions.
* Visualizations.
* Reflections.

BE-071 — Identity evolution

* Compare previous and current scripts.
* Update desired traits.
* Identify behavioral observations.
* Revise identity narratives.
* Maintain version history.

BE-072 — Scenario rehearsal

* Prepare for specific events.
* Create situation-specific scripts.
* Rehearse responses.
* Practice challenging conversations.
* Reflect on actual outcomes.

BE-073 — Connected personal experience

A complete experience should connect:

Identity → Script → Voice → Mirror → Visualization → Real-world behavior → Reflection → Evolving identity.

Acceptance:

* Features are connected through a coherent identity model.
* Users can move naturally between experiences.
* No duplicated or disconnected content models.

⸻

RELEASE PRIORITY SUMMARY

Phase	Priority	Milestone
0. Baseline	P0	Verified implementation
1. Core product	P0	Functional application
2. App Store	P0	1.0 submitted
3. Subscriptions	P1	Monetization
4. Voice cloning	P1	Personal AI voice
5. Mirror Mode	P1	Signature interaction
6. Visualizer	P2	Visual identity
7. Unified experience	P2	Full product vision

EXECUTION RULES

1. Work sequentially through P0.
2. Do not start advanced premium features while P0 release blockers remain.
3. Preserve extension points for future functionality.
4. Avoid premature backend development.
5. Keep the app usable without accounts.
6. Record actual test evidence.
7. Update this backlog as work is completed.
8. Every completed ticket must include implementation references and test evidence.
9. Do not mark work complete because code was written; verify actual behavior.
10. Once the 1.0 submission is complete, resume from P1.

Immediate assignment: Audit the existing implementation, establish the true remaining P0 work, and execute through App Store submission. Do not restart completed work or rebuild functioning components without evidence of a problem.

My recommended execution discipline

One thing I’d make explicit to your agent: P0 is a release train, not an invitation to build everything in the backlog.

BECOME 1.0

First objective

Native identity creation, scripts, recording, audio, listening, privacy, and App Store submission.

BECOME 1.1+

After submission

StoreKit, subscriptions, voice cloning, Mirror Mode, visualizer, and deeper identity evolution.

I’d have the agent maintain a simple ticket ledger with not started / in progress / blocked / verified complete, implementation references, and test evidence.

That way we can keep moving toward submission without losing the larger product vision.

⸻

TICKET LEDGER

Updated 2026-12-24. “Verified” means it was seen working in the running app on an iOS 26 Simulator, or proven by an automated test. Nothing here has run on a physical iPhone yet.

Evidence: **J** `e2e/journey.yaml` · **D** `e2e/denied.yaml` · **L** `listing/` flows and `e2e/large-text.yaml` · **S** `e2e/small/` on a small iPhone · **V** `e2e/voice.yaml` · **M** `e2e/mirror.yaml` · **T** `tests/` (43 tests, including the real speech model). J, D, L, S, V and M all passed in [this run](https://github.com/rkendel1/become/actions/runs/51659556830). The unsigned device archive was last built in [this one](https://github.com/rkendel1/become/actions/runs/51643955978); two small fixes to the app’s code came after it.

| Ticket | Status | Where | Evidence, and what is missing |
| --- | --- | --- | --- |
| BE-001 Audit | Verified | `README.md` | The Simulator build and an unsigned device archive both compile |
| BE-002 Scope freeze | Verified | this file | No Phase 3+ work was started before 1.0 was submitted |
| BE-003 Design system | In progress | `native/ui/` | L: light, dark, very large text. S: a small iPhone. Missing: a VoiceOver pass |
| BE-010 First launch | Verified | `native/screens/tabs.tsx` | J: no account, no permission until it is needed |
| BE-011 Identities | Verified | `native/screens/identity.tsx` | J: create, relaunch. S: renamed, kept after a restart, deleted without its scripts |
| BE-012 Guided creation | Verified | `native/screens/identity.tsx` | J: answered and skipped questions |
| BE-013 Scripts | Verified | `native/screens/script.tsx`, `shared/compose.ts` | J: draft. D: write your own. T: all modes and lengths. Drafts are assembled on the phone; there is no AI. S: a different draft, and an earlier version put back |
| BE-014 Recording | In progress | `native/lib/studio.ts` | J: record, pause, resume, review. D: microphone refused. T: cut-off files. Missing: a phone call or real interruption |
| BE-015 Production | Verified | `shared/audio.ts` | J: mix. T: length, levels, fades, loops. The sounds are original |
| BE-016 Listening | In progress | `native/lib/player.ts` | J: playback continues while locked. S: the sleep timer stops partway through. Missing: lock-screen buttons, headphones |
| BE-017 Routines | In progress | `shared/routines.ts`, `native/lib/reminders.ts` | J: create. T: schedule. Missing: a reminder seen arriving |
| BE-018 Reflection | Verified | `native/screens/you.tsx` | J: write. S: edit and delete |
| BE-019 Privacy and data | Verified | `shared/store.ts`, `shared/export.ts` | J: delete account, delete everything. T: deleted words are gone from the files. S: export reaches the share sheet |
| BE-020 Branding | Verified | `native/assets/`, `native/native.json` | Icon, name and bundle ID are in the build |
| BE-021 Metadata | In progress | `docs/app-store.md` | Written. The URLs need a deployed server; the policy and terms need a legal name and review |
| BE-022 Compliance | In progress | `native/host/app.config.js` | Answers written. The encryption answer is the owner’s |
| BE-023 Pictures | Verified | `docs/listing/` | Six at 1320 × 2868, from real screens |
| BE-024 QA | In progress | `e2e/`, `tests/` | The full journey passes on a Simulator. Missing: a physical iPhone |
| BE-025 Distribution build | Done by the owner | `native/native.json` | Reported by the owner: signed and submitted. Not checked from here |
| BE-026 Submission | Submitted by the owner | `docs/app-store.md` | Reported by the owner. Apple’s decision is not known here |
| BE-030 Subscriptions | In progress | `shared/plans.ts`, `native/lib/plans.ts` | T: which plan someone has, from what the App Store reports: ended, refunded, grace, two at once, a change to come. Every purchase is Apple's, through StoreKit 2. Missing: products in App Store Connect, then buying, restoring and cancelling with a sandbox account on an iPhone |
| BE-031 Paywall | In progress | `native/screens/plans.tsx` | S, M: opens from a locked exercise, shows no price it was not given, and offers nothing to buy then. Missing: seen with real prices |
| BE-032 Usage and cost | In progress | `shared/plans.ts`, `native/lib/voice.ts` | Speech is made on the phone, so use costs nobody anything. T: the free 60 seconds. It is checked where the voice speaks, not only on the screen. Missing: running out seen on screen |
| BE-040 Voice provider | Verified | `shared/speech.ts` | The model runs behind one small interface. The same code runs on the phone (V) and in Node (T) |
| BE-041 Voice onboarding | Verified | `native/screens/voice.tsx`, `shared/voice.ts` | V: nothing records before they agree; sample, check, learn. T: poor samples are refused |
| BE-042 Voice generation | Verified | `native/lib/voice.ts` | V: a 16-paragraph script said, one paragraph said again in another style, mixed and played. Eight passages and the mix from one run were checked with a speech recognizer (nearly every word right) and a speaker model (0.42 to 0.70 alike; an unrelated voice 0.17). Missing: speed, memory and likeness on an iPhone |
| BE-043 Voice privacy | Verified | `native/screens/voice.tsx`, `shared/store.ts` | V: sample deleted, then the voice with all it said; the phone's folder is then as it was before. T: deleting only the voice keeps its passages marked |
| BE-050 Mirror | In progress | `native/screens/mirror.tsx` | M: everything but the picture, since a Simulator has no camera. Missing: the camera on an iPhone |
| BE-051 Guided exercises | Verified | `shared/mirror.ts` | M, T |
| BE-052 Teleprompter | Verified | `native/screens/mirror.tsx` | M: scrolling, by paragraph, size, speed, pause |
| BE-053 Speaking practice | Verified | `native/screens/mirror.tsx` | M: sound recorded, time speaking, playback, reflection, practiced again, deleted |
| BE-060 onward | Not started | | P2 |

Watch: once, in an early Simulator run, a typed name was saved as its first letter only. The cause was not found. Fields now also save what they show when they are left, and it did not recur in 13 later tries, 10 of them on a busy machine.
