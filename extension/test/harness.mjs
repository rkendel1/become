/**
 * What the extension tests share: a real Chromium with the unpacked extension loaded, a real FeltKit instance of
 * BECOME's own backend (feltkit dev, in a throwaway copy so its state is the test's alone), and a few verbs that read
 * like the Simulator journey (e2e/journey.yaml).
 */
import { execFileSync, spawn } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

export const root = join(import.meta.dirname, "..", "..");
export const PORT = Number(process.env.BECOME_TEST_PORT ?? 3310);
export const INSTANCE = `http://localhost:${PORT}`;
export const EXTENSION = join(root, "dist", "extension-test");

/** BECOME's backend, unchanged, on its own port and its own empty FeltDB. */
export async function startServer({ proposal = process.env.BECOME_FELTKIT_PROPOSAL === "1" } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "become-server-"));
  for (const f of ["feltkit", "package.json", "tsconfig.json", "extension/identity.json"]) cpSync(join(root, f), join(dir, f), { recursive: true });
  if (!proposal) symlinkSync(join(root, "node_modules"), join(dir, "node_modules"));
  else {
    // Every package as installed, except a copy of FeltKit with the proposed change (extension/feltkit-proposal/).
    mkdirSync(join(dir, "node_modules", "@feltdb"), { recursive: true });
    for (const name of readdirSync(join(root, "node_modules"))) if (name !== "@feltdb") symlinkSync(join(root, "node_modules", name), join(dir, "node_modules", name));
    for (const name of readdirSync(join(root, "node_modules", "@feltdb"))) if (name !== "feltkit") symlinkSync(join(root, "node_modules", "@feltdb", name), join(dir, "node_modules", "@feltdb", name));
    cpSync(realpathSync(join(root, "node_modules", "@feltdb", "feltkit")), join(dir, "node_modules", "@feltdb", "feltkit"), { recursive: true });
    execFileSync(process.execPath, [join(root, "extension", "feltkit-proposal", "apply.mjs"), join(dir, "node_modules", "@feltdb", "feltkit")]);
  }
  const child = spawn(process.execPath, [join(dir, "node_modules", "@feltdb", "feltkit", "bin", "feltkit.js"), "dev", "--port", String(PORT)], { cwd: dir, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FORCE_COLOR: "0" } });
  let log = "";
  child.stdout.on("data", (d) => (log += d)); child.stderr.on("data", (d) => (log += d));
  const exited = new Promise((r) => child.once("exit", r));
  const stop = async () => { if (child.exitCode === null && child.signalCode === null) child.kill("SIGINT"); await exited; rmSync(dir, { recursive: true, force: true }); };
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) break; // e.g. the port is taken: never mistake another server for this one
    try { const r = await fetch(`${INSTANCE}/api/session`); if (r.ok && (await r.json()).application === "become" && /Ready in/.test(log)) return { stop, log: () => log }; } catch { /* not yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  child.kill();
  throw new Error(`feltkit dev did not start:\n${log}`);
}

export const newProfile = () => mkdtempSync(join(tmpdir(), "become-profile-"));

/** Chromium with the extension, in a profile that outlives this launch (closing it is a browser restart). */
export async function launch(profile, { microphone = "allow", extension = EXTENSION } = {}) {
  const args = [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`, "--use-fake-device-for-media-stream", ...(microphone === "allow" ? ["--use-fake-ui-for-media-stream"] : ["--deny-permission-prompts"]), "--autoplay-policy=no-user-gesture-required"];
  const context = await chromium.launchPersistentContext(profile, { channel: "chromium", headless: true, args, viewport: { width: 400, height: 760 } });
  let [worker] = context.serviceWorkers();
  worker ??= await context.waitForEvent("serviceworker", { timeout: 20_000 });
  const id = new URL(worker.url()).host;
  return { context, id, worker: () => context.serviceWorkers().find((w) => w.url().startsWith(`chrome-extension://${id}/`)) };
}

/** The side panel's page, opened as a tab (automation cannot click the toolbar button that opens the panel itself). */
export async function openApp(browser, { wait = "first-identity" } = {}) {
  const page = await browser.context.newPage();
  const problems = [];
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") problems.push(`console: ${m.text()}`); });
  // BECOME's confirmations are the browser's own dialog in the extension (runtime/react-native.ts): accepted, as a person
  // pressing the destructive button would. Each one is recorded, so a test can check it was asked.
  const dialogs = [];
  page.on("dialog", (d) => { dialogs.push(d.message()); void (d.type() === "confirm" ? d.accept() : d.dismiss()); });
  await page.goto(`chrome-extension://${browser.id}/sidepanel.html`);
  if (wait) await page.getByTestId(wait).first().waitFor({ timeout: 30_000 });
  return Object.assign(page, { problems, dialogs });
}

/** Screens under the top of the stack stay in the page, hidden: only what is on screen counts. */
const shown = (locator) => locator.filter({ visible: true }).first();
export const tap = (page, id) => shown(page.getByTestId(id)).click();
export const back = (page) => shown(page.getByRole("link", { name: /back/i })).click();
export const tapText = (page, text) => shown(page.getByText(text, { exact: true })).click();
export async function type(page, id, text) { const field = shown(page.getByTestId(id)); await field.click(); await field.fill(text); await field.blur(); }
export const visible = (page, id, timeout = 20_000) => shown(page.getByTestId(id)).waitFor({ timeout });
export const seeText = (page, text, timeout = 20_000) => shown(page.getByText(text)).waitFor({ timeout });

/** Every byte BECOME has in IndexedDB, read from the extension's own page, as text. */
export function storedText(page) {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const open = indexedDB.open("become-files");
    open.onsuccess = () => {
      const all = open.result.transaction("files").objectStore("files").getAll();
      all.onsuccess = () => resolve(all.result.map((v) => (v.data ? new TextDecoder().decode(v.data) : "")).join("\n"));
      all.onerror = () => reject(all.error);
    };
    open.onerror = () => reject(open.error);
  }));
}
export function storedNames(page) {
  return page.evaluate(() => new Promise((resolve) => { const open = indexedDB.open("become-files"); open.onsuccess = () => { const r = open.result.transaction("files").objectStore("files").getAllKeys(); r.onsuccess = () => resolve(r.result.map(String)); }; }));
}

/**
 * Stop the extension's service worker, as Chrome does when it is idle, through the DevTools protocol. Resolves once
 * Chrome reports it stopped (Playwright's worker handle does not notice, so the protocol's own status is the evidence).
 */
export async function stopServiceWorker(browser, page) {
  const cdp = await browser.context.newCDPSession(page);
  const states = [];
  cdp.on("ServiceWorker.workerVersionUpdated", (e) => { for (const v of e.versions) if (v.scriptURL.startsWith(`chrome-extension://${browser.id}/`)) states.push(v.runningStatus); });
  await cdp.send("ServiceWorker.enable");
  await cdp.send("ServiceWorker.stopAllWorkers");
  for (let i = 0; i < 50 && states.at(-1) !== "stopped"; i++) await new Promise((r) => setTimeout(r, 100));
  await cdp.detach();
  return states.at(-1) === "stopped";
}
/** When the running service worker started (background.ts answers "become:ping"). Asking starts one if none runs. */
export const workerStartedAt = (page) => page.evaluate(async () => (await chrome.runtime.sendMessage({ type: "become:ping" })).startedAt);

export function writeShot(dir, name, bytes) { writeFileSync(join(dir, `${name}.png`), bytes); }
