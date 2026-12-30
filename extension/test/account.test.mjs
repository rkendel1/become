/**
 * The optional account from the extension, against BECOME's real backend (feltkit/, under `feltkit dev`) and the
 * FeltKit installed in this project. BECOME's declaration names its extension in `auth.trustedOrigins`.
 *
 * - FeltKit with `auth.trustedOrigins`: the whole account works from the extension. Create, back up, survive a browser
 *   restart, fail plainly offline and recover, restore on another browser profile, delete, and learn that the account is
 *   gone after it was deleted elsewhere. An extension with any other ID is still refused.
 * - FeltKit 0.6.13 (BECOME's pin), which ignores the declaration: the server refuses the extension, plainly, and
 *   nothing on this browser changes.
 * Which of the two applies is read from the installed FeltKit's public types; the tests of the other are skipped and
 * say why.
 *
 *   npm run test:extension
 */
import { after, afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { back, EXTENSION, feltkitTrustsOrigins, feltkitVersion, INSTANCE, launch, newProfile, openApp, root, seeText, startServer, tap, tapText, type, visible } from "./harness.mjs";

const TRUSTS = feltkitTrustsOrigins();
const WITHOUT = TRUSTS && `FeltKit ${feltkitVersion()} has auth.trustedOrigins`;
const WITH = !TRUSTS && `FeltKit ${feltkitVersion()} has no auth.trustedOrigins`;
console.log(`# FeltKit ${feltkitVersion()}: ${TRUSTS ? "has" : "does not have"} auth.trustedOrigins`);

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

test("without trusted origins in FeltKit: the server refuses the extension, plainly, and nothing on this browser changes", { skip: WITHOUT }, async () => {
  server = await startServer();
  const b = await start(), page = await openApp(b);
  await addIdentity(page, "Kept locally");
  await toAccount(page);
  await tap(page, "create-account");
  await seeText(page, "Cross-site request refused.");
  await visible(page, "create-account"); // no recovery code was kept: an account nobody can delete is never left behind
  assert.equal(await page.evaluate(() => chrome.storage.local.get(null).then((all) => Object.keys(all).filter((k) => k.startsWith("secure:become.recovery-code")).length)), 0);
});

test("with trusted origins: create, back up, restart, offline, restore elsewhere, delete", { skip: WITH }, async () => {
  server = await startServer();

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

test("on the server's real request path: an origin is never a credential, and only BECOME's own extension is trusted", async () => {
  const id = JSON.parse(readFileSync(join(root, "extension", "identity.json"), "utf8")).id;
  const ask = async (origin, key = randomBytes(32).toString("base64url")) => (await fetch(`${INSTANCE}/api/mutation/account:create`, { method: "POST", headers: { "content-type": "application/json", ...(key ? { "x-become-account-key": key } : {}), ...(origin ? { origin } : {}) }, body: '{"args":{}}' })).status;
  server = await startServer();
  const cases = [undefined, `chrome-extension://${id}`, `chrome-extension://${"b".repeat(32)}`, "https://elsewhere.example", "null", `chrome-extension://${id}/`];
  const got = []; for (const origin of cases) got.push(await ask(origin));
  assert.deepEqual(got, TRUSTS ? [200, 200, 403, 403, 403, 403] : [200, 403, 403, 403, 403, 403]);
  if (TRUSTS) {
    // From the trusted origin, no key or a malformed one is nobody, and creating an account needs somebody.
    assert.equal(await ask(`chrome-extension://${id}`, null), 401);
    assert.equal(await ask(`chrome-extension://${id}`, "not-a-key"), 401);
  }
});

test("another extension, in the same browser, is refused: the trust is in BECOME's ID, not in being an extension", { skip: WITH }, async () => {
  server = await startServer();
  // The same build without its key: Chrome gives it another ID, so its requests carry another Origin.
  const copy = mkdtempSync(join(tmpdir(), "become-other-extension-"));
  cpSync(EXTENSION, copy, { recursive: true });
  const manifest = JSON.parse(readFileSync(join(copy, "manifest.json"), "utf8"));
  delete manifest.key;
  writeFileSync(join(copy, "manifest.json"), JSON.stringify(manifest));
  const b = await launch(newProfile(), { extension: copy }); browsers.push(b);
  assert.notEqual(b.id, JSON.parse(readFileSync(join(root, "extension", "identity.json"), "utf8")).id);
  const page = await openApp(b);
  await toAccount(page);
  await tap(page, "create-account");
  await seeText(page, "Cross-site request refused.");
  await visible(page, "create-account");
});
