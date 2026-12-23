/**
 * The App Store's wide creative assets: the product page header (21:9) and the universal header-and-search image
 * (16:9). PNG without transparency. The words stay inside Apple's safe area; only the waveform may be cropped.
 *   node listing/creative.mjs   ->   docs/listing/header-3840x1646.png, universal-5244x2950.png
 * Needs playwright, as compose.mjs does.
 */
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
const root = join(import.meta.dirname, ".."), out = join(root, "docs/listing");
const { chromium } = createRequire(join(root, "x.js"))("playwright");
const ASSETS = [
  { file: "header-3840x1646", w: 3840, h: 1646, safe: { x: 1097, y: 493, w: 1646, h: 661 }, title: 190, mark: 52 },
  { file: "universal-5244x2950", w: 5244, h: 2950, safe: { x: 1921, y: 660, w: 1402, h: 962 }, title: 172, mark: 60 },
];
const voice = (t) => Math.abs(Math.sin(t * 5.1) * 0.55 + Math.sin(t * 13.7 + 1) * 0.3 + Math.sin(t * 31 + 2) * 0.15) * (0.55 + 0.45 * Math.sin(t * 2.2 + 0.6)) + 0.05;
/** The waveform runs in from both edges and stops short of the words, rising as it nears them. */
const wings = ({ w, h, safe }) => {
  const step = w / 128, mid = safe.y + safe.h / 2, reach = safe.x - 90;
  let lines = "";
  for (let d = step / 2; d < reach; d += step) {
    const near = d / reach, tall = h * (0.03 + 0.42 * voice(d / 620) * (0.35 + 0.65 * near));
    for (const x of [d, w - d]) lines += `<line x1="${x}" x2="${x}" y1="${mid - tall / 2}" y2="${mid + tall / 2}" opacity="${0.25 + 0.75 * near}"/>`;
  }
  return `<g stroke="#D3AC68" stroke-width="${step * 0.3}" stroke-linecap="round">${lines}</g>`;
};
const font = `data:font/woff2;base64,${readFileSync(join(root, "node_modules/@fontsource-variable/source-serif-4/files/source-serif-4-latin-opsz-normal.woff2")).toString("base64")}`;
const page = (a) => `<!doctype html><style>@font-face{font-family:S;src:url(${font});font-weight:200 900}body{margin:0;width:${a.w}px;height:${a.h}px;background:#1B1D1C;overflow:hidden;color:#F1EFEA;font-family:S}
svg,div{position:absolute}div{left:${a.safe.x}px;top:${a.safe.y}px;width:${a.safe.w}px;height:${a.safe.h}px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
p{margin:0 0 ${a.mark}px;font:500 ${a.mark}px/1 S;letter-spacing:.34em;text-indent:.34em;color:#D3AC68}h1{margin:0;font:480 ${a.title}px/1.12 S;font-optical-sizing:auto;letter-spacing:-.018em;white-space:nowrap}</style>
<svg width="${a.w}" height="${a.h}">${wings(a)}</svg><div><p>BECOME</p><h1>Hear the person<br>you’re becoming</h1></div>`;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
for (const a of ASSETS) {
  const view = await browser.newPage({ viewport: { width: a.w, height: a.h } });
  await view.setContent(page(a));
  await view.evaluate(() => document.fonts.ready);
  await view.screenshot({ path: join(out, `${a.file}.png`) });
  await view.close();
}
await browser.close();
