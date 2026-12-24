// The last step of `npm run build`: writes the finished pages into dist.
// What stands in them is decided in src/prerender.tsx.
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { loadEnv } from "vite";
import { buildPages, renderHome } from "../dist-ssr/prerender.js";

const root = new URL("..", import.meta.url);
const dist = new URL("dist/", root);
const settings = loadEnv("production", root.pathname, "VITE_");

const pages = buildPages(readFileSync(new URL("index.html", dist), "utf8"), await renderHome(), readdirSync(new URL("assets", dist)), settings);
for (const [name, content] of Object.entries(pages)) writeFileSync(new URL(name, dist), content);
rmSync(new URL("dist-ssr", root), { recursive: true });
console.log(`Pages written: ${Object.keys(pages).join(", ")}`);
