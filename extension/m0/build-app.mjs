/**
 * M0 (extension/CONVERGENCE.md): one BECOME `.app` whose frontend is the React Native screens' web build.
 *
 *   node extension/build.mjs --app-frontend --out dist/app-frontend
 *   node extension/m0/build-app.mjs [--out dist/m0]        → dist/m0/become.app
 *
 * Exactly what `feltkit build --target appboundry` does (FeltKit's own `build` and `buildAppBoundry`, from the installed
 * package), with two differences, both forced and both temporary:
 *   1. the frontend is dist/app-frontend, not Vite's dist/client (BECOME's marketing page). FeltKit's CLI has no option
 *      for it; `buildAppBoundry` takes the directory as a parameter, so this script passes it;
 *   2. the backend is built without `auth` (the account-key hook): FeltKit refuses `--target appboundry` for an identity
 *      hook (CONVERGENCE.md G2). This is done in a throwaway copy; feltkit/ is not modified.
 */
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..", "..");
const args = process.argv.slice(2);
const at = args.indexOf("--out");
const outDir = resolve(root, at >= 0 ? args[at + 1] : join("dist", "m0"));
const client = join(root, "dist", "app-frontend");
if (!existsSync(join(client, "index.html"))) throw new Error("Build the frontend first: node extension/build.mjs --app-frontend --out dist/app-frontend");

const feltkit = join(root, "node_modules", "@feltdb", "feltkit");
const { version } = JSON.parse(readFileSync(join(feltkit, "package.json"), "utf8"));
const { build } = await import(join(feltkit, "dist", "server", "project.js"));
const { buildAppBoundry } = await import(join(feltkit, "dist", "appboundry", "build.js"));

const copy = mkdtempSync(join(tmpdir(), "become-app-"));
try {
  for (const f of ["feltkit", "shared", "package.json", "tsconfig.json", "index.html", "public"]) cpSync(join(root, f), join(copy, f), { recursive: true });
  symlinkSync(join(root, "node_modules"), join(copy, "node_modules"));
  const app = join(copy, "feltkit", "app.ts"), source = readFileSync(app, "utf8");
  if (source.split("\n  auth,\n").length !== 2) throw new Error("feltkit/app.ts: expected exactly one `  auth,` line in feltkit({...}).");
  writeFileSync(app, source.replace("\n  auth,\n", "\n"));
  const result = await build(copy);
  rmSync(outDir, { recursive: true, force: true });
  const artifact = await buildAppBoundry(copy, { bundle: result.bundle, client, producerVersion: version, outDir });
  const m = artifact.manifest;
  console.log(`${artifact.path}\n  FeltKit ${version}: ${m.functions.length} functions, ${m.collections.length} collections, ${m.frontend ? `${m.frontend.files.length} frontend files, entry ${m.frontend.entry}` : "no frontend"}`);
} finally {
  rmSync(copy, { recursive: true, force: true });
}
