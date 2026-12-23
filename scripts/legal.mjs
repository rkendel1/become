/** Writes public/{index,privacy,terms,support}.html from shared/legal.ts, for the App Store's links. */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PRIVACY, SUPPORT, TERMS } from "../shared/legal.ts";
const out = join(import.meta.dirname, "..", "public");
const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const text = (t) => esc(t).replace(/https:\/\/[^\s,]*[^\s,.]|[\w.+-]+@[\w-]+(\.[\w-]+)+/g, (u) => `<a href="${u.startsWith("https:") ? u : `mailto:${u}`}">${u.replace("https://", "")}</a>`);
const page = (title, body) => `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>:root{color-scheme:light dark;--bg:#F1EFEA;--ink:#1F2322;--soft:#5B605C;--moss:#47614F}@media(prefers-color-scheme:dark){:root{--bg:#1B1D1C;--ink:#EDEAE3;--soft:#B4B5AE;--moss:#A3BCA8}}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.6 -apple-system,system-ui,sans-serif}main{max-width:38rem;margin:0 auto;padding:3rem 1.25rem 5rem}h1,h2{font-family:ui-serif,Georgia,serif;font-weight:500;line-height:1.25}h1{font-size:2.1rem}h2{font-size:1.25rem;margin-top:2.2rem}a{color:var(--moss);overflow-wrap:anywhere}nav,small{color:var(--soft);font-size:.95rem}nav a{margin-right:1.2rem}</style>
<main><nav><a href="/">BECOME</a><a href="/privacy.html">Privacy</a><a href="/terms.html">Terms</a><a href="/support.html">Support</a></nav>
${body}
</main></html>
`;
mkdirSync(out, { recursive: true });
for (const [file, doc] of Object.entries({ privacy: PRIVACY, terms: TERMS, support: SUPPORT }))
  writeFileSync(join(out, `${file}.html`), page(`${doc.title} · BECOME`, `<h1>${doc.title}</h1>\n<small>Updated ${doc.updated}</small>\n<p>${text(doc.intro)}</p>\n${doc.sections.map((s) => `<h2>${esc(s.heading)}</h2>\n${s.text.map((t) => `<p>${text(t)}</p>`).join("\n")}`).join("\n")}`));
console.log("public/: privacy.html, terms.html, support.html");
