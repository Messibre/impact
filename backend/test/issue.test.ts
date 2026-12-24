import { randomUUID } from "crypto";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { ADMIN, app, chain, checkIssue, cloudinary, db, edges, form, issue, login, media, sendIssue, useApp } from "./helpers";

useApp();

const issuedOnChain = (region: string) =>
  [...chain.attestations.values()].filter((a) => Buffer.from(a.data.slice(2), "hex").includes(region)).length;

describe("issuing a certificate", () => {
  it("writes founder, certificate and password, and gives back working links", async () => {
    const { id, password } = await issue({ region: "Links Town" });
    expect((await login(id, password)).status).toBe(200);
    const row = await (await db()).certificateIssue.findFirstOrThrow({ where: { certificateId: id } });
    expect(row.status).toBe("ISSUED");
    const list = await request(app).get("/api/v1/admin/overview").set("Authorization", `Bearer ${ADMIN}`);
    expect(list.body.data.certificates[0]).toMatchObject({
      certificateId: id,
      qrUrl: `https://impact.example/story/${id}`, // no double slash although the setting ends with one
      uploadUrl: `https://impact.example/upload/${id}`,
    });
  });

  it("creates one certificate when the network's answer to the transaction is lost", async () => {
    const body = form({ region: "Lost Answer Town" });
    chain.mode = "lose-send-answer";
    const first = await sendIssue(body);
    expect(first.status).toBeLessThan(300); // never "failed, please retry"
    chain.mode = "ok";
    const last = first.body.data.status === "issued" ? first : await checkIssue(body.issueId);
    expect(last.body.data.status).toBe("issued");
    expect(last.body.data.founderPassword).toBeTruthy();
    expect(issuedOnChain("Lost Answer Town")).toBe(1);
  });

  it("creates one certificate for a double click", async () => {
    const body = form({ region: "Double Click Town" });
    const answers = await Promise.all([sendIssue(body), sendIssue(body), sendIssue(body)]);
    expect(answers.every((a) => a.status < 300)).toBe(true);
    await checkIssue(body.issueId);
    await checkIssue(body.issueId);
    expect(issuedOnChain("Double Click Town")).toBe(1);
    expect(await (await db()).founder.count({ where: { region: "Double Click Town" } })).toBe(1);
  });

  it("shows the password in exactly one of several answers", async () => {
    const body = form();
    chain.mode = "no-mining";
    await sendIssue(body);
    chain.setMode("ok");
    const answers = [await checkIssue(body.issueId), await checkIssue(body.issueId), await checkIssue(body.issueId)];
    expect(answers.filter((a) => a.body.data.founderPassword)).toHaveLength(1);
  });

  it("issues two different certificates at the same moment", async () => {
    const [a, b] = await Promise.all([issue({ region: "Same Moment A" }), issue({ region: "Same Moment B" })]);
    expect(a.id).not.toBe(b.id);
  });

  it("continues after the database failed behind a successful transaction", async () => {
    const body = form({ region: "Broken Database Town" });
    const prisma = await db();
    await prisma.$executeRawUnsafe(`ALTER TABLE proof_of_impact."Certificate" ADD CONSTRAINT broken CHECK (false) NOT VALID`);
    try {
      let res = await sendIssue(body);
      if (res.status === 202) res = await checkIssue(body.issueId);
      expect(res.status).toBe(500);
      expect(await prisma.founder.count({ where: { region: "Broken Database Town" } })).toBe(0); // nothing half written
    } finally {
      await prisma.$executeRawUnsafe(`ALTER TABLE proof_of_impact."Certificate" DROP CONSTRAINT broken`);
    }
    const after = await checkIssue(body.issueId);
    expect(after.body.data.status).toBe("issued");
    expect((await login(after.body.data.certificateId, after.body.data.founderPassword)).status).toBe(200);
    expect(issuedOnChain("Broken Database Town")).toBe(1);
  });

  it("does not send anything when the chain is down, and works on the next try", async () => {
    const body = form({ region: "Chain Down Town" });
    chain.mode = "down";
    const res = await sendIssue(body);
    expect(res.status).toBe(503);
    expect(res.body.message).toMatch(/nothing was issued/i);
    chain.mode = "ok";
    await sendIssue(body);
    await checkIssue(body.issueId);
    expect(issuedOnChain("Chain Down Town")).toBe(1);
  });

  it("says that nothing was issued when the transaction failed, and removes the photo", async () => {
    chain.mode = "revert";
    const body = form();
    const before = cloudinary.deleted.length;
    let res = await request(app).post("/api/v1/admin/certificates").set("Authorization", `Bearer ${ADMIN}`).field(body).attach("image", media.photo());
    if (res.status === 202) res = await checkIssue(body.issueId);
    expect(res.body.data).toMatchObject({ status: "failed", certificateId: null });
    expect(cloudinary.deleted.length).toBe(before + 1);
  });

  it("explains an empty wallet", async () => {
    chain.balance = 0n;
    const res = await sendIssue(form());
    expect(res.status).toBe(502);
    expect(res.body.message).toMatch(/too little test ETH/);
  });

  it("refuses the same form id with other details", async () => {
    const body = form();
    await sendIssue(body);
    expect((await sendIssue({ ...body, region: "Other Town" })).status).toBe(409);
  });

  it.each([
    [{ coverageAmount: "3000000000" }, /too large/],
    [{ coverageAmount: "0" }, /at least 1/],
    [{ coverageAmount: "1.5" }, /whole number/],
    [{ milestoneDate: "2024-02-30" }, /does not exist/],
    [{ milestoneDate: "03/04/2024" }, /must look like/],
    [{ milestoneDate: "2999-01-01" }, /future/],
    [{ region: "   " }, /required/],
    [{ region: "call +251 911 234567" }, /phone number/],
    [{ workshopName: "a@b.example" }, /e-mail/],
    [{ issueId: "" }, /reload/],
  ])("refuses %o before anything is sent", async (over, message) => {
    const sent = chain.accepted.size;
    const res = await sendIssue(form(over as Record<string, string>));
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(message);
    expect(chain.accepted.size).toBe(sent);
  });
});

