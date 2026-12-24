import { beforeAll, describe, expect, it } from "vitest";
import { buildPages, renderHome } from "../src/prerender";
import indexHtml from "../index.html?raw";

const ASSETS = [
  "HomePage-a1.css",
  "HomePage-a1.js",
  "StoryPage-a1.js",
  "source-serif-4-latin-wght-normal-a1.woff2",
  "source-serif-4-greek-wght-normal-a1.woff2",
];
const SITE = "https://impact.test";
let home = "";
beforeAll(async () => {
  home = await renderHome();
});

const build = (settings: Parameters<typeof buildPages>[3] = {}) => buildPages(indexHtml, home, ASSETS, settings);
const read = (html: string) => {
  const page = new DOMParser().parseFromString(html, "text/html");
  return {
    page,
    title: page.title,
    text: page.getElementById("root")!.textContent ?? "",
    meta: (name: string) => page.querySelector(`meta[name="${name}"], meta[property="${name}"]`)?.getAttribute("content") ?? null,
    canonical: page.querySelector("link[rel=canonical]")?.getAttribute("href") ?? null,
  };
};

describe("home page for search engines and link previews", () => {
  it("has its whole text in the HTML", () => {
    const { text, page } = read(build()["index.html"]);
    expect(page.querySelectorAll("h1")).toHaveLength(1);
    expect(text).toContain("A certificate with a story behind it");
    expect(text).toContain("One private person is enough to hide the whole video");
    expect(text).toContain("This is an invented certificate.");
  });

  it("names its address, picture and search console code when they are set", () => {
    const files = build({ VITE_SITE_URL: `${SITE}/`, VITE_GOOGLE_SITE_VERIFICATION: 'a"b' });
    const { title, meta, canonical, page } = read(files["index.html"]);
    expect(title).toContain("Proof of Impact");
    expect(meta("description")).toBeTruthy();
    expect(meta("robots")).toBeNull();
    expect(canonical).toBe(`${SITE}/`);
    expect(meta("og:url")).toBe(`${SITE}/`);
    expect(meta("og:image")).toBe(`${SITE}/og.png`);
    expect(meta("twitter:card")).toBe("summary_large_image");
    expect(meta("google-site-verification")).toBe('a"b');
    const facts = JSON.parse(page.querySelector('script[type="application/ld+json"]')!.textContent!);
    expect(facts).toMatchObject({ "@type": "WebSite", name: "Proof of Impact", url: `${SITE}/` });
    expect(files["sitemap.xml"].match(/<loc>.*?<\/loc>/g)).toEqual([`<loc>${SITE}/</loc>`]);
    expect(files["robots.txt"]).toContain(`Sitemap: ${SITE}/sitemap.xml`);
  });

  it("leaves out every line whose setting is empty", () => {
    const files = build({ VITE_SITE_URL: "", VITE_GOOGLE_SITE_VERIFICATION: "", VITE_API_BASE_URL: "" });
    expect(files["sitemap.xml"]).toBeUndefined();
    expect(files["robots.txt"]).not.toContain("Sitemap");
    const { meta, canonical, page } = read(files["index.html"]);
    expect([canonical, meta("og:url"), meta("og:image"), meta("google-site-verification")]).toEqual([null, null, null, null]);
    expect(page.querySelector('script[type="application/ld+json"]')).toBeNull();
    for (const content of Object.values(files)) expect(content).not.toMatch(/undefined|content=""|href=""/);
  });
});

describe("story, founder and admin links", () => {
  it("stay out of search engines, and the search engine can read that", () => {
    const files = build({ VITE_SITE_URL: SITE });
    for (const name of ["app.html", "404.html"]) {
      expect(read(files[name]).meta("robots")).toBe("noindex");
      expect(read(files[name]).canonical).toBeNull();
    }
    expect(files["robots.txt"]).not.toMatch(/disallow/i);
    expect(files["sitemap.xml"]).not.toMatch(/story|upload|admin/);
  });

  it("show one general preview without anything about a story", () => {
    const html = build({ VITE_SITE_URL: SITE })["app.html"];
    const { text, meta, title } = read(html);
    expect(text).toBe("");
    expect(title).toBe("Proof of Impact");
    expect(meta("og:description")).toBeTruthy();
    expect(meta("og:image")).toBe(`${SITE}/og.png`);
    expect(meta("og:url")).toBeNull();
    expect(html).not.toMatch(/0x[0-9a-f]{8}|Example|24 people|sewing/i);
  });

  it("do not tell other websites the link", () => {
    expect(read(build()["app.html"]).meta("referrer")).toBe("no-referrer");
  });

  it("may only reach our own server", () => {
    const policy = (settings: Parameters<typeof build>[0]) =>
      read(build(settings)["app.html"]).page.querySelector('meta[http-equiv="Content-Security-Policy"]')!.getAttribute("content");
    expect(policy({ VITE_API_BASE_URL: "" })).toContain("connect-src 'self';");
    expect(policy({ VITE_API_BASE_URL: "https://api.example/api/v1" })).toContain("connect-src 'self' https://api.example;");
  });
});

it("stops the build when the template has already been filled", () => {
  expect(() => buildPages(build()["index.html"], home, ASSETS, {})).toThrow(/whole build/);
});
