import fs from "fs";
import path from "path";
import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { app, db, founder, idle, manage, media, mediaDir, probe, publicStory, upload, useApp } from "./helpers";

useApp();
afterEach(idle);

const clip = (id: string) => request(app).get(`/api/v1/story/${id}/clip`);
const videoFile = async (id: string) => {
  const story = await (await db()).storyMedia.findUniqueOrThrow({ where: { certificateId: id } });
  return path.join(mediaDir, path.basename(story.generatedClipUrl!));
};

describe("the video", () => {
  it("can be played, searched and is not kept by caches", async () => {
    const f = await founder();
    await upload(f);
    await idle();
    const part = await clip(f.id).set("Range", "bytes=0-99");
    expect(part.status).toBe(206);
    expect(part.headers["content-range"]).toMatch(/^bytes 0-99\/\d+$/);
    expect(part.headers).toMatchObject({
      "cache-control": "private, no-store",
      "content-type": "video/mp4",
      "x-content-type-options": "nosniff",
      "cross-origin-resource-policy": "cross-origin",
    });
    expect(part.headers.etag).toBeUndefined();
  });

  it("gives the founder a preview that visitors cannot open", async () => {
    const f = await founder();
    await upload(f, { people: [{ name: "Private One", consentPublic: false }] });
    await idle();
    expect((await clip(f.id)).status).toBe(404);
    const preview = await request(app).get(`/api/v1/certificates/${f.id}/story/clip`).set(f.auth);
    expect(preview.status).toBe(200);
    expect(preview.headers["cache-control"]).toBe("private, no-store");
  });

  it.each([
    ["a photo lasts as long as the voice", 5, () => media.photo(), 5, [1200, 900]],
    ["a short clip does not cut the voice", 8, () => media.video("640x360", 2), 8, [640, 360]],
    ["a long voice ends at 30 seconds", 45, () => media.photo("641x363"), 30, [640, 362]],
    ["a vertical phone video keeps its shape", 5, () => media.video("720x1280", 7), 5, [720, 1280]],
    ["a very large photo is made smaller", 4, () => media.photo("6000x4000"), 4, [1280, 852]],
  ])("%s", async (_name, voice, file, seconds, [width, height]) => {
    const f = await founder();
    expect((await upload(f, { voice: media.voice(voice), clip: file() })).status).toBe(201);
    await idle();
    expect((await manage(f)).story.video).toEqual({ state: "ready", reason: null });
    const result = probe(await videoFile(f.id));
    expect(result.seconds).toBeCloseTo(seconds, 0);
    expect(result).toMatchObject({ codecs: ["aac", "h264"], pix_fmt: "yuv420p", width, height });
  });

  it("does not contain the place of recording", async () => {
    const f = await founder();
    const phone = media.video("320x240", 4, "-movflags", "use_metadata_tags", "-metadata", "location=+09.0300+038.7400/", "-metadata", "title=Secret place");
    await upload(f, { clip: phone });
    await idle();
    const bytes = fs.readFileSync(await videoFile(f.id));
    expect(fs.readFileSync(phone).includes("+09.03")).toBe(true);
    expect(bytes.includes("+09.03")).toBe(false);
    expect(bytes.includes("Secret place")).toBe(false);
  });

  it("measures browser recordings that carry no length", async () => {
    const f = await founder();
    const short = await upload(f, { voice: media.browserVoice(1) });
    expect(short.status).toBe(400);
    expect(short.body.message).toMatch(/too short/);
    expect((await upload(f, { voice: media.browserVoice(6) })).status).toBe(201);
    await idle();
    expect(probe(await videoFile(f.id)).seconds).toBeCloseTo(6, 0);
  });

  it("reports a failure with a reason, and can be made again", async () => {
    const f = await founder();
    await upload(f);
    await idle();
    const story = await (await db()).storyMedia.findUniqueOrThrow({ where: { certificateId: f.id } });
    const voice = path.join(mediaDir, path.basename(story.voiceUrl));
    const bytes = fs.readFileSync(voice);
    fs.writeFileSync(voice, "broken");
    const again = () => request(app).post(`/api/v1/certificates/${f.id}/story/video`).set(f.auth);
    expect((await again()).status).toBe(202);
    await idle();
    expect((await manage(f)).story.video).toEqual({ state: "failed", reason: "FAILED" });
    expect((await publicStory(f.id)).storyStatus).toBe("no_video");
    fs.writeFileSync(voice, bytes);
    await again();
    await idle();
    expect((await manage(f)).story.video.state).toBe("ready");
  });

  it("continues unfinished videos at start, and gives up on one that keeps crashing", async () => {
    const { recoverGeneration } = await import("../src/services/generator.service");
    const prisma = await db();
    const [a, b] = [await founder(), await founder()];
    await upload(a);
    await upload(b);
    await idle();
    await prisma.storyMedia.update({ where: { certificateId: a.id }, data: { generatedClipUrl: null, generationAttempts: 1 } });
    await prisma.storyMedia.update({ where: { certificateId: b.id }, data: { generatedClipUrl: null, generationAttempts: 3 } });
    expect((await publicStory(a.id)).storyStatus).toBe("generating");
    await recoverGeneration();
    await idle();
    expect((await publicStory(a.id)).storyStatus).toBe("ready");
    expect((await manage(b)).story.video.state).toBe("failed");
  });

  it("makes videos from the first version again and does not show them until then", async () => {
    const { recoverGeneration } = await import("../src/services/generator.service");
    const f = await founder();
    await upload(f);
    await idle();
    const old = await videoFile(f.id);
    await (await db()).storyMedia.update({ where: { certificateId: f.id }, data: { generationAttempts: 0 } });
    expect((await clip(f.id)).status).toBe(404);
    await recoverGeneration();
    await idle();
    expect((await clip(f.id)).status).toBe(200);
    expect(fs.existsSync(old)).toBe(false);
  });
});
