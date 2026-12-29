/**
 * M1 (extension/CONVERGENCE.md): BECOME's records kept by the artifact itself (feltkit/store.ts), through the `.app`
 * frontend's `/api` (extension/runtime/app/artifact-state.ts). The same journey in both AppBoundry hosts, with the clock
 * fixed (the first draft is seeded by it), then the records each host keeps, read back through its own functions, are
 * compared.
 *
 *   node extension/build.mjs --app-frontend --out dist/app-frontend && node extension/m0/build-app.mjs
 *   APP=dist/m0/become.app AB=../appboundry/packages/appboundry-browser node --test --test-concurrency=1 extension/m1/m1.e2e.cjs
 *
 * AB's extension must include extension/m0/appboundry-frame-classic-scripts.patch until AppBoundry lands it (M0).
 * Unset FELTDB_URL / FELTDB_APPLICATION_ID / FELTDB_ENVIRONMENT / FELTDB_TOKEN first.
 */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { spawn, execFileSync } = require("node:child_process");
const { mkdtempSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { chromium } = require("playwright");

const APP = path.resolve(process.env.APP ?? "dist/m0/become.app");
const AB = process.env.AB && path.resolve(process.env.AB);
const skip = !AB && "set AB to rkendel1/appboundry's packages/appboundry-browser";
const CLOCK = new Date("2026-12-29T08:30:00Z");
const KINDS = ["identity", "script", "version", "reflection", "setting"];

/** Identity, a drafted script, a reflection, a legal page: BECOME's own screens and test IDs, no microphone. */
async function journey(frame) {
  const shown = (id) => frame.getByTestId(id).filter({ visible: true }).first();
  const tab = (name) => frame.getByText(name, { exact: true }).filter({ visible: true }).first().click();
  const back = () => frame.getByRole("link", { name: /back/i }).filter({ visible: true }).first().click();
  await shown("first-identity").waitFor({ timeout: 30_000 });
  await shown("first-identity").click();
  await shown("identity-name").fill("The calm leader");
  await shown("identity-description").fill("I am someone who leads with calm and says what is true.");
  await shown("identity-next").click();
  await shown("chip-Composure").click();
  await shown("identity-next").click();
  await shown("identity-behaviors").fill("I ask one more question before I decide");
  for (let i = 0; i < 5; i++) await shown("identity-next").click();
  await shown("identity-title").waitFor({ timeout: 10_000 });
  await shown("write-script").click();
  await shown("draft").click();
  const draft = await shown("script-body").inputValue();
  await back(); await back();
  await tab("Home");
  await shown("reflect").click();
  await shown("reflect-where").fill("I waited before answering in the planning meeting.");
  await shown("save-reflection").click();
  await shown("settings").click();
  await shown("privacy").click();
  await shown("legal-privacy").waitFor({ timeout: 10_000 });
  return { draft };
}

/** What a host keeps, without what differs by run (ids, times): the words and how they relate. */
async function records(call) {
  const out = {};
  for (const kind of KINDS) out[kind] = (await call("store:all", { collection: kind })).map((v) => JSON.parse(v));
  const name = Object.fromEntries(out.identity.map((i) => [i.id, i.name]));
  return {
    identity: out.identity.map(({ id, created, updated, ...rest }) => rest),
    script: out.script.map(({ id, created, updated, identityId, ...rest }) => ({ ...rest, identity: name[identityId] ?? null })),
    version: out.version.length,
    reflection: out.reflection.map(({ id, created, updated, identityId, ...rest }) => ({ ...rest, identity: name[identityId] ?? null })),
    setting: out.setting.map((s) => s.id).sort(),
  };
}

let fromExtension, fromRun;

test("in the extension: the journey's records are kept by the host, and survive a reload and a browser restart", { skip }, async () => {
  const { launchExtension, install, openApp } = require(path.join(AB, "test/e2e/harness.cjs"));
  const ext = await launchExtension();
  try {
    await install(ext, APP);
    await ext.context.clock.setFixedTime(CLOCK);
    let app = await openApp(ext, "become");
    for (let i = 0; i < 40 && !app.frame(); i++) await app.page.waitForTimeout(250);
    const { draft } = await journey(app.frame());
    // ArtifactHost.call answers { ok, value } | { ok: false, error }, as the person who installed it.
    const call = async (name, args) => { const r = await app.call(name, args); if (!r.ok) throw new Error(r.error.message); return r.value; };
    fromExtension = { draft, records: await records(call) };
    assert.equal(fromExtension.records.identity[0]?.name, "The calm leader");
    assert.equal(fromExtension.records.reflection.length, 1);
    // A reload: the frame starts again with nothing of its own, and the screens show what the host kept.
    await app.page.reload();
    for (let i = 0; i < 40 && !app.frame(); i++) await app.page.waitForTimeout(250);
    await app.frame().getByText("The calm leader").first().waitFor({ timeout: 20_000 });
    // A browser restart, on the same profile.
    await ext.restart();
    app = await openApp(ext, "become");
    for (let i = 0; i < 40 && !app.frame(); i++) await app.page.waitForTimeout(250);
    await app.frame().getByText("The calm leader").first().waitFor({ timeout: 20_000 });
    assert.deepEqual(await records(async (n, a) => (await app.call(n, a)).value), fromExtension.records, "the same records after the restart");
    // Erase, in the frame: confirm() reaches the person on AppBoundry's frame-fixes branch (allow-modals).
    const f = app.frame();
    app.page.on("dialog", (d) => void d.accept());
    await f.getByTestId("settings").filter({ visible: true }).first().click();
    await f.getByTestId("erase").filter({ visible: true }).first().click();
    await f.getByTestId("first-identity").filter({ visible: true }).first().waitFor({ timeout: 20_000 });
    for (const kind of KINDS) assert.deepEqual((await app.call("store:all", { collection: kind })).value, [], `${kind}: erased in the extension`);
    assert.deepEqual([...new Set(app.errors)].filter((e) => !/localhost:3000|ERR_FILE_NOT_FOUND|Content Security Policy/.test(e)), [], "no errors beyond the known M0 gaps");
  } finally { await ext.close(); }
});

test("on appboundry run: the same .app, the same journey, and the same records", { skip }, async () => {
  const host = path.join(AB, "..", "appboundry-host", "dist", "bin.js"), state = mkdtempSync(path.join(tmpdir(), "become-m1-"));
  const env = { ...process.env }; for (const k of ["FELTDB_URL", "FELTDB_APPLICATION_ID", "FELTDB_ENVIRONMENT", "FELTDB_TOKEN"]) delete env[k];
  const admin = (...a) => execFileSync(process.execPath, [host, "admin", ...a, "--state", state], { env, encoding: "utf8" });
  admin("bootstrap", "--operator", "op", "--artifact", APP, "--feltdb", "local");
  admin("users", "add", "person-1", "--role", "person");
  const token = admin("sessions", "issue", "--user", "person-1").match(/ab[a-z]_[A-Za-z0-9_-]{20,}/)[0];
  const run = spawn(process.execPath, [host, "run", APP, "--state", state, "--port", "4472", "--feltdb", "local"], { env, stdio: "ignore" });
  try {
    for (let i = 0; i < 100; i++) { try { await fetch("http://127.0.0.1:4472/api/session"); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }
    const call = async (name, args) => { const r = await (await fetch(`http://127.0.0.1:4472/api/${name.startsWith("store:all") ? "query" : "mutation"}/${name}`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ args }) })).json(); if (!r.ok) throw new Error(r.error.message); return r.value; };
    const browser = await chromium.launch();
    try {
      // The person, signed in: the page's requests carry their session, as a signed-in browser's would.
      const context = await browser.newContext({ viewport: { width: 420, height: 800 }, extraHTTPHeaders: { authorization: `Bearer ${token}` } });
      await context.clock.setFixedTime(CLOCK);
      const page = await context.newPage();
      page.on("dialog", (d) => void d.accept());
      await page.goto("http://127.0.0.1:4472/");
      const { draft } = await journey(page.mainFrame());
      fromRun = { draft, records: await records(call) };
      // Erase: confirmed here (window.confirm works over HTTP; the extension's frame ignores it, M0).
      await page.getByRole("link", { name: /back/i }).filter({ visible: true }).first().click();
      await page.getByTestId("erase").filter({ visible: true }).first().click();
      await page.getByTestId("first-identity").filter({ visible: true }).first().waitFor({ timeout: 20_000 });
      for (const kind of KINDS) assert.deepEqual(await call("store:all", { collection: kind }), [], `${kind}: erased`);
    } finally { await browser.close(); }
  } finally { run.kill(); }
});

test("both hosts kept the same records, and drafted the same script", { skip: skip || undefined }, (t) => {
  assert.ok(fromExtension && fromRun, "both journeys ran");
  const r = fromExtension.records;
  t.diagnostic(`compared: ${r.identity.length} identity (${JSON.stringify(r.identity[0]?.traits)}), ${r.script.length} script ("${r.script[0]?.title}", ${r.script[0]?.body.length} chars), ${r.version} versions, ${r.reflection.length} reflection, settings ${JSON.stringify(r.setting)}; draft "${fromExtension.draft.slice(0, 50)}…"`);
  assert.deepEqual(fromExtension.records, fromRun.records);
  assert.equal(fromExtension.draft, fromRun.draft);
});
