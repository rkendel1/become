/**
 * `feltkit build ios`, plus the iOS settings native.json cannot express (native/host/app.config.js).
 *
 *   node scripts/ios.mjs                 generate, typecheck and bundle        (any OS)
 *   node scripts/ios.mjs --compile       + build for the Simulator             (macOS)
 *   node scripts/ios.mjs --prebuild      + generate the Xcode project only     (macOS or Linux)
 *   node scripts/ios.mjs --metro         start Expo's dev server for the generated project
 *
 * Other options (--instance, --release, …) go to FeltKit unchanged.
 */
import { spawnSync } from "node:child_process";
import { copyFileSync } from "node:fs";
import { join } from "node:path";
import mendOnnxruntime from "../native/host/onnxruntime.cjs";

const root = join(import.meta.dirname, "..");
const host = join(root, ".feltkit", "native");
const flags = process.argv.slice(2);
const own = new Set(["--prebuild", "--metro"]);
const passed = flags.filter((f) => !own.has(f));

function run(command, args, cwd = root) {
  const { status, error } = spawnSync(command, args, { cwd, stdio: "inherit" });
  if (error) throw error;
  if (status) process.exit(status);
}
const feltkit = (...args) => run(join(root, "node_modules", ".bin", "feltkit"), args);
const expo = (...args) => run(join(host, "node_modules", ".bin", "expo"), args, host);

// The voice model is too big for git. It is fetched once, and checked.
run(process.execPath, [join(root, "scripts", "voice-model.mjs")]);
feltkit("build", "ios", "--prepare", ...passed.filter((f) => f !== "--compile"));
for (const file of ["app.config.js", "babel.config.js"]) copyFileSync(join(root, "native", "host", file), join(host, file));
if (flags.includes("--metro")) expo("start");
else {
  feltkit("build", "ios", ...passed);
  if (flags.includes("--prebuild")) expo("prebuild", "--platform", "ios", "--no-install");
  mendOnnxruntime(host);
}
