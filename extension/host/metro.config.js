/**
 * The extension's bundler configuration: FeltKit's own generated Metro config (copied beside this file as
 * metro.feltkit.js by extension/build.mjs), plus the runtime boundary.
 *
 * The boundary is this one table. When BECOME's own code (native/, and FeltKit's generated host.tsx) asks for a module
 * that only exists on a phone, it is given the browser's version from extension/runtime/ instead. Nothing else is
 * redirected: libraries keep their own imports, and the runtime modules themselves import the real packages.
 * native/, shared/ and feltkit/ are not modified.
 */
const path = require("path");
const config = require("./metro.feltkit.js");

const project = path.resolve(__dirname, "../..");
const runtime = path.join(project, "extension", "runtime");
const app = [path.join(project, "native") + path.sep, path.join(__dirname, "host.tsx")];

/** What the phone has (left) and what the extension gives the same code instead (right). */
const SUBSTITUTES = {
  "expo-file-system": "file-system.ts",
  "expo-secure-store": "secure-store.ts",
  "expo-audio": "audio.ts",
  "expo-asset": "asset.ts",
  "expo-sharing": "sharing.ts",
  "expo-notifications": "notifications.ts",
  "@react-native-community/datetimepicker": "time-picker.tsx",
  "@react-navigation/bottom-tabs/unstable": "tabs.tsx",
  "expo-symbols": "symbols.tsx",
  // React Native itself is react-native-web, except two of its exports. Expo's web build rewrites
  // `import { Alert } from "react-native"` to react-native-web's own path for it, so that is the name matched.
  "react-native-web/dist/exports/Alert": "alert.ts",
  "react-native-web/dist/exports/Linking": "linking.ts",
};
/** A project module wrapped, not replaced: the wrapper imports the original. */
// The `.app` frontend (extension/build.mjs --app-frontend) keeps its records in the artifact, through its /api
// (runtime/app/artifact-state.ts), instead of a FeltDB in the page.
const APP = process.env.BECOME_FRONTEND === "app";
const WRAPPED = { [path.join(project, "shared", "feltdb-state.ts")]: APP ? "app/artifact-state.ts" : "feltdb-state.ts" };
// In the `.app`'s sandboxed frame there is no chrome.*: reminders are unavailable there, and say so.
if (APP) SUBSTITUTES["expo-notifications"] = "app/notifications.ts";

const fromApp = (origin) => app.some((prefix) => origin === prefix || origin.startsWith(prefix));
const previous = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, name, platform) => {
  const origin = context.originModulePath;
  if (fromApp(origin) && SUBSTITUTES[name]) return { type: "sourceFile", filePath: path.join(runtime, SUBSTITUTES[name]) };
  const resolved = previous(context, name, platform);
  if (fromApp(origin) && resolved.type === "sourceFile" && WRAPPED[resolved.filePath]) return { type: "sourceFile", filePath: path.join(runtime, WRAPPED[resolved.filePath]) };
  return resolved;
};
// The runtime modules live outside the Expo project; Metro has to see them.
config.watchFolders = [...new Set([...(config.watchFolders || []), runtime])];
module.exports = config;
