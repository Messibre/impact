import fs from "fs";
import os from "os";
import path from "path";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { app, issue, useApp } from "./helpers";

const dist = fs.mkdtempSync(path.join(os.tmpdir(), "poi-website-"));
const write = (name: string, content: string) => fs.writeFileSync(path.join(dist, name), content);
fs.mkdirSync(path.join(dist, "assets"));
write("index.html", "the home page");
write("app.html", "the empty page");
write("404.html", "the not found page");
write("robots.txt", "User-agent: *");
write("assets/index-abc123.js", "run()");
process.env.FRONTEND_DIST_DIR = dist;

useApp();
afterAll(() => fs.rmSync(dist, { recursive: true, force: true }));

const ID = `0x${"ab".repeat(32)}`;

describe("website and API on one address", () => {
  it("serves the home page, which search engines may list", async () => {
    const res = await request(app).get("/").expect(200);
    expect(res.text).toBe("the home page");
    expect(res.headers["x-robots-tag"]).toBeUndefined();
    await request(app).get("/index.html").expect(301).expect("Location", "/");
    await request(app).get("/robots.txt").expect(200, "User-agent: *");
  });

  it.each([`/story/${ID}`, `/upload/${ID}`, `/upload/${ID}/dashboard`, "/admin/issue"])("keeps %s out of search engines", async (link) => {
    const res = await request(app).get(link).expect(200);
    expect(res.text).toBe("the empty page");
    expect(res.headers["x-robots-tag"]).toBe("noindex");
  });

  it.each(["/something", "/story", "/assets/index-old.js", "/missing.png", "/assets/", "/a/b/c"])("answers %s with a real 404", async (link) => {
    const res = await request(app).get(link).expect(404);
    expect(res.text).toBe("the not found page");
    expect(res.headers["cache-control"] ?? "").not.toContain("immutable");
  });

  it("lets browsers keep files whose name changes with their content, but not pages", async () => {
    const file = await request(app).get("/assets/index-abc123.js").expect(200);
    expect(file.headers["cache-control"]).toBe("public, max-age=31536000, immutable");
    for (const link of ["/", `/story/${ID}`]) {
      expect((await request(app).get(link)).headers["cache-control"]).toContain("max-age=0");
    }
  });

  it("protects every page and still allows its own camera and microphone", async () => {
    for (const link of ["/", `/upload/${ID}/dashboard`, "/something"]) {
      const { headers } = await request(app).get(link);
      expect(headers["x-content-type-options"]).toBe("nosniff");
      expect(headers["x-frame-options"]).toBe("DENY");
      expect(headers["referrer-policy"]).toBe("no-referrer");
      expect(headers["permissions-policy"]).toMatch(/camera=\(self\), microphone=\(self\)/);
    }
  });

  it("leaves the API as it is", async () => {
    const { id } = await issue();
    const story = await request(app).get(`/api/v1/story/${id}`).expect(200);
    expect(story.body.data.certificate.id).toBe(id);
    for (const link of ["/api/v1/unknown", "/api/other", "/uploads/clip.mp4"]) {
      const res = await request(app).get(link).expect(404);
      expect(res.body).toMatchObject({ success: false, message: "Not found" });
    }
  });
});
