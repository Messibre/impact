import fs from "fs";
import path from "path";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { app, chain, consent, db, filesOnDisk, founder, idle, incomingFiles, manage, media, mediaDir, publicStory, upload, useApp } from "./helpers";

useApp();
afterEach(idle);

const clip = (id: string) => request(app).get(`/api/v1/story/${id}/clip`);

describe("private people stay private", () => {
  it("stops serving the video at the same address once one person is private", async () => {
    const f = await founder();
    await upload(f, { people: [{ name: "Almaz Test", consentPublic: true }, { name: "Bekele Test", consentPublic: true }] });
    await idle();
    const url = (await publicStory(f.id)).story.generatedClipUrl;
    expect((await request(app).get(url)).status).toBe(200);

    const [person] = (await manage(f)).story.people;
    expect((await consent(f, [{ id: person.id, consentPublic: false }])).status).toBe(200);

    expect((await request(app).get(url)).status).toBe(404);
    expect((await request(app).get(url).set("Range", "bytes=0-10")).status).toBe(404);
    const after = await publicStory(f.id);
    expect(after.story.generatedClipUrl).toBeNull();
    expect(JSON.stringify(after)).not.toContain("Almaz");
    expect(after.story.visiblePeople).toEqual([{ name: "Bekele Test", role: null }]);

    await consent(f, [{ id: person.id, consentPublic: true }]);
    expect((await request(app).get(url)).status).toBe(200);
  });

  it("never serves files from the old public folder", async () => {
    const f = await founder();
    await upload(f);
    await idle();
    expect(filesOnDisk().length).toBeGreaterThanOrEqual(3);
    for (const file of filesOnDisk()) expect((await request(app).get(`/uploads/${file}`)).status).toBe(404);
  });

  it("gives visitors the same answer for a hidden and for a failed video", async () => {
    const hidden = await founder();
    await upload(hidden, { people: [{ name: "Private One", consentPublic: false }, { name: "Open Two", consentPublic: true }] });
    const failed = await founder();
    await upload(failed, { people: [{ name: "Open Two", consentPublic: true }] });
    await idle();
    await (await db()).storyMedia.update({ where: { certificateId: failed.id }, data: { generationError: "FAILED" } });
    const [a, b] = [await publicStory(hidden.id), await publicStory(failed.id)];
    expect({ story: a.story, status: a.storyStatus }).toEqual({ story: b.story, status: b.storyStatus });
  });

  it("hides the sentence when it names a private person, or when everybody is private", async () => {
    const f = await founder();
    await upload(f, { text: "Selam sews and Bekele cuts.", people: [{ name: "Selam Girma", consentPublic: true }, { name: "Bekele", consentPublic: true }] });
    expect((await publicStory(f.id)).story.milestoneText).toBe("Selam sews and Bekele cuts.");
    const people = (await manage(f)).story.people;
    await consent(f, [{ id: people.find((p: { name: string }) => p.name === "Selam Girma").id, consentPublic: false }]);
    expect((await publicStory(f.id)).story.milestoneText).toBe("");
    expect((await manage(f)).story.sentencePublic).toBe(false);
  });

  it("refuses a new sentence that names a private person", async () => {
    const f = await founder();
    const res = await upload(f, { text: "ሰላምን ይመልከቱ good work", people: [{ name: "ሰላም", consentPublic: false }] });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/name/);
  });

  it("shows no role that names a private person, and refuses a new one", async () => {
    const f = await founder();
    const refused = await upload(f, { people: [{ name: "Lina", consentPublic: false }, { name: "Dawit", role: "Teacher of Lina", consentPublic: true }] });
    expect(refused.status).toBe(400);
    expect(refused.body.message).toMatch(/role/i);
    await upload(f, { people: [{ name: "Lina", consentPublic: true }, { name: "Dawit", role: "Teacher of Lina", consentPublic: true }] });
    const role = async () => (await publicStory(f.id)).story.visiblePeople.find((p: { name: string }) => p.name === "Dawit").role;
    expect(await role()).toBe("Teacher of Lina");
    const people = (await manage(f)).story.people;
    await consent(f, [{ id: people.find((p: { name: string }) => p.name === "Lina").id, consentPublic: false }]);
    expect(await role()).toBeNull();
    expect(JSON.stringify(await publicStory(f.id))).not.toContain("Lina");
  });

  it.each([
    ["Jose sews well", "José"],
    ["José sews well", "Jose"],
    ["Annas shop is open", "Anna"],
    ["Thanks to LinaBekele", "Lina Bekele"],
    ["Thanks to Li\u200bna", "Lina"],
    ["Thanks to O and all", "O"],
    ["ipek sews well", "İpek"],
  ])("finds the private name in “%s”", async (text, name) => {
    const { mentions } = await import("../src/services/names");
    expect(mentions(text, name)).toBe(true);
  });

  it.each([
    ["We had a banner", "Ann"],
    ["The annual course", "Ann"],
    ["We planned it", "Lan"],
    ["A good day", "Lina A."],
  ])("does not see a name in “%s”", async (text, name) => {
    const { mentions } = await import("../src/services/names");
    expect(mentions(text, name)).toBe(false);
  });

  it("does not tell visitors by the waiting time that somebody is private", async () => {
    const f = await founder();
    await upload(f, { voice: media.voice(20), people: [{ name: "Private One", consentPublic: false }, { name: "Open Two", consentPublic: true }] });
    expect((await publicStory(f.id)).storyStatus).toBe("generating");
    await idle();
    expect((await publicStory(f.id)).storyStatus).toBe("no_video");
  });

  it("needs a clear choice for every person and never assumes one", async () => {
    const f = await founder();
    expect((await upload(f, { people: [{ name: "No Choice" }] })).status).toBe(400);
    const nobody = await request(app).post(`/api/v1/certificates/${f.id}/story`).set(f.auth)
      .field("milestoneText", "A good sentence").field("people", "[]").attach("voice", media.voice(5)).attach("clip", media.photo());
    expect(nobody.status).toBe(400);
    expect(nobody.body.message).toMatch(/nobody can be recognised/);
    expect(filesOnDisk().some((x) => x.endsWith(".wav") && !fs.existsSync(path.join(mediaDir, x)))).toBe(false);
    expect((await upload(f, { people: [] })).status).toBe(201);
  });

  it("lets a founder change only their own people", async () => {
    const [a, b] = [await founder(), await founder()];
    await upload(a);
    await upload(b);
    const [other] = (await manage(b)).story.people;
    expect((await consent(a, [{ id: other.id, consentPublic: false }])).status).toBe(404);
    expect((await request(app).get(`/api/v1/certificates/${b.id}/story`).set(a.auth)).status).toBe(401);
    expect((await request(app).get(`/api/v1/certificates/${b.id}/story/clip`).set(a.auth)).status).toBe(401);
    expect((await request(app).get(`/api/v1/certificates/${b.id}/story/clip`)).status).toBe(401);
  });

  it("refuses contradicting answers for one person", async () => {
    const f = await founder();
    await upload(f);
    const [p] = (await manage(f)).story.people;
    expect((await consent(f, [{ id: p.id, consentPublic: false }, { id: p.id, consentPublic: true }])).status).toBe(400);
  });
});

