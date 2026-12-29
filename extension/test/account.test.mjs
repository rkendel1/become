/**
 * The optional account from the extension, against BECOME's real backend (feltkit/, under `feltkit dev`).
 *
 * 1. FeltKit 0.6.13 as installed: the server refuses the extension (FeltKit's origin rule for apps that authenticate
 *    with their own hook; extension/FINDINGS.md). This test pins that: when it starts failing, FeltKit has changed.
 * 2. The same server with the proposed FeltKit change (extension/feltkit-proposal/), applied to a throwaway copy of
 *    FeltKit only: the whole account works from the extension. Create, back up, survive a browser restart, fail
 *    plainly offline and recover, restore on another browser profile, and learn that the account is gone after it was
 *    deleted elsewhere (BECOME's form of a credential that stopped working).
 *
 *   npm run test:extension
 */
import { after, afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { back, INSTANCE, launch, newProfile, openApp, root, seeText, startServer, tap, tapText, type, visible } from "./harness.mjs";

let server, browsers = [];
const start = async (profile = newProfile()) => { const b = await launch(profile); browsers.push(b); return Object.assign(b, { profile }); };
const closeBrowsers = async () => { for (const b of browsers) await b.context.close().catch(() => undefined); browsers = []; };
afterEach(closeBrowsers);
after(async () => { await closeBrowsers(); await server?.stop(); });

async function addIdentity(page, name) {
  await tapText(page, "Identities");
  await page.getByRole("button", { name: /New identity|Create an identity/ }).filter({ visible: true }).first().click();
  await type(page, "identity-name", name);
  await tap(page, "identity-next");
  await seeText(page, "What qualities are you practicing?");
  await back(page);
  await tapText(page, "Home");
}
const toAccount = async (page) => { await tap(page, "settings"); await tap(page, "account"); };

afterEach(async () => { await server?.stop(); server = undefined; });

test("FeltKit 0.6.13: the server refuses the extension, plainly, and nothing on this browser changes", async () => {
  server = await startServer({ proposal: false });
  const b = await start(), page = await openApp(b);
  await addIdentity(page, "Kept locally");
  await toAccount(page);
  await tap(page, "create-account");
  await seeText(page, "Cross-site request refused.");
  await visible(page, "create-account"); // no recovery code was kept: an account nobody can delete is never left behind
  assert.equal(await page.evaluate(() => chrome.storage.local.get(null).then((all) => Object.keys(all).filter((k) => k.startsWith("secure:become.recovery-code")).length)), 0);
});

test("with the proposed FeltKit change: the whole account works from the extension", async () => {
  server = await startServer({ proposal: true });

  // This browser: words, then an account, which backs them up.
  const a = await start(); let page = await openApp(a);
  await addIdentity(page, "Ada, in her own words");
  await toAccount(page);
  await tap(page, "create-account");
  await seeText(page, /Your account is ready/);
  const code = (await page.getByTestId("recovery-code").filter({ visible: true }).first().innerText()).trim();
  assert.match(code, /^([0-9A-Z]{4}-){7}[0-9A-Z]{4}$/);
  await seeText(page, /Last saved/);

  // A browser restart: the code is still held (chrome.storage.local), and the account still answers.
  await a.context.close();
  const a2 = await start(a.profile); page = await openApp(a2, { wait: "settings" });
  await toAccount(page);
  assert.equal((await page.getByTestId("recovery-code").filter({ visible: true }).first().innerText()).trim(), code);

  // Offline: words can still be written; the backup says plainly that it cannot reach the server. Back online, it
  // saves them: the other profile below must find them.
  await a2.context.setOffline(true);
  await back(page); await back(page);
  await addIdentity(page, "Written offline");
  await toAccount(page);
  await tap(page, "backup-now");
  await seeText(page, /could not reach its server/);
  await a2.context.setOffline(false);
  await tap(page, "backup-now");
  await page.getByText(/could not reach its server/).filter({ visible: true }).waitFor({ state: "hidden", timeout: 15_000 });
  await page.getByTestId("backup-now").filter({ visible: true }).first().waitFor();
  await page.waitForFunction(() => !document.querySelector('[data-testid="backup-now"][aria-busy="true"]'));

  // Another browser profile, as another device: the code brings the words back.
  const b = await start(), other = await openApp(b);
  await toAccount(other);
  await tap(other, "have-code");
  await type(other, "recovery-input", code);
  await tap(other, "restore");
  await visible(other, "recovery-code", 20_000);
  await back(other); await back(other); // Account, Settings
  await tapText(other, "Identities");
  await visible(other, "identity-Ada, in her own words");
  await visible(other, "identity-Written offline");

  // Deleted there: here, the account no longer exists, and this browser is told so.
  await tapText(other, "Home"); await toAccount(other);
  await tap(other, "delete-account");
  await seeText(other, /Your account was deleted/);
  await tap(page, "backup-now");
  await seeText(page, "This account does not exist.");
});

test("what the proposal trusts, exactly: this extension's ID, and nothing else that FeltKit 0.6.13 refuses", async () => {
  const id = JSON.parse(readFileSync(join(root, "extension", "identity.json"), "utf8")).id;
  const ask = async (origin) => (await fetch(`${INSTANCE}/api/mutation/account:create`, { method: "POST", headers: { "content-type": "application/json", "x-become-account-key": randomBytes(32).toString("base64url"), ...(origin ? { origin } : {}) }, body: '{"args":{}}' })).status;
  const cases = [undefined, `chrome-extension://${id}`, `chrome-extension://${"b".repeat(32)}`, "https://elsewhere.example", "null"];
  for (const proposal of [false, true]) {
    server = await startServer({ proposal });
    const got = []; for (const origin of cases) got.push(await ask(origin));
    assert.deepEqual(got, proposal ? [200, 200, 403, 403, 403] : [200, 403, 403, 403, 403], proposal ? "with the proposal" : "FeltKit 0.6.13");
    await server.stop(); server = undefined;
  }
});
