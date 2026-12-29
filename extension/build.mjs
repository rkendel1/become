/**
 * BECOME as a Chrome (Manifest V3) extension: the same React Native app the iPhone runs, rendered by Expo's web target.
 *
 *   node extension/build.mjs                                   dist/extension (no account: no server address)
 *   node extension/build.mjs --instance http://localhost:3000  with the optional account, on that FeltKit instance
 *
 * Steps, each an existing tool:
 *   1. `feltkit build ios --prepare` generates FeltKit's Expo project (.feltkit/native), as `npm run build:ios` does.
 *   2. That project is copied to .feltkit/extension with Expo's web packages added, BECOME's iOS settings
 *      (native/host/*), the extension's entry (host/index.ts) and its Metro config (host/metro.config.js), which wraps
 *      FeltKit's and holds the runtime boundary. native/, shared/ and feltkit/ are read in place, never copied.
 *   3. The extension's code is typechecked (FeltKit's native paths, plus Chrome's types); `expo export --platform web`
 *      bundles the app.
 *   4. The extension is assembled around it: manifest, service worker, icons, the recorder's worklet.
 *   5. `feltkit target:browser-extension --check` validates the result (FeltKit's own MV3 validator).
 */
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync, copyFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const here = join(root, "extension");
const generated = join(root, ".feltkit", "native");
const project = join(root, ".feltkit", "extension");
const args = process.argv.slice(2);
const option = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const out = join(root, option("--out") ?? join("dist", "extension"));
const instance = option("--instance") ?? "";
/**
 * `--app-frontend`: build the same screens as the frontend of an AppBoundry `.app` instead of an extension
 * (extension/CONVERGENCE.md, M0). FeltKit's own generated entry (no extension host, which needs chrome.* and IndexedDB,
 * neither of which an artifact's sandboxed frame has), one bundle (EXPO_NO_BUNDLE_SPLITTING: the frame cannot load a chunk
 * injected at run time), and the store's records kept by the artifact itself through its /api
 * (runtime/app/artifact-state.ts, feltkit/store.ts), since the frame has no storage (M1).
 */
const appFrontend = args.includes("--app-frontend");
if (instance && !/^(https:\/\/[^/@]+|http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?)\/?$/.test(instance)) throw new Error(`--instance must be https://host, or http://localhost for this machine: ${instance}`);

/** Expo SDK 58's own versions for its web target (expo/bundledNativeModules.json), pinned. */
const WEB = { "react-dom": "19.3.0", "react-native-web": "0.21.4", "@expo/metro-runtime": "58.0.19" };
/** Types for the extension's own code (extension/tsconfig.json): Chrome's extension APIs. */
const WEB_DEV = { "@types/chrome": "0.3.10" };

function run(command, list, cwd = root, env = {}) {
  console.log(`$ ${[command, ...list].join(" ")}`);
  const { status, error } = spawnSync(command, list, { cwd, stdio: "inherit", env: { ...process.env, ...env } });
  if (error) throw error;
  if (status) process.exit(status);
}

// 1. FeltKit's Expo project.
run(join(root, "node_modules", ".bin", "feltkit"), ["build", "ios", "--prepare"]);

// 2. The extension's copy of it.
mkdirSync(project, { recursive: true });
for (const f of ["host.tsx", "app.json", "tsconfig.json", "package-lock.json"]) copyFileSync(join(generated, f), join(project, f));
copyFileSync(join(generated, "metro.config.js"), join(project, "metro.feltkit.js"));
for (const f of ["app.config.js", "babel.config.js"]) copyFileSync(join(root, "native", "host", f), join(project, f));
copyFileSync(join(here, "host", "metro.config.js"), join(project, "metro.config.js"));
copyFileSync(appFrontend ? join(generated, "index.ts") : join(here, "host", "index.ts"), join(project, "index.ts"));
const pkg = JSON.parse(readFileSync(join(generated, "package.json"), "utf8"));
pkg.name = "become-extension";
pkg.dependencies = { ...pkg.dependencies, ...WEB };
pkg.devDependencies = { ...pkg.devDependencies, ...WEB_DEV };
const wanted = `${JSON.stringify(pkg, null, 2)}\n`;
const stamp = join(project, "node_modules", ".become-installed");
const digest = createHash("sha256").update(wanted).digest("hex");
writeFileSync(join(project, "package.json"), wanted);
if (!existsSync(stamp) || readFileSync(stamp, "utf8") !== digest) {
  run("npm", ["install", "--no-audit", "--no-fund"], project);
  writeFileSync(stamp, digest);
}
writeFileSync(join(project, ".env"), `EXPO_PUBLIC_FELTKIT_URL=${instance}\nEXPO_PUBLIC_FELTKIT_APP=become\n`);