describe("uploads", () => {
  it.each([
    ["HTML as a clip", { clip: () => media.file("evil.html", "<script>alert(1)</script>") }],
    ["SVG as a clip", { clip: () => media.file("evil.svg", "<svg onload=alert(1)>") }],
    ["HTML named .mp4", { clip: () => media.file("evil.mp4", "<html>") }],
    ["a playlist named .mp4", { clip: () => media.file("list.mp4", "#EXTM3U\n#EXTINF:5,\nfile:///etc/passwd\n") }],
    ["a cut-off JPEG", { clip: () => media.file("half.jpg", Buffer.from("ffd8ffe000104a464946", "hex")) }],
    ["an iPhone HEIC photo", { clip: () => media.file("a.heic", Buffer.from("000000186674797068656963000000006d696631", "hex")) }],
    ["a photo as the voice", { voice: () => media.photo() }],
    ["a silent video as the voice", { voice: () => media.video("320x240", 4) }],
  ])("refuses %s and leaves nothing behind", async (_name, files) => {
    const f = await founder();
    const before = filesOnDisk();
    const res = await upload(f, Object.fromEntries(Object.entries(files).map(([k, v]) => [k, v()])));
    expect(res.status).toBe(400);
    expect(filesOnDisk()).toEqual(before);
    await vi.waitFor(() => expect(incomingFiles()).toEqual([]));
  });

  it("keeps one story and no extra files when three arrive at once", async () => {
    const f = await founder();
    const before = filesOnDisk().length;
    const answers = await Promise.all([upload(f), upload(f), upload(f)]);
    expect(answers.map((a) => a.status).sort()).toEqual([201, 409, 409]);
    expect((await upload(f)).status).toBe(409);
    await idle();
    expect(filesOnDisk().length).toBe(before + 3); // voice, clip, video
    await vi.waitFor(() => expect(incomingFiles()).toEqual([]));
  });

  it("keeps the recordings when the story was saved but the database's answer got lost", async () => {
    const f = await founder();
    const prisma = await db();
    const real = prisma.$transaction.bind(prisma) as (...args: unknown[]) => Promise<unknown>;
    const spy = vi.spyOn(prisma, "$transaction").mockImplementationOnce((async (...args: unknown[]) => {
      await real(...args);
      throw new Error("connection lost");
    }) as never);
    expect((await upload(f)).status).toBe(201);
    spy.mockRestore();
    await idle();
    expect((await clip(f.id)).status).toBe(200);
    expect(await prisma.mediaDeletion.count()).toBe(0);
  });

  it("removes the recordings later when it cannot know whether the story was saved", async () => {
    const f = await founder();
    const before = filesOnDisk();
    const prisma = await db();
    const spy = vi.spyOn(prisma, "$transaction").mockRejectedValueOnce(new Error("connection lost"));
    expect((await upload(f)).status).toBe(500);
    spy.mockRestore();
    const { cleanStorage } = await import("../src/services/storage.service");
    await cleanStorage(new Date(Date.now() + 2 * 60 * 60_000));
    expect(filesOnDisk()).toEqual(before);
  });

  it("says when a file is too large", async () => {
    const f = await founder();
    const res = await upload(f, { clip: media.file("big.mp4", Buffer.alloc(51 * 1024 * 1024)) });
    expect(res.status).toBe(413);
  });
});

