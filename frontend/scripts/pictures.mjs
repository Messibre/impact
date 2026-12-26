// Draws og.png, favicon.ico and apple-touch-icon.png into public/. Run it again after a change of the
// certificate design or of favicon.svg:
//   npm install --no-save playwright && npx playwright install chromium && node scripts/pictures.mjs
// With a global Playwright: NODE_PATH=$(npm root -g) node scripts/pictures.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "vite";

const { chromium } = createRequire(import.meta.url)("playwright");
const root = new URL("..", import.meta.url);
const publicFile = (name) => new URL(`public/${name}`, root);

const RING = [
  // radius and width of the three bands, then the colour of each quarter
  [94, 13, "#6ba296", "#099268", "#3fd09b", "#0a966c"],
  [80, 15, "#cce5e1", "#129f72", "#a6f1d3", "#14a473"],
  [65.5, 14, "#aecfc9", "#1cb884", "#b8eed9", "#23bc86"],
];
const quarters = (r) => [`M${512 - r} 499A${r} ${r} 0 0 1 512 ${499 - r}`, `M512 ${499 - r}A${r} ${r} 0 0 1 ${512 + r} 499`, `M${512 + r} 499A${r} ${r} 0 0 1 512 ${499 + r}`, `M512 ${499 + r}A${r} ${r} 0 0 1 ${512 - r} 499`];

/** The logo in its own colours. The shapes are the ones in src/components/common/Logo.tsx. */
const LOGO = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="232 220 560 560" fill="none">
  <mask id="gap" maskUnits="userSpaceOnUse" x="232" y="220" width="560" height="560"><path fill="#fff" d="M232 220h560v560H232z"/><path d="M480 483l32 32L626 401" stroke="#000" stroke-width="58"/></mask>
  <path stroke="#1f2937" stroke-width="28" d="M512 277C565 318 630 343 698 349C710 520 650 665 512 726C374 665 314 520 326 349C394 343 459 318 512 277Z"/>
  <g mask="url(#gap)"><path stroke="#1f2937" stroke-width="22" d="M336 499C430 353 594 353 688 499C594 645 430 645 336 499Z"/>
  ${RING.map(([r, width, ...colours]) => quarters(r).map((d, i) => `<path stroke="${colours[i]}" stroke-width="${width}" d="${d}"/>`).join("")).join("")}</g>
  <path stroke="#1f2937" stroke-width="26" d="M480 483l32 32L613 414"/>
</svg>`;

/** An .ico file is a short table followed by PNG files. */
function ico(pictures) {
  const head = Buffer.alloc(6 + 16 * pictures.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(pictures.length, 4);
  let offset = head.length;
  pictures.forEach(({ size, png }, i) => {
    const at = 6 + 16 * i;
    head[at] = head[at + 1] = size;
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(png.length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += png.length;
  });
  return Buffer.concat([head, ...pictures.map((p) => p.png)]);
}

// Its own cache, so that a running "npm run dev" is not disturbed.
const server = await createServer({ root: root.pathname, cacheDir: "node_modules/.vite-pictures", server: { port: 5199 }, logLevel: "error" });
await server.listen();
const browser = await chromium.launch();
try {
  const icon = async (svg, size, background) => {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(`<body style="margin:0;background:${background}">${svg.replace("<svg", `<svg style="display:block" width="${size}" height="${size}"`)}</body>`);
    const png = await page.screenshot({ omitBackground: true });
    await page.close();
    return { size, png };
  };
  const favicon = readFileSync(publicFile("favicon.svg"), "utf8");
  writeFileSync(publicFile("favicon.ico"), ico(await Promise.all([16, 32, 48].map((size) => icon(favicon, size, "transparent")))));
  writeFileSync(publicFile("apple-touch-icon.png"), (await icon(LOGO, 180, "#ffffff")).png);

  // The link preview takes the seal and the voice lines from the real home page, but no invented facts:
  // under the link to a real story they would look like the facts of that story.
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.goto("http://localhost:5199/");
  await page.waitForSelector("article svg");
  await page.evaluate(async (logo) => {
    const [seal, voice] = [...document.querySelectorAll("article svg")].map((svg) => {
      svg.removeAttribute("class");
      return svg.outerHTML.replace(/ stroke-dasharray="[^"]*"/, "");
    });
    document.body.innerHTML = `
      <style>
        #picture { height: 630px; box-sizing: border-box; padding: 50px 0 50px 78px; display: flex; perspective: 1500px; background: #e8ebf0; font-family: "Source Serif 4 Variable"; }
        #sheet { width: 610px; padding: 12px; box-sizing: border-box; background: #fff; position: relative; z-index: 1; }
        #sheet > div { height: 100%; box-sizing: border-box; border: 1.5px solid #1b2738; outline: 1px solid #c9d0da; outline-offset: -6px; padding: 40px 44px; display: flex; flex-direction: column; justify-content: space-between; }
        #name { display: flex; align-items: center; gap: 10px; font-size: 32px; font-weight: 600; }
        #name svg { width: 68px; height: 68px; margin: -8px 0 -8px -8px; }
        #title { font-size: 58px; line-height: 1.08; font-weight: 600; letter-spacing: -0.015em; }
        #seal svg { width: 136px; height: 136px; display: block; color: #46546a; }
        #story { width: 570px; background: #121b28; color: #b7c2d1; transform-origin: left; transform: rotateY(24deg); outline: 1px solid transparent; display: flex; align-items: center; padding: 0 34px; }
        #story svg { width: 100%; height: 330px; }
      </style>
      <div id="picture"><div id="sheet"><div>
        <div id="name">${logo}Proof of Impact</div>
        <div id="title">A certificate with a story behind it</div>
        <div id="seal">${seal}</div>
      </div></div><div id="story">${voice.replace("<svg", '<svg preserveAspectRatio="none"')}</div></div>`;
    await document.fonts.ready;
  }, LOGO);
  await page.screenshot({ path: publicFile("og.png").pathname });
} finally {
  await browser.close();
  await server.close();
}