describe("the workshop photo", () => {
  const withPhoto = (body: Record<string, string>) =>
    request(app).post("/api/v1/admin/certificates").set("Authorization", `Bearer ${ADMIN}`).field(body).attach("image", media.photo());

  it("is blurred before it leaves our server", async () => {
    const res = await request(app).post("/api/v1/admin/certificates").set("Authorization", `Bearer ${ADMIN}`).field(form()).attach("image", media.photo());
    expect(res.status).toBeLessThan(300);
    const sent = cloudinary.received.at(-1)!;
    expect(sent.subarray(0, 2).toString("hex")).toBe("ffd8");
    expect(edges(media.photo())).toBeGreaterThan(1);
    expect(edges(media.file("sent.jpg", sent))).toBeLessThan(0.2);
  });

  it("stays when the certificate was saved but the database's answer got lost", async () => {
    const prisma = await db();
    const deleted = cloudinary.deleted.length;
    const real = prisma.$transaction.bind(prisma) as (...args: unknown[]) => Promise<unknown>;
    const spy = vi.spyOn(prisma, "$transaction").mockImplementationOnce((async (...args: unknown[]) => {
      await real(...args);
      throw new Error("connection lost");
    }) as never);
    const res = await withPhoto(form());
    spy.mockRestore();
    expect(res.status).toBe(201);
    expect(res.body.data.certificateImageUrl).toBeTruthy();
    expect(cloudinary.deleted.length).toBe(deleted);
  });

  it("is stored once when the form arrives several times at once", async () => {
    const [sent, deleted] = [cloudinary.received.length, cloudinary.deleted.length];
    const body = form();
    await Promise.all([1, 2, 3].map(() => withPhoto(body)));
    expect(cloudinary.received.length - sent - (cloudinary.deleted.length - deleted)).toBe(1);
  });

  it("is refused when it is not a photo", async () => {
    const res = await request(app).post("/api/v1/admin/certificates").set("Authorization", `Bearer ${ADMIN}`).field(form())
      .attach("image", media.file("evil.svg", "<svg onload=alert(1)>"));
    expect(res.status).toBe(400);
  });
});

describe("a new founder password", () => {
  it("replaces the old one and ends old logins", async () => {
    const { id, password } = await issue();
    const token = (await login(id, password)).body.data.token;
    const use = () => request(app).get(`/api/v1/certificates/${id}/story`).set("Authorization", `Bearer ${token}`);
    expect((await use()).status).toBe(200);
    const res = await request(app).post(`/api/v1/admin/certificates/${id}/password`).set("Authorization", `Bearer ${ADMIN}`);
    expect((await use()).status).toBe(401);
    expect((await login(id, password)).status).toBe(401);
    expect((await login(id, res.body.data.founderPassword)).status).toBe(200);
  });

  it("needs the admin token", async () => {
    const { id } = await issue();
    expect((await request(app).post(`/api/v1/admin/certificates/${id}/password`)).status).toBe(401);
    expect((await checkIssueWithout(randomUUID())).status).toBe(401);
  });
  const checkIssueWithout = (id: string) => request(app).post(`/api/v1/admin/issues/${id}/check`);
});
