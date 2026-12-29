/**
 * A proposed FeltKit change, NOT applied to the installed package. The extension tests apply it to a throwaway copy of
 * @feltdb/feltkit inside the test server (BECOME_FELTKIT_PROPOSAL=1) to show what it changes; see
 * extension/FINDINGS.md, "The account is refused from the extension".
 *
 * Deficiency (FeltKit 0.6.13, server/index.js identifyRequest): a request identified by the app's own
 * `auth.authenticate` hook must, if it changes anything, pass `checkSameOrigin`, because the hook might read an ambient
 * cookie. Chrome sends `Origin: chrome-extension://<id>` from an extension page, so every mutation from an extension of
 * a hook-authenticated app is refused with 403 "Cross-site request refused." (an iOS app sends no Origin and passes).
 *
 * Change: in that one check, an Origin of `chrome-extension://<id>` passes when <id> is one the app already trusts
 * (`trustedExtensionIds`: `auth.extensions` and extension/identity.json, the set provider sign-in uses). FeltKit's own
 * cookie path is unchanged (still refused from any extension), as is every other origin.
 *
 *   node extension/feltkit-proposal/apply.mjs <path to a COPY of @feltdb/feltkit>
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2];
if (!dir) throw new Error("Give the path of a copy of @feltdb/feltkit.");
function edit(file, from, to) {
  const path = join(dir, "dist", file), text = readFileSync(path, "utf8");
  if (text.split(from).length !== 2) throw new Error(`${file}: the text this proposal changes was not found exactly once (another FeltKit version?)`);
  writeFileSync(path, text.replace(from, to));
}
edit("server/session-http.js",
  `export function checkSameOrigin(request, options = {}) {\n    const origin = request.headers.origin;\n`,
  `export function checkSameOrigin(request, options = {}) {\n    const origin = request.headers.origin;\n    const extension = typeof origin === "string" ? /^chrome-extension:\\/\\/([a-p]{32})$/.exec(origin) : null;\n    if (extension && options.trustedExtensions?.has(extension[1]))\n        return;\n`);
edit("server/index.js",
  `import { beginProviderLink, handleProvider, signInProviders } from "./oauth.js";`,
  `import { beginProviderLink, handleProvider, signInProviders, trustedExtensionIds } from "./oauth.js";`);
edit("server/index.js",
  `            if (!isSafeMethod(request.method))\n                checkSameOrigin(request, sessionHttp());`,
  `            if (!isSafeMethod(request.method))\n                checkSameOrigin(request, { ...sessionHttp(), trustedExtensions: trustedExtensionIds(runtime) });`);
console.log(`Applied the trusted-extension-origin proposal to ${dir}`);
