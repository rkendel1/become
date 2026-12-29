/**
 * M3 (extension/CONVERGENCE.md): recordings kept by the artifact's host (feltkit/audio.ts), through the `.app`
 * frontend (extension/runtime/app/artifact-state.ts). On `appboundry run`, in Chromium with its fake microphone: record a
 * take, keep it, mix it with a background sound, play it; the host holds both recordings; a reload brings them back from
 * the host and the recording plays again.
 *
 *   node extension/build.mjs --app-frontend --out dist/app-frontend && node extension/m0/build-app.mjs
 *   APP=dist/m0/become.app AB=../appboundry/packages/appboundry-browser node --test extension/m3/m3.e2e.cjs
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
    await page.getByText("The calm leader").first().waitFor({ timeout: 30_000 });
    await page.getByText("Listen", { exact: true }).filter({ visible: true }).first().click();
    await page.getByText(sessions[0].title).filter({ visible: true }).first().click();
    await shown("player-title").waitFor({ timeout: 20_000 });
    const again = await at(); await page.waitForTimeout(2500);
    assert.notEqual(await at(), again, "the reloaded recording plays");
    assert.deepEqual(errors, []);
  } finally { if (process.env.M3_SHOT) await browser.contexts()[0]?.pages()[0]?.screenshot({ path: process.env.M3_SHOT }).catch(() => undefined); await browser.close(); run.kill(); }
});
