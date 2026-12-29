/**
 * M3 (extension/CONVERGENCE.md): recordings kept by the artifact's host (feltkit/audio.ts), through the `.app`
 * frontend (extension/runtime/app/artifact-state.ts). On `appboundry run`, in Chromium with its fake microphone: record a
 * take, keep it, mix it with a background sound, play it; the host holds both recordings; a reload brings them back from
 * the host and the recording plays again. In the extension: a recording through a file link into the browser host's
 * object store, and back after reopening (the second test).
 *
 * AB is rkendel1/appboundry's packages/appboundry-browser at branch claude/keen-rubin-25sonk (the object store and
 * appboundry run's media-src), with its host built (pnpm --filter @appport/appboundry-host build) and its extension built
 * (node scripts/build-extension.mjs).
 *
 *   node extension/build.mjs --app-frontend --out dist/app-frontend && node extension/m0/build-app.mjs
 *   APP=dist/m0/become.app AB=../appboundry/packages/appboundry-browser node --test --test-concurrency=1 extension/m3/m3.e2e.cjs
 *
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

test("on appboundry run: a recording is made, mixed and played, kept by the host, and back after a reload", { skip }, async (t) => {
  const host = path.join(AB, "..", "appboundry-host", "dist", "bin.js"), state = mkdtempSync(path.join(tmpdir(), "become-m3-"));
  const env = { ...process.env }; for (const k of ["FELTDB_URL", "FELTDB_APPLICATION_ID", "FELTDB_ENVIRONMENT", "FELTDB_TOKEN"]) delete env[k];
  const admin = (...a) => execFileSync(process.execPath, [host, "admin", ...a, "--state", state], { env, encoding: "utf8" });
  admin("bootstrap", "--operator", "op", "--artifact", APP, "--feltdb", "local");
  admin("users", "add", "person-1", "--role", "person");
  const token = admin("sessions", "issue", "--user", "person-1").match(/ab[a-z]_[A-Za-z0-9_-]{20,}/)[0];
  const run = spawn(process.execPath, [host, "run", APP, "--state", state, "--port", "4473", "--feltdb", "local"], { env, stdio: "ignore" });
  const browser = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
  try {
    for (let i = 0; i < 100; i++) { try { await fetch("http://127.0.0.1:4473/api/session"); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }
    const call = async (kind, name, args = {}) => { const r = await (await fetch(`http://127.0.0.1:4473/api/${kind}/${name}`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ args }) })).json(); if (!r.ok) throw new Error(r.error.message); return r.value; };
    const context = await browser.newContext({ viewport: { width: 420, height: 800 }, extraHTTPHeaders: { authorization: `Bearer ${token}` }, permissions: ["microphone"] });
    const page = await context.newPage();
    const errors = []; page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error") t.diagnostic(`console: ${m.text().slice(0, 300)}`); });
    t.after(async () => { if (process.env.M3_SHOT && !page.isClosed()) await page.screenshot({ path: process.env.M3_SHOT }).catch(() => undefined); });
    const shown = (id) => page.getByTestId(id).filter({ visible: true }).first();
    await page.goto("http://127.0.0.1:4473/");

    // A script to read.
    await shown("first-identity").click();
    await shown("identity-name").fill("The calm leader");
    await shown("identity-next").click();
    await shown("identity-finish").click();
    await shown("write-script").click();
    await shown("draft").click();
    // Record, pause, resume, finish, keep.
    await shown("record").click();
    await shown("start-recording").click();
    await shown("timer").waitFor({ timeout: 15_000 });
    await page.waitForTimeout(1500);
    await shown("pause").click();
    await page.getByText("Resume").first().waitFor();
    await shown("pause").click();
    await page.waitForTimeout(2500);
    await shown("finish").click();
    await shown("keep").waitFor({ timeout: 20_000 });
    await shown("keep").click();
    // Mix with a background sound, and play.
    await shown("make-recording").waitFor({ timeout: 20_000 });
    await shown("chip-shore").click();
    await shown("make-recording").click();
    await shown("player-title").waitFor({ timeout: 60_000 });
    const at = () => shown("scrub-label").innerText();
    const before = await at(); await page.waitForTimeout(2500);
    assert.notEqual(await at(), before, "playback moves on");

    // The host holds both: the take and the finished recording, complete.
    await page.waitForTimeout(1500);
    const kept = await call("query", "audio:list");
    t.diagnostic(`host holds: ${JSON.stringify(kept)}`);
    assert.equal(kept.length, 2, "a take and a finished recording");
    assert.ok(kept.every((r) => r.parts === r.count));
    const sessions = (await call("query", "store:all", { collection: "session" })).map((v) => JSON.parse(v));
    assert.equal(sessions.length, 1);
    assert.ok(kept.some((r) => r.name === sessions[0].file), "the recording's file is the one its record names");

    // A reload: the page has nothing of its own; the recording comes back from the host and plays.
    await page.reload();
    await page.getByText("Listen", { exact: true }).filter({ visible: true }).first().click({ timeout: 30_000 });
    const row = page.getByRole("button", { name: new RegExp(`^${sessions[0].title}`) }).filter({ visible: true }).first();
    await row.click({ timeout: 30_000 });
    await shown("player-title").waitFor({ timeout: 20_000 });
    const again = await at(); await page.waitForTimeout(2500);
    assert.notEqual(await at(), again, "the reloaded recording plays");
    assert.deepEqual(errors, []);
  } finally { if (process.env.M3_SHOT) await browser.contexts()[0]?.pages()[0]?.screenshot({ path: process.env.M3_SHOT }).catch(() => undefined); await browser.close(); run.kill(); }
});

/**
 * In the extension (AppBoundry's browser host with its object store): a recording's bytes go from the frontend through
 * the frame's bridge into the store by a file link, FeltKit's protocol as BECOME's frontend speaks it (artifact-state.ts,
 * with FeltKit's client): begin, PUT to the store's presigned URL, complete, attach. After the application is closed and
 * opened again, the recording is listed as one file and its download link gives back the same bytes. The microphone is not
 * used: the frame has no microphone delegation yet (M4).
 */
