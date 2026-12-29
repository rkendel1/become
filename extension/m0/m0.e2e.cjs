/**
 * M0 (extension/CONVERGENCE.md): one BECOME .app, its frontend being the React Native screens' web build, in both
 * AppBoundry hosts. What each test asserts is what was observed; gaps are asserted as gaps, so a fix shows as a failure
 * here to update.
 *
 * Needs:
 *   APP  BECOME's .app             node extension/build.mjs --app-frontend --out dist/app-frontend && node extension/m0/build-app.mjs
 *   AB   rkendel1/appboundry's packages/appboundry-browser, with appboundry-host and the extension built
 *        (pnpm install; pnpm --filter @appport/appboundry-host build; node scripts/build-extension.mjs)
 *
 *   APP=dist/m0/become.app AB=../appboundry/packages/appboundry-browser node --test extension/m0/m0.e2e.cjs
 *
 * Unset FELTDB_URL / FELTDB_APPLICATION_ID / FELTDB_ENVIRONMENT / FELTDB_TOKEN first: with them set, `appboundry run`
 * uses Managed FeltDB.
 */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { spawn, execFileSync } = require("node:child_process");
const { mkdtempSync, readFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { chromium } = require("playwright");

const APP = path.resolve(process.env.APP ?? "dist/m0/become.app");
const AB = process.env.AB && path.resolve(process.env.AB);
const skip = !AB && "set AB to rkendel1/appboundry's packages/appboundry-browser";

/** The same steps in both hosts, on BECOME's own screens and test IDs. Returns what was seen. */
async function journey(frame, page) {
  const shown = (id) => frame.getByTestId(id).filter({ visible: true }).first();
  const seen = {};
  await shown("first-identity").waitFor({ timeout: 30_000 });
  await shown("first-identity").click();
  await shown("identity-name").fill("The calm leader");
  await shown("identity-next").click();
  await frame.getByText("What qualities are you practicing?").first().waitFor({ timeout: 10_000 });
  await shown("identity-finish").click();
  seen.identity = await shown("identity-title").innerText();
  await shown("write-script").click();
  await shown("draft").click();
  seen.draft = await shown("script-body").inputValue();
  seen.iconFont = await frame.evaluate(() => [...document.fonts].filter((f) => /Material/.test(f.family)).map((f) => f.status).join(",") || "none");
  // Deleting asks first (native/ui/kit.tsx confirm → Alert → window.confirm).
  const dialogs = [];
  page.on("dialog", (d) => { dialogs.push(d.message()); void d.accept(); });
  await frame.getByRole("link", { name: /back/i }).filter({ visible: true }).first().click();
  await frame.getByText("Delete identity", { exact: true }).filter({ visible: true }).first().click();
  await page.waitForTimeout(1500);
  seen.confirmAsked = dialogs.length > 0;
  seen.deleted = !(await shown("identity-title").isVisible().catch(() => false));
  return seen;
}

test("in the extension: installs, renders in the sandboxed frame, and the screens work; gaps as observed", { skip }, async () => {
  const { launchExtension, install, openApp } = require(path.join(AB, "test/e2e/harness.cjs"));
  const ext = await launchExtension();
  try {
    assert.match(await install(ext, APP), /BECOME 1\.0\.0 installed/);
    const app = await openApp(ext, "become");
    for (let i = 0; i < 40 && !app.frame(); i++) await app.page.waitForTimeout(250);
    const seen = await journey(app.frame(), app.page);
    assert.equal(seen.identity, "The calm leader");
    assert.match(seen.draft, /\S/);
    // M0's frame gaps, fixed on AppBoundry's claude/browser-frame-fixes-1798512988 (485c478): deleting asks, and deletes.
    assert.equal(seen.confirmAsked, true, "confirm() reaches the person (allow-modals)");
    assert.equal(seen.deleted, true);
    // Still a gap there: expo-font writes `@font-face{src:url("/assets/…")}` with CSSStyleSheet.insertRule (or a text node
    // in its <style>), which the frame does not map, so the font 404s at the extension's origin.
    assert.notEqual(seen.iconFont, "loaded", "the icon font still does not load in the frame (insertRule)");
    // Persistence: since M1 the records are the artifact's (extension/m1/m1.e2e.cjs asserts reload and restart).
  } finally { await ext.close(); }
});

test("on appboundry run: the same .app, its functions as a host-session user, and the same screens over HTTP", { skip }, async () => {
  const host = path.join(AB, "..", "appboundry-host", "dist", "bin.js"), state = mkdtempSync(path.join(tmpdir(), "become-m0-"));
  const env = { ...process.env }; for (const k of ["FELTDB_URL", "FELTDB_APPLICATION_ID", "FELTDB_ENVIRONMENT", "FELTDB_TOKEN"]) delete env[k];
  const admin = (...a) => execFileSync(process.execPath, [host, "admin", ...a, "--state", state], { env, encoding: "utf8" });
  admin("bootstrap", "--operator", "op", "--artifact", APP, "--feltdb", "local");
  admin("users", "add", "person-1", "--role", "person");
  const token = admin("sessions", "issue", "--user", "person-1").match(/ab[a-z]_[A-Za-z0-9_-]{20,}/)[0];
  const run = spawn(process.execPath, [host, "run", APP, "--state", state, "--port", "4471", "--feltdb", "local"], { env, stdio: "ignore" });
  try {
    for (let i = 0; i < 100; i++) { try { await fetch("http://127.0.0.1:4471/api/session"); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }
    const call = async (fn) => (await (await fetch(`http://127.0.0.1:4471/api/${fn}`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: '{"args":{}}' })).json()).value;
    assert.deepEqual(await call("query/account:status"), { exists: false });
    assert.ok((await call("mutation/account:create")).createdAt);
    const browser = await chromium.launch();
    try {
      // Signed in as person-1: since M1 the records are the signed-in person's, kept by the artifact.
      const page = await browser.newPage({ viewport: { width: 420, height: 800 }, extraHTTPHeaders: { authorization: `Bearer ${token}` } });
      await page.goto("http://127.0.0.1:4471/");
      const seen = await journey(page.mainFrame(), page);
      assert.equal(seen.identity, "The calm leader");
      assert.equal(seen.iconFont, "loaded", "over HTTP the font's URL is real");
      assert.equal(seen.confirmAsked, true);
      assert.equal(seen.deleted, true);
    } finally { await browser.close(); }
  } finally { run.kill(); }
});

test("the artifact: one bundle, built by FeltKit's own artifact code, the frontend hashed in the manifest", () => {
  const manifest = JSON.parse(readFileSync(path.join(APP, "manifest.json"), "utf8"));
  const scripts = manifest.frontend.files.filter((f) => /\.js$/.test(f.path) && f.path.startsWith("_expo/"));
  assert.equal(scripts.length, 1, "EXPO_NO_BUNDLE_SPLITTING: no lazy chunk for the frame to miss");
  assert.equal(manifest.frontend.entry, "index.html");
  assert.ok(manifest.functions.some((f) => f.name === "account:create"));
});
