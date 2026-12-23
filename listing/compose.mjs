/**
 * The App Store pictures: real screens from the Simulator, framed. 1320 x 2868, Apple's size for 6.9-inch iPhones,
 * which the store scales for smaller ones.
 *   node listing/compose.mjs <folder with home.png, player.png, …>   ->   docs/listing/*.png
 */
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
const root = join(import.meta.dirname, ".."), shots = process.argv[2], out = join(root, "docs/listing");
const { chromium } = createRequire(join(root, "x.js"))("playwright");
const W = 1320, H = 2868;
const C = { night: "#1B1D1C", paper: "#F1EFEA", sand: "#E9DDC4", moss: "#3E5647", ink: "#1F2322", light: "#F1EFEA", gold: "#D3AC68", deep: "#A57A2E" };
// `at`: where the phone sits. "low" runs off the bottom edge, "high" off the top with the words beneath it.
const PANELS = [
  { file: "1-hear", shot: "player", bg: C.night, fg: C.light, line: C.gold, at: "low", ring: true, words: "Hear the person<br>you’re becoming" },
  { file: "2-identity", shot: "home", bg: C.paper, fg: C.ink, line: C.deep, at: "low", words: "Start with who you are<br>on your best days" },
  { file: "3-script", shot: "script", bg: C.sand, fg: C.ink, line: C.deep, at: "high", words: "Write words you<br>can believe" },
  { file: "4-record", shot: "record", bg: C.moss, fg: C.light, line: C.gold, at: "low", words: "Say it in<br>your own voice" },
  { file: "5-listen", shot: "listen", bg: C.paper, fg: C.ink, line: C.deep, at: "high", words: "Listen offline, with<br>the screen locked" },
  { file: "6-private", shot: "privacy", bg: C.night, fg: C.light, line: C.gold, at: "low", words: "Your voice stays<br>on your iPhone" },
];
// One voice across the whole set: each picture shows its own stretch of the same line.
const voice = (x) => { const t = x / 1320; return Math.abs(Math.sin(t * 5.1) * 0.55 + Math.sin(t * 13.7 + 1) * 0.3 + Math.sin(t * 31 + 2) * 0.15) * (0.55 + 0.45 * Math.sin(t * 2.2 + 0.6)) + 0.05; };
const band = (i, color) => { let s = ""; for (let x = 15; x < W; x += 30) { const h = 40 + 620 * voice(i * W + x); s += `<line x1="${x}" x2="${x}" y1="${-h / 2}" y2="${h / 2}"/>`; } return `<g transform="translate(0 1560)" stroke="${color}" stroke-width="9" stroke-linecap="round">${s}</g>`; };
const ring = (color) => { let s = ""; const n = 132; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, r = 700, l = 70 + 420 * voice(i * 41); s += `<line x1="${Math.cos(a) * r}" y1="${Math.sin(a) * r}" x2="${Math.cos(a) * (r + l)}" y2="${Math.sin(a) * (r + l)}"/>`; } return `<g transform="translate(660 1560)" stroke="${color}" stroke-width="10" stroke-linecap="round">${s}</g>`; };
const uri = (path, type) => `data:${type};base64,${readFileSync(path).toString("base64")}`;
const font = uri(join(root, "node_modules/@fontsource-variable/source-serif-4/files/source-serif-4-latin-opsz-normal.woff2"), "font/woff2");
const page = (p, i) => {
  const screen = 1020, tall = (screen * H) / W, path = shots && join(shots, `${p.shot}.png`), has = path && existsSync(path);
  if (shots && !has) throw new Error(`No screen "${p.shot}" in ${shots}`);
  const top = p.at === "low" ? 640 : H - 660 - tall - 22;
  return `<!doctype html><style>@font-face{font-family:S;src:url(${font});font-weight:200 900}*{box-sizing:border-box}body{margin:0;width:${W}px;height:${H}px;background:${p.bg};position:relative;overflow:hidden}
svg{position:absolute;inset:0}h1{position:absolute;left:60px;right:60px;margin:0;text-align:center;color:${p.fg};font:480 130px/1.1 S;font-optical-sizing:auto;letter-spacing:-.018em;${p.at === "low" ? "top:185px" : "bottom:185px"}}
.phone{position:absolute;left:${(W - screen) / 2 - 22}px;top:${top}px;padding:22px;background:#0c0d0c;border-radius:158px;box-shadow:0 0 0 3px ${p.bg === C.night ? "#4b4f4c" : "#2b2e2c"},0 50px 110px rgba(20,18,12,.32)}.island{position:absolute;z-index:1;top:54px;left:50%;margin-left:-145px;width:290px;height:84px;border-radius:42px;background:#000}.phone>.screen{display:block;width:${screen}px;height:${tall}px;border-radius:136px;background:#888}</style>
<svg viewBox="0 0 ${W} ${H}">${p.ring ? ring(p.line) : band(i, p.line)}</svg><h1>${p.words}</h1><div class="phone"><i class="island"></i>${has ? `<img class="screen" src="${uri(path, "image/png")}">` : '<div class="screen"></div>'}</div>`;
};
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const view = await browser.newPage({ viewport: { width: W, height: H } });
for (const [i, p] of PANELS.entries()) { await view.setContent(page(p, i)); await view.evaluate(() => document.fonts.ready); await view.screenshot({ path: join(out, `${p.file}.png`) }); }
await view.setViewportSize({ width: 6 * 440 + 7 * 24, height: 1004 });
await view.setContent(`<body style="margin:0;padding:24px;display:flex;gap:24px;background:#fff">${PANELS.map((p) => `<img style="width:440px;border-radius:36px" src="${uri(join(out, `${p.file}.png`), "image/png")}">`).join("")}`);
await view.screenshot({ path: join(out, "overview.png") });
await browser.close();