test("in the extension: a 5 MB recording goes through a file link into the host's object store, and comes back after reopening", { skip }, async (t) => {
  const { launchExtension, install, openApp } = require(path.join(AB, "test/e2e/harness.cjs"));
  const ext = await launchExtension();
  try {
    await install(ext, APP);
    let app = await openApp(ext, "become");
    for (let i = 0; i < 40 && !app.frame(); i++) await app.page.waitForTimeout(250);
    await app.frame().getByTestId("first-identity").filter({ visible: true }).first().waitFor({ timeout: 30_000 });
    const SIZE = 5 * 1024 * 1024 + 44;
    const sent = await app.frame().evaluate(async (size) => {
      const call = async (kind, name, args) => { const r = await (await fetch(`/api/${kind}/${name}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ args }) })).json(); if (!r.ok) throw new Error(`${name}: ${r.error.code} ${r.error.message}`); return r.value; };
      const post = async (url, body) => (await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).json();
      const bytes = new Uint8Array(size);
      for (let i = 0; i < size; i++) bytes[i] = (i * 2654435761) >>> 24;
      const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
      const checksum = `sha256:${Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("")}`;
      const started = performance.now();
      const link = await call("mutation", "audio:uploadLink", { name: "take-1.wav", size });
      const begin = await post(link.url, { size, contentType: "audio/wav", name: "take-1.wav", checksum });
      if (begin.mode !== "direct") throw new Error(`begin: ${JSON.stringify(begin)}`);
      const put = await fetch(begin.upload.url, { method: begin.upload.method, headers: begin.upload.headers, body: bytes });
      const done = await post(begin.complete.url, {});
      if (!done.ok) throw new Error(`complete: ${JSON.stringify(done)}`);
      await call("mutation", "audio:attach", { name: "take-1.wav", fileId: done.file.id });
      const ms = Math.round(performance.now() - started);
      // The take that refers to it (BECOME deletes audio no take or recording refers to), and a stray file no record names.
      const now = Date.now();
      await call("mutation", "store:commit", { operations: [{ collection: "take", id: "take-1", value: JSON.stringify({ id: "take-1", created: now, updated: now, scriptId: "script-1", name: "Take 1", paragraph: null, file: "take-1.wav", seconds: 30, start: 0, end: 30 }) }] });
      const stray = new Uint8Array(1000);
      const strayLink = await call("mutation", "audio:uploadLink", { name: "stray.wav", size: stray.length });
      const strayBegin = await post(strayLink.url, { size: stray.length, contentType: "audio/wav" });
      await fetch(strayBegin.upload.url, { method: "PUT", headers: strayBegin.upload.headers, body: stray });
      await call("mutation", "audio:attach", { name: "stray.wav", fileId: (await post(strayBegin.complete.url, {})).file.id });
      return { listed: await call("query", "audio:list", {}), ms, put: put.status, uploadUrl: begin.upload.url, checksum };
    }, SIZE);
    assert.deepEqual(sent.listed.map((r) => r.name).sort(), ["stray.wav", "take-1.wav"]);
    t.diagnostic(`5 MB through the link: ${sent.ms} ms (PUT ${sent.put} to ${sent.uploadUrl.replace(/[A-Za-z0-9_-]{43}$/, "<token>")})`);
    assert.equal(sent.put, 200);
    assert.match(sent.uploadUrl, /^\/api\/objects\/[A-Za-z0-9_-]{43}$/);
    // The bytes are in the application's own object store, on the extension's origin; its FeltDB holds no copy of them.
    const stored = await app.page.evaluate(() => new Promise((resolve, reject) => {
      const open = indexedDB.open(`appboundry-objects:${window.boundry.applicationId}`);
      open.onerror = () => reject(open.error);
      open.onsuccess = () => { const all = open.result.transaction("objects").objectStore("objects").getAll(); all.onsuccess = () => resolve(all.result.map((o) => o.size)); };
    }));
    assert.deepEqual(stored.sort((a, b) => a - b), [1000, SIZE]);
    await app.page.close();

    app = await openApp(ext, "become");
    for (let i = 0; i < 40 && !app.frame(); i++) await app.page.waitForTimeout(250);
    await app.frame().getByTestId("first-identity").filter({ visible: true }).first().waitFor({ timeout: 30_000 });
    const back = await app.frame().evaluate(async () => {
      const call = async (kind, name, args) => { const r = await (await fetch(`/api/${kind}/${name}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ args }) })).json(); if (!r.ok) throw new Error(`${name}: ${r.error.code} ${r.error.message}`); return r.value; };
      // BECOME sends the stray file's deletion shortly after opening (artifact-state.ts): wait for it, up to 10 s.
      let listed = await call("query", "audio:list", {});
      for (let i = 0; i < 50 && listed.some((r) => r.name === "stray.wav"); i++) { await new Promise((r) => setTimeout(r, 200)); listed = await call("query", "audio:list", {}); }
      const link = await call("query", "audio:link", { name: "take-1.wav" });
      const started = performance.now();
      const response = await fetch(link.url);
      const bytes = new Uint8Array(await response.arrayBuffer());
      const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
      return { listed, status: response.status, type: response.headers.get("content-type"), size: bytes.length, ms: Math.round(performance.now() - started), checksum: `sha256:${Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("")}` };
    });
    t.diagnostic(`5 MB back through the link: ${back.ms} ms`);
    // The take's recording came back; the stray file was deleted by BECOME on opening, from the host as well.
    assert.deepEqual(back.listed, [{ name: "take-1.wav", parts: 1, count: 1, whole: true }]);
    const left = await app.page.evaluate(() => new Promise((resolve, reject) => {
      const open = indexedDB.open(`appboundry-objects:${window.boundry.applicationId}`);
      open.onerror = () => reject(open.error);
      open.onsuccess = () => { const all = open.result.transaction("objects").objectStore("objects").getAll(); all.onsuccess = () => resolve(all.result.map((o) => o.size)); };
    }));
    assert.deepEqual(left, [SIZE]);
    assert.equal(back.status, 200);
    assert.equal(back.type, "audio/wav");
    assert.equal(back.size, SIZE);
    assert.equal(back.checksum, sent.checksum);
    assert.deepEqual([...new Set(app.errors)].filter((e) => !/localhost:3000|ERR_FILE_NOT_FOUND|Content Security Policy/.test(e)), [], "no errors beyond the known M0 gaps (the account server address)");
  } finally { await ext.close(); }
});
