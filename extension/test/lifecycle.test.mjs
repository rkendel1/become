/**
 * What an extension goes through that an iPhone app does not, or not in the same way: its page closed at any moment,
 * its service worker stopped by Chrome, the browser restarted, two of its pages open at once, the network gone, a
 * permission refused. Real Chromium, the built extension, no mocks.
 *
 *   npm run test:extension
 */
import { after, afterEach, before, test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { back, launch, newProfile, openApp, seeText, stopServiceWorker, storedText, tap, tapText, type, visible, workerStartedAt } from "./harness.mjs";

let profile, browser;
/** A failed test must not leave its page holding BECOME's folder for the next one. */
const closeAll = async () => { for (const p of browser?.context.pages() ?? []) await p.close().catch(() => undefined); };
before(async () => { profile = newProfile(); browser = await launch(profile); });
after(async () => { await browser?.context.close(); });
afterEach(closeAll);

/** Through BECOME's own screens: name an identity and continue, which commits it. Returns once it is shown as saved. */
async function addIdentity(page, name) {
  await tapText(page, "Identities");
  const add = page.getByRole("button", { name: /New identity|Create an identity/ }).filter({ visible: true }).first();
  await add.click();
  await type(page, "identity-name", name);
  await tap(page, "identity-next");
  await seeText(page, "What qualities are you practicing?"); // shown only after the commit
}
const names = (page) => page.getByTestId(/^identity-Person /).filter({ visible: true }).allInnerTexts();

test("closed straight after each change, eight times: every change is there", async () => {
  for (let i = 1; i <= 8; i++) {
    const page = await openApp(browser, { wait: "settings" });
    await addIdentity(page, `Person ${i}`);
    await page.close(); // at once: no grace period for the disk
  }
  const page = await openApp(browser, { wait: "settings" });
  await tapText(page, "Identities");
  for (let i = 1; i <= 8; i++) await visible(page, `identity-Person ${i}`);
  assert.deepEqual(page.problems, []);
  await page.close();
});

test("two pages of the extension at once: the second says so and changes nothing", async () => {
  const first = await openApp(browser, { wait: "settings" });
  const second = await openApp(browser, { wait: null });
  await seeText(second, "BECOME is open in another window");
  await first.close();
  await tapText(second, "Try again");
  await visible(second, "settings");
  await tapText(second, "Identities");
  await visible(second, "identity-Person 8");
  await second.close();
});

test("the service worker stopped: the app does not need it, and a reminder still arrives and is set for next week", async () => {
  const page = await openApp(browser, { wait: "settings" });
  const firstWorker = await workerStartedAt(page);
  assert.ok(await stopServiceWorker(browser, page), "Chrome reports the worker stopped");
  await addIdentity(page, "Person 9"); // the page works with no worker running
  // A reminder as notifications.ts writes it, due in a moment; only the stopped worker can show it.
  const name = await page.evaluate(async () => {
    const name = `become-reminder:test-${Date.now()}`, now = new Date();
    await chrome.storage.local.set({ [`reminder:${name}`]: { routineId: "none", title: "Morning", body: "Your recording is ready when you are.", weekday: now.getDay() + 1, hour: now.getHours(), minute: now.getMinutes() } });
    await chrome.alarms.create(name, { when: Date.now() + 1000 });
    return name;
  });
  let shown = {};
  for (let i = 0; i < 90 && !shown[name]; i++) { await page.waitForTimeout(1000); shown = await page.evaluate(() => chrome.notifications.getAll()); }
  assert.ok(shown[name], "Chrome restarted the worker for the alarm, and it showed the reminder");
  const next = await page.evaluate((n) => chrome.alarms.get(n), name);
  assert.ok(next && next.scheduledTime > Date.now() + 6 * 24 * 3600_000, "and set it again for next week");
  assert.ok((await workerStartedAt(page)) > firstWorker, "a new worker, not the stopped one, did it");
  await page.evaluate((n) => chrome.alarms.clear(n), name);
  await page.close();
});

test("the browser restarted: everything is still there", async () => {
  await browser.context.close();
  browser = await launch(profile);
  const page = await openApp(browser, { wait: "settings" });
  await tapText(page, "Identities");
  for (let i = 1; i <= 9; i++) await visible(page, `identity-Person ${i}`);
  await page.close();
});

test("deleting an identity takes its words out of storage, not only off the screen", async () => {
  const page = await openApp(browser, { wait: "settings" });
  assert.match(await storedText(page), /Person 3"/);
  await tapText(page, "Identities");
  await tap(page, "identity-Person 3");
  await tapText(page, "Delete identity");
  assert.match(page.dialogs.at(-1), /Delete “Person 3”/);
  await page.getByTestId("identity-Person 3").filter({ visible: true }).waitFor({ state: "detached", timeout: 10_000 }).catch(() => undefined);
  await page.waitForTimeout(500);
  assert.doesNotMatch(await storedText(page), /Person 3"/, "FeltDB compacted: the name is in none of its files");
  // Below IndexedDB: Chrome's own files for it (LevelDB). Reported, not asserted: the browser decides when it compacts.
  const leveldb = join(profile, "Default", "IndexedDB");
  const files = readdirSync(leveldb, { recursive: true }).map((f) => join(leveldb, String(f))).filter((f) => statSync(f).isFile());
  const holding = files.filter((f) => readFileSync(f).includes("Person 3\""));
  console.log(`# Chrome's IndexedDB files still holding the deleted name right after deletion: ${holding.length} of ${files.length}`);
  await page.close();
});

test("the network gone: everything BECOME keeps works the same", async () => {
  await browser.context.setOffline(true);
  const page = await openApp(browser, { wait: "settings" });
  await addIdentity(page, "Offline person");
  await page.close();
  await browser.context.setOffline(false);
  const again = await openApp(browser, { wait: "settings" });
  await tapText(again, "Identities");
  await visible(again, "identity-Offline person");
  await again.close();
});

test("the microphone refused: a plain explanation, a way to change it, and the script is kept", async () => {
  const refused = await launch(newProfile(), { microphone: "deny" });
  try {
    const page = await openApp(refused);
    await tapText(page, "Studio");
    await page.getByRole("button", { name: /New script/ }).filter({ visible: true }).first().click();
    await tap(page, "write-own");
    await type(page, "script-body", "I say one true thing today.");
    await tap(page, "record");
    await tap(page, "start-recording");
    await seeText(page, /BECOME cannot use the microphone/, 15_000);
    const opened = refused.context.waitForEvent("page", { timeout: 10_000 }).catch(() => null);
    await tapText(page, "Open Settings");
    const settings = await opened;
    assert.ok(settings, "Open Settings opened a tab");
    assert.match(settings.url(), /^chrome:\/\/settings\/content\/siteDetails\?site=chrome-extension/);
    await back(page);
    await seeText(page, "I say one true thing today.");
  } finally { await refused.context.close(); }
});
