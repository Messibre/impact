import cors from "cors";
import express, { Express } from "express";
import fs from "fs";
import helmet from "helmet";
import path from "path";
import { env } from "./config/env";
import { errorMiddleware } from "./middlewares/error.middleware";
import { createLimits, warnAboutProxy } from "./middlewares/rateLimit.middleware";
import { adminRoutes } from "./routes/admin.routes";
import { authRoutes } from "./routes/auth.routes";
import { storyRoutes } from "./routes/story.routes";
import { sendResponse } from "./utils/ApiResponse";

const API_BASE = "/api/v1";

export function createApp(): Express {
  const app = express();
  app.set("trust proxy", env.TRUST_PROXY_HOPS);
  app.use(warnAboutProxy(env.TRUST_PROXY_HOPS));
  app.use(
    helmet({
      // The website and this API usually live on different addresses.
      crossOriginResourcePolicy: { policy: "cross-origin" },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          frameAncestors: ["'none'"],
          imgSrc: ["'self'", "data:", "blob:", "https://res.cloudinary.com"],
          mediaSrc: ["'self'", "blob:"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          upgradeInsecureRequests: null, // local development runs on plain http
        },
      },
    })
  );
  // Logins are bearer tokens, not cookies, so another website gains nothing by calling us.
  app.use(cors());
  app.use(express.json({ limit: "100kb" }));

  // Names and consent answers must not stay in a browser or proxy cache.
  app.use(API_BASE, (_req, res, next) => {
    res.set({ "Cache-Control": "no-store", "X-Robots-Tag": "noindex" });
    next();
  });
  const limits = createLimits();
  app.use(`${API_BASE}/auth`, authRoutes(limits));
  app.use(`${API_BASE}/admin`, adminRoutes(limits));
  app.use(API_BASE, storyRoutes(limits));

  // Unknown API addresses, and the old public media folder, which is gone for good.
  app.use([API_BASE, "/api", "/uploads"], (_req, res) => void sendResponse(res, 404, "Not found", null));

  serveWebsite(app);
  app.use(errorMiddleware);
  return app;
}

/**
 * One-domain deployment: serve the built website from the same address as the
 * API, with the same rules as frontend/vercel.json. Skipped when there is no
 * build, as in development and on Render.
 */
function serveWebsite(app: Express) {
  const candidates = [env.FRONTEND_DIST_DIR, path.resolve("../frontend/dist"), path.resolve("frontend/dist")];
  const found = candidates.find((dir) => dir && fs.existsSync(path.join(dir, "app.html")));
  if (!found) return;
  const dist = path.resolve(found);
  app.use((_req, res, next) => {
    res.set({
      "X-Frame-Options": "DENY",
      "Permissions-Policy": "camera=(self), microphone=(self), geolocation=(), payment=(), usb=()",
    });
    next();
  });
  app.get("/index.html", (_req, res) => res.redirect(301, "/"));
  // Story, founder and admin links get the empty page. It names nobody, and search engines leave it out.
  app.get(["/story/*", "/upload/*", "/admin/*", "/app.html"], (_req, res) => {
    res.set("X-Robots-Tag", "noindex").sendFile(path.join(dist, "app.html"));
  });
  app.get("/404.html", (_req, res, next) => (res.set("X-Robots-Tag", "noindex"), next()));
  // The names of these files change with their content.
  app.use("/assets", express.static(path.join(dist, "assets"), { immutable: true, maxAge: "1y", index: false, redirect: false }));
  app.use(express.static(dist, { redirect: false }));
  app.get("*", (_req, res) => {
    res.status(404).set("X-Robots-Tag", "noindex").sendFile(path.join(dist, "404.html"));
  });
}