// The extension's own code, typechecked with the paths FeltKit's native typecheck uses, plus Chrome's API types.
const check = JSON.parse(readFileSync(join(generated, "tsconfig.check.json"), "utf8"));
check.compilerOptions.paths = { ...check.compilerOptions.paths, "react-native-web/dist/exports/*": ["./node_modules/react-native-web/dist/exports/*"] };
check.compilerOptions.types = ["chrome"];
check.include = ["index.ts", "host.tsx", "../../native/**/*", "../../shared/**/*", "../../feltkit/_generated/**/*", "../../extension/runtime/**/*", "../../extension/host/background.ts"];
writeFileSync(join(project, "tsconfig.check.json"), `${JSON.stringify(check, null, 2)}\n`);
run(join(project, "node_modules", ".bin", "tsc"), ["-p", join(project, "tsconfig.check.json"), "--noEmit"], project);

// 3. The app, for the web.
const web = join(project, "dist-web");
rmSync(web, { recursive: true, force: true });
run(join(project, "node_modules", ".bin", "expo"), ["export", "--platform", "web", "--output-dir", web, "--clear"], project, { EXPO_PUBLIC_FELTKIT_URL: instance, NODE_ENV: "production", ...(appFrontend ? { EXPO_NO_BUNDLE_SPLITTING: "1", BECOME_FRONTEND: "app" } : {}) });

if (appFrontend) {
  rmSync(out, { recursive: true, force: true });
  cpSync(web, out, { recursive: true });
  rmSync(join(out, "metadata.json"), { force: true });
  copyFileSync(join(here, "static", "pcm-capture.js"), join(out, "pcm-capture.js"));
  console.log(`\nBECOME's frontend for a .app: ${out}`);
  process.exit(0);
}

// 4. The extension around it.
rmSync(out, { recursive: true, force: true });
cpSync(web, out, { recursive: true });
rmSync(join(out, "metadata.json"), { force: true });
renameSync(join(out, "index.html"), join(out, "sidepanel.html"));
copyFileSync(join(here, "static", "pcm-capture.js"), join(out, "pcm-capture.js"));
mkdirSync(join(out, "icons"), { recursive: true });
copyFileSync(join(root, "native", "assets", "icon.png"), join(out, "icons", "icon.png"));
run(join(root, "node_modules", ".bin", "esbuild"), [join(here, "host", "background.ts"), "--bundle", "--format=esm", "--target=es2022", `--outfile=${join(out, "background.js")}`]);

const identity = JSON.parse(readFileSync(join(here, "identity.json"), "utf8"));
const version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
const icons = { 16: "icons/icon.png", 32: "icons/icon.png", 48: "icons/icon.png", 128: "icons/icon.png" };
const manifest = {
  manifest_version: 3,
  name: "BECOME",
  version,
  description: "Write about who you are becoming, record it in your own voice, and listen. Everything stays in this browser.",
  minimum_chrome_version: "116",
  icons,
  action: { default_title: "BECOME", default_icon: icons },
  side_panel: { default_path: "sidepanel.html" },
  background: { service_worker: "background.js", type: "module" },
  // The extension ID is FeltKit's stable one (extension/identity.json), so its storage stays the same across builds.
  key: identity.key,
  // storage: secrets and reminder details. unlimitedStorage: recordings, and no eviction of someone's words under disk
  // pressure. alarms + notifications: routine reminders. sidePanel: where BECOME opens.
  permissions: ["storage", "unlimitedStorage", "sidePanel", "alarms", "notifications"],
  ...(instance ? { host_permissions: [`${new URL(instance).origin}/*`] } : {}),
  content_security_policy: { extension_pages: "script-src 'self'; object-src 'self'" },
};
writeFileSync(join(out, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);

// 5. FeltKit's validator.
run(join(root, "node_modules", ".bin", "feltkit"), ["target:browser-extension", "--check", out]);
console.log(`\nBECOME extension: ${out}${instance ? `  (account on ${instance})` : "  (no account)"}\nchrome://extensions → Developer mode → Load unpacked → ${out}`);
