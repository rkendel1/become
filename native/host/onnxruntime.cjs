/**
 * onnxruntime-react-native 1.24.3 names RCTCxxBridge, a class React Native 0.88 no longer has, and does not compile.
 * All it needs from it is the JavaScript runtime, which React Native's bridge proxy still answers for. Remove this when
 * Microsoft publishes a version that builds. If the file is not the one this was written for, the build stops here.
 */
const { existsSync, readFileSync, writeFileSync } = require("fs");
const { join } = require("path");
const CHANGES = [
  ["@implementation OnnxruntimeModule\n", "@protocol BecomeRuntimeHolder\n- (void*)runtime;\n@end\n\n@implementation OnnxruntimeModule\n"],
  ["RCTCxxBridge* cxxBridge = (RCTCxxBridge*)_bridge;", "id<BecomeRuntimeHolder> cxxBridge = (id<BecomeRuntimeHolder>)_bridge;"],
  ["(facebook::jsi::Runtime*)cxxBridge.runtime", "(facebook::jsi::Runtime*)[cxxBridge runtime]"],
];
function mend(host) {
  const file = join(host, "node_modules/onnxruntime-react-native/ios/OnnxruntimeModule.mm");
  if (!existsSync(file)) return;
  let text = readFileSync(file, "utf8");
  if (text.includes("BecomeRuntimeHolder")) return;
  for (const [from, to] of CHANGES) { if (text.split(from).length !== 2) throw new Error("onnxruntime-react-native changed. Check whether native/host/onnxruntime.cjs is still needed."); text = text.replace(from, () => to); }
  writeFileSync(file, text);
}
/** The runtime itself comes from onnxruntime-c.podspec.json, which says why. */
function source(ios) {
  const file = join(ios, "Podfile"), line = "  pod 'onnxruntime-c', :podspec => '../../../native/host/onnxruntime-c.podspec.json'\n", text = readFileSync(file, "utf8");
  if (text.includes(line)) return;
  const at = text.search(/^target .+ do$/m);
  if (at < 0) throw new Error("The Podfile has no target to add ONNX Runtime to.");
  const next = text.indexOf("\n", at) + 1;
  writeFileSync(file, text.slice(0, next) + line + text.slice(next));
}
module.exports = { mend, source };
