/**
 * Lets FeltDB's own file runtime run on the phone: its four Node imports (fs, path, os, crypto) resolve to
 * native/feltdb/. Only inside @feltdb/core; nothing else in the app can import them.
 */
const path = require("path");
const provided = new Set(["fs", "path", "os", "crypto"]);
const here = path.resolve(__dirname, "../../native/feltdb");

module.exports = (api) => {
  api.cache(true);
  return {
    presets: ["babel-preset-expo"],
    plugins: [() => ({
      name: "feltdb-on-expo",
      visitor: { ImportDeclaration(node, state) {
        const file = state.filename ?? "";
        if (/@feltdb[\\/]core[\\/]dist[\\/]/.test(file) && provided.has(node.node.source.value)) node.node.source.value = path.join(here, node.node.source.value);
      } },
    })],
  };
};