describe("deleting a story", () => {
  const remove = (f: Awaited<ReturnType<typeof founder>>) => request(app).delete(`/api/v1/certificates/${f.id}/story`).set(f.auth);

  it("removes every file and every name, and keeps the certificate", async () => {
    const f = await founder();
    const before = filesOnDisk();
    await upload(f);
    await idle();
    const calls = chain.calls.length;
    const res = await remove(f);
    expect(res.body.data).toEqual({ filesDeleted: true });
    expect(filesOnDisk()).toEqual(before);
    expect(await publicStory(f.id)).toMatchObject({ storyStatus: "not_started", certificate: { id: f.id } });
    expect((await clip(f.id)).status).toBe(404);
    expect(chain.calls.length).toBe(calls);
    expect((await remove(f)).status).toBe(404);
  });

  it("leaves no video behind when the story is deleted while it is made", async () => {
    const f = await founder();
    const before = filesOnDisk();
    await upload(f, { voice: media.voice(45), clip: media.photo("6000x4000") });
    await vi.waitFor(() => expect(filesOnDisk().length).toBe(before.length + 3), { timeout: 10_000, interval: 5 });
    expect((await remove(f)).status).toBe(200);
    await idle();
    expect(filesOnDisk()).toEqual(before);
    expect(await (await db()).mediaDeletion.count()).toBe(0);
  });

  it("leaves no video behind when it is saved in the same moment as the deletion", async () => {
    const f = await founder();
    const before = filesOnDisk();
    await upload(f);
    await idle();
    const prisma = await db();
    const { id, generatedClipUrl } = await prisma.storyMedia.findUniqueOrThrow({ where: { certificateId: f.id } });
    await prisma.storyMedia.update({ where: { id }, data: { generatedClipUrl: null } });
    let deleted!: Promise<request.Response>;
    // Saves the video like the generator does, and is not done yet when the deletion arrives.
    await prisma.$transaction(async (tx) => {
      await tx.storyMedia.update({ where: { id }, data: { generatedClipUrl } });
      deleted = request(app).delete(`/api/v1/certificates/${f.id}/story`).set(f.auth).then((r) => r);
      await new Promise((r) => setTimeout(r, 500));
    });
    expect((await deleted).status).toBe(200);
    expect(filesOnDisk()).toEqual(before);
  });

  it("tries again when a file cannot be deleted, and says so", async () => {
    const f = await founder();
    await upload(f);
    await idle();
    const prisma = await db();
    const { voiceUrl } = await prisma.storyMedia.findUniqueOrThrow({ where: { certificateId: f.id } });
    const key = path.basename(voiceUrl);
    // A folder in place of the file: deleting it fails, as with a broken disk.
    fs.rmSync(path.join(mediaDir, key));
    fs.mkdirSync(path.join(mediaDir, key));
    expect((await remove(f)).body.data).toEqual({ filesDeleted: false });
    expect(await prisma.mediaDeletion.findUnique({ where: { key } })).toMatchObject({ attempts: 1 });
    fs.rmdirSync(path.join(mediaDir, key));
    fs.writeFileSync(path.join(mediaDir, key), "personal data");
    const { cleanStorage } = await import("../src/services/storage.service");
    await cleanStorage(new Date(Date.now() + 10 * 60_000));
    expect(fs.existsSync(path.join(mediaDir, key))).toBe(false);
    expect(await prisma.mediaDeletion.findUnique({ where: { key } })).toBeNull();
  });
});
