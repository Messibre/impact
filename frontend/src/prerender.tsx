import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from "react-router-dom";
import { createQueryClient } from "./lib/queryClient";
import { HOME_TITLE } from "./pages/home/HomePage";
import { routes } from "./routes";

/** Runs only during the build. scripts/pages.mjs writes what this file returns into dist. */

export interface SiteSettings {
  VITE_SITE_URL?: string;
  VITE_GOOGLE_SITE_VERIFICATION?: string;
  VITE_API_BASE_URL?: string;
}

const NAME = "Proof of Impact";
const HOME_DESCRIPTION =
  "An organisation writes down what a workshop achieved. The founder tells the story. See both on one page and check the certificate yourself.";
/** For every story, founder and admin link. It must stay the same for all of them. */
const LINK_DESCRIPTION = "A certificate in a public record, and the story behind it. Open the link to see the page.";
const PICTURE_TEXT = "A white certificate with a round seal. A dark page with the lines of a voice opens behind it.";

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const meta = (name: string, content: string) => `<meta ${name.startsWith("og:") ? "property" : "name"}="${name}" content="${escape(content)}" />`;

/** Same markup as main.tsx makes in the browser, so React can take it over. */
export async function renderHome(): Promise<string> {
  const handler = createStaticHandler(routes);
  const context = await handler.query(new Request("http://localhost/"));
  if (context instanceof Response) throw new Error("The home page answered with a redirect");
  return renderToString(
    <StrictMode>
      <QueryClientProvider client={createQueryClient()}>
        <StaticRouterProvider router={createStaticRouter(handler.dataRoutes, context)} context={context} hydrate={false} />
      </QueryClientProvider>
    </StrictMode>
  );
}

function preview(title: string, description: string, site: string | null): string[] {
  return [
    meta("description", description),
    meta("og:type", "website"),
    meta("og:site_name", NAME),
    meta("og:title", title),
    meta("og:description", description),
    ...(site
      ? [
          meta("og:image", `${site}/og.png`),
          meta("og:image:width", "1200"),
          meta("og:image:height", "630"),
          meta("og:image:alt", PICTURE_TEXT),
          meta("twitter:card", "summary_large_image"),
        ]
      : []),
  ];
}

/** Only our own code runs. Data goes to our own server, photos come from Cloudinary. */
function contentPolicy(apiBase: string): string {
  const api = /^https?:/.test(apiBase) ? ` ${new URL(apiBase).origin}` : "";
  return [
    "default-src 'self'",
    `connect-src 'self'${api}`,
    `media-src 'self' blob:${api}`,
    `img-src 'self' data: blob: https://res.cloudinary.com${api}`,
    "font-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join("; ");
}

/**
 * Every generated file, by name. `template` is the page that vite built,
 * `assets` are the names of the files in dist/assets.
 */
export function buildPages(template: string, home: string, assets: string[], settings: SiteSettings): Record<string, string> {
  const site = settings.VITE_SITE_URL ? new URL(settings.VITE_SITE_URL).origin : null;
  const code = settings.VITE_GOOGLE_SITE_VERIFICATION;

  const shared = [
    `<meta http-equiv="Content-Security-Policy" content="${contentPolicy(settings.VITE_API_BASE_URL ?? "")}" />`,
    // A story link must not travel to other websites.
    meta("referrer", "no-referrer"),
    ...assets
      .filter((file) => /^(source-serif-4|atkinson-hyperlegible-next)-latin-wght-normal-.*\.woff2$/.test(file))
      .map((file) => `<link rel="preload" href="/assets/${file}" as="font" type="font/woff2" crossorigin />`),
  ];
  const page = (title: string, head: string[], body: string) => {
    for (const part of ["<title>Proof of Impact</title>", '<div id="root"></div>']) {
      if (!template.includes(part)) throw new Error(`dist/index.html has no ${part}. Run the whole build again.`);
    }
    return template
      .replace(/ *<!--.*?-->\n/s, "")
      .replace("<title>Proof of Impact</title>", () => [`<title>${escape(title)}</title>`, ...shared, ...head].join("\n    "))
      .replace('<div id="root"></div>', () => body);
  };
  const shell = '<noscript>This page needs JavaScript. Please switch it on in your browser.</noscript>\n    <div id="root"></div>';

  const homeHead = [
    ...preview(HOME_TITLE, HOME_DESCRIPTION, site),
    ...(site
      ? [
          `<link rel="canonical" href="${site}/" />`,
          meta("og:url", `${site}/`),
          `<script type="application/ld+json">${JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebSite",
            name: NAME,
            url: `${site}/`,
            description: HOME_DESCRIPTION,
            inLanguage: "en",
          }).replace(/</g, "\\u003c")}</script>`,
        ]
      : []),
    ...(code ? [meta("google-site-verification", code)] : []),
    // The lazy part of the home page, so that its text never stands there without its style.
    ...assets
      .filter((file) => /^HomePage-.*\.(js|css)$/.test(file))
      .map((file) => (file.endsWith(".css") ? `<link rel="stylesheet" crossorigin href="/assets/${file}" />` : `<link rel="modulepreload" crossorigin href="/assets/${file}" />`)),
  ];

  const files: Record<string, string> = {
    "index.html": page(HOME_TITLE, homeHead, `<div id="root">${home}</div>`),
    "app.html": page(NAME, [meta("robots", "noindex"), ...preview(NAME, LINK_DESCRIPTION, site)], shell),
    "404.html": page(`Page not found | ${NAME}`, [meta("robots", "noindex")], shell),
    // Story pages are not blocked here. A search engine must open them to read "noindex".
    "robots.txt": `User-agent: *\nAllow: /\n${site ? `\nSitemap: ${site}/sitemap.xml\n` : ""}`,
    "llms.txt": LLMS,
  };
  if (site) {
    files["sitemap.xml"] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${site}/</loc></url>\n</urlset>\n`;
  }
  return files;
}

const LLMS = `# ${NAME}

> ${HOME_DESCRIPTION}

An organisation records a milestone of a workshop (place, date, goal and a number) as a certificate in a public record. The record is on Sepolia, a public test network of Ethereum. It has no guaranteed lifetime.

The founder of the workshop adds a voice message, a photo or short video, one sentence and the people in it. The story is not in the public record. The founder can delete it.

- The certificate shows who recorded the milestone and when, that it was not edited, and whether it was taken back.
- It does not show that the milestone is real or that the story is true.
- The founder asks each person and marks them as public or private. One private person hides the whole video from visitors.
- Story pages are for people who have the link. They carry "noindex". Please do not store or repeat names, voices or pictures from them.
`;
