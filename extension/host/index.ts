/**
 * The extension page's entry, in place of FeltKit's generated index.ts (which is only `registerRootComponent(Host)`).
 * Before FeltKit's own host (host.tsx, unchanged) and BECOME's App start, the browser runtime is made ready:
 *   - this page takes BECOME's folder, or says it is open elsewhere (two pages must not both write it);
 *   - the folder, the secrets and a tapped reminder are read in, so what the app reads synchronously is there.
 * This file is copied to .feltkit/extension/index.ts by extension/build.mjs; its paths are relative to there.
 */
import { createElement } from "react";
import { Pressable, Text, View } from "react-native";
import { registerRootComponent } from "expo";
import { claim, load } from "../../extension/runtime/file-system";
import { loadSecrets } from "../../extension/runtime/secure-store";
import { loadLastResponse } from "../../extension/runtime/notifications";
import { Host } from "./host";

function Elsewhere() {
  return createElement(View, { style: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28, gap: 14, backgroundColor: "#F1EFEA" } },
    createElement(Text, { style: { fontSize: 22, fontFamily: "ui-serif", color: "#1F2322", textAlign: "center" } }, "BECOME is open in another window"),
    createElement(Text, { style: { fontSize: 15, color: "#5B605C", textAlign: "center" } }, "It can be open in one place at a time, so nothing is overwritten. Close it there, then try again."),
    createElement(Pressable, { accessibilityRole: "button", onPress: () => location.reload(), style: { paddingVertical: 12, paddingHorizontal: 22, borderRadius: 24, backgroundColor: "#1F2322" } },
      createElement(Text, { style: { color: "#FBFAF7", fontWeight: "600" } }, "Try again")));
}

void (async () => {
  if (!(await claim())) return registerRootComponent(Elsewhere);
  await Promise.all([load(), loadSecrets(), loadLastResponse()]);
  registerRootComponent(Host);
})();
