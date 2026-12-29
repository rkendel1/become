/**
 * The Simulator journey (e2e/journey.yaml), in the Chrome extension: the same app, the same steps and the same test
 * IDs. Identity, script, voice, mix, listening, routine, reflection, legal pages, a restart, and erasing everything.
 * The account is in account.test.mjs. Nothing is mocked: FeltDB's own file runtime runs in the page, its files in
 * IndexedDB; the microphone is Chromium's fake device.
 *
 *   npm run test:extension
 */
import { after, afterEach, before, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { back, launch, newProfile, openApp, root, seeText, storedText, tap, tapText, type, visible, writeShot } from "./harness.mjs";

const shots = join(root, "dist", "extension-shots");
mkdirSync(shots, { recursive: true });
let profile, browser, page;
const shot = async (name) => writeShot(shots, name, await page.screenshot());

before(async () => { profile = newProfile(); browser = await launch(profile); });
after(async () => { await browser?.context.close(); });
afterEach(async (t) => { if (t.passed === false && page && !page.isClosed()) { await shot(`failed-${t.name.slice(0, 40).replace(/\W+/g, "-")}`); console.log("page problems:", page.problems.slice(-10)); } });

test("an identity, in the person's own words", async () => {
  page = await openApp(browser);
  await shot("01-welcome");
  await tap(page, "first-identity");
  await type(page, "identity-name", "The calm leader");
  await type(page, "identity-description", "I am someone who leads with calm and says what is true.");
  await tap(page, "identity-next");
  await tap(page, "chip-Composure"); await tap(page, "chip-Curiosity");
  await tap(page, "identity-next");
  await type(page, "identity-behaviors", "I ask one more question before I decide");
  await tap(page, "identity-next");
  await type(page, "identity-challenges", "When I feel rushed, I slow my first sentence down");
  for (let i = 0; i < 4; i++) await tap(page, "identity-next");
  await visible(page, "identity-title");
  assert.equal(await page.getByTestId("identity-title").first().innerText(), "The calm leader");
  await shot("04-identity");
});

test("a script drafted from those words (shared/compose.ts, unchanged)", async () => {
  await tap(page, "write-script");
  await tap(page, "draft");
  await visible(page, "script-body");
  const body = await page.getByTestId("script-body").first().inputValue();
  assert.match(body, /I ask one more question before I decide/i, "the draft uses the person's own words");
  await shot("06-script");
});

test("recorded in the extension's own WAV recorder, paused and resumed, kept", async () => {
  await tap(page, "record");
  await visible(page, "start-recording");
  await tap(page, "start-recording");
  await visible(page, "timer", 15_000);
  await page.waitForTimeout(1500);
  await tap(page, "pause");
  await seeText(page, "Resume");
  await tap(page, "pause");
  await page.waitForTimeout(3000);
  await tap(page, "finish");
  await visible(page, "keep", 20_000);
  await shot("10-review");
  await tap(page, "keep");
  await visible(page, "make-recording", 20_000);
});

test("mixed with a background sound and played", async () => {
  await tap(page, "chip-shore");
  await tap(page, "chip-4");
  await shot("11-mix");
  await tap(page, "make-recording");
  await visible(page, "player-title", 60_000);
  await page.getByRole("button", { name: "Pause" }).first().waitFor({ timeout: 10_000 });
  const at = async () => page.getByTestId("scrub-label").first().innerText();
  const before = await at();
  await page.waitForTimeout(2500);
  assert.notEqual(await at(), before, "playback moves on");
  await shot("12-player");
  await tap(page, "close-player");
});

test("the tabs, a reflection and a routine", async () => {
  for (const tab of ["Listen", "Studio", "Identities", "Home"]) { await tapText(page, tab); await page.waitForTimeout(300); }
  await tap(page, "reflect");
  await type(page, "reflect-where", "I waited before answering in the planning meeting.");
  await tap(page, "save-reflection");
  await page.getByText(/Set a time to listen/).first().click();
  await tap(page, "save-routine");
  await visible(page, "settings");
  const alarms = await page.evaluate(() => chrome.alarms.getAll());
  assert.ok(alarms.some((a) => a.name.startsWith("become-reminder:")), "the routine's reminders are scheduled with chrome.alarms");
  await shot("19-home");
});

test("settings, exporting the words (the share sheet becomes a download), and the legal pages", async () => {
  await tap(page, "settings");
  const download = page.waitForEvent("download", { timeout: 15_000 });
  await tap(page, "export");
  const file = await download;
  assert.equal(file.suggestedFilename(), "BECOME, my words.txt");
  const text = readFileSync(await file.path(), "utf8");
  assert.match(text, /The calm leader/); assert.match(text, /planning meeting/);
  await tap(page, "privacy"); await visible(page, "legal-privacy"); await back(page);
  await tap(page, "terms"); await visible(page, "legal-terms"); await back(page);
});

test("everything is still there after the page is closed and opened again", async () => {
  await page.close();
  page = await openApp(browser, { wait: "play-primary" });
  await seeText(page, "The calm leader");
});

test("erasing everything leaves none of the words in storage", async () => {
  assert.match(await storedText(page), /calm leader/, "before: the words are there");
  await tap(page, "settings");
  await tap(page, "erase");
  await visible(page, "first-identity");
  assert.match(page.dialogs.at(-1), /Delete everything/i, "it asked first");
  await visible(page, "first-identity");
  const left = await storedText(page);
  for (const words of ["calm leader", "planning meeting", "one more question"]) assert.ok(!left.includes(words), `"${words}" is gone from IndexedDB`);
  await shot("25-erased");
  assert.deepEqual(page.problems.filter((p) => !/favicon|ERR_FILE_NOT_FOUND/.test(p)), [], "no errors in the page");
});
