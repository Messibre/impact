import request from "supertest";
import { describe, expect, it } from "vitest";
import { ADMIN, app, chain, checkIssue, founder, form, issue, login, manage, consent, publicStory, sendIssue, upload, useApp } from "./helpers";

useApp();
const proof = async (id: string) => (await request(app).get(`/api/v1/story/${id}/proof`)).body.data;
const forget = async () => (await import("../src/services/proof.service")).forgetProofs();

describe("founder login", () => {
  it("does not let a stranger lock the founder out", async () => {
    const { id, password } = await issue();
    for (let i = 0; i < 6; i++) await login(id, "wrong", "198.51.100.7");
    expect((await login(id, password, "198.51.100.7")).status).toBe(429);
    expect((await login(id, password, "203.0.113.9")).status).toBe(200);
  });

  it("allows five wrong tries, also when they arrive at the same time or with the id written differently", async () => {
    const { id } = await issue();
    const spellings = [id, id.toUpperCase().replace("0X", "0x"), ` ${id}`];
    const answers = await Promise.all(Array.from({ length: 12 }, (_, i) => login(spellings[i % 3], "wrong")));
    expect(answers.filter((a) => a.status === 401)).toHaveLength(5);
    expect(answers.filter((a) => a.status === 429)).toHaveLength(7);
  });

  it("accepts the password with capitals, spaces and without dashes", async () => {
    const { id, password } = await issue();
    expect((await login(id, password.toUpperCase().replace(/-/g, " "))).status).toBe(200);
    expect((await login(id, ` ${password.replace(/-/g, "")}`)).status).toBe(200);
  });

  it("refuses a token that is unsigned, foreign or for another certificate", async () => {
    const f = await founder();
    const other = await issue();
    const unsigned = [Buffer.from('{"alg":"none"}').toString("base64url"), f.token.split(".")[1], ""].join(".");
    const open = (id: string, token: string) => request(app).get(`/api/v1/certificates/${id}/story`).set("Authorization", `Bearer ${token}`);
    expect((await open(f.id, unsigned)).status).toBe(401);
    expect((await open(other.id, f.token)).status).toBe(401);
    expect((await open(f.id, f.token)).status).toBe(200);
  });
});

describe("admin token", () => {
  it("is checked, and guessing is limited while correct use is not", async () => {
    const ask = (token: string) => request(app).get("/api/v1/admin/overview").set("Authorization", `Bearer ${token}`);
    for (let i = 0; i < 25; i++) expect((await ask(ADMIN)).status).toBe(200);
    for (let i = 0; i < 20; i++) expect((await ask("wrong")).status).toBe(401);
    expect((await ask("wrong")).status).toBe(429);
  });
});

it("the admin finds every certificate, also old ones, to make a new password", async () => {
  const db = await (await import("./helpers")).db();
  const { id } = await issue();
  const old = await db.certificate.findUniqueOrThrow({ where: { id }, include: { founder: true } });
  const { id: _f, ...founder } = old.founder;
  for (let i = 1; i <= 60; i++) {
    const copy = await db.founder.create({ data: { ...founder, passwordHash: `none-${i}` } });
    const { founder: _founder, ...rest } = old;
    await db.certificate.create({ data: { ...rest, id: "0x" + i.toString(16).padStart(64, "0"), txHash: `0x${i}`, founderId: copy.id } });
  }
  const list = await request(app).get("/api/v1/admin/overview").set("Authorization", `Bearer ${ADMIN}`);
  expect(list.body.data.certificates.length).toBeGreaterThanOrEqual(61);
  expect(list.body.data.issuerName).toBe("Example Foundation");
});

describe("certificate ids", () => {
  it.each(["abc", "0x123", "0x" + "g".repeat(64), "%ZZ", "..%2Fadmin"])("answers %s with a client error, not a crash", async (id) => {
    for (const path of [`/story/${id}`, `/story/${id}/clip`, `/story/${id}/proof`]) {
      const res = await request(app).get(`/api/v1${path}`);
      expect([400, 404]).toContain(res.status);
    }
    expect([400, 404]).toContain((await login(id, "x")).status);
  });
  it("does not ask the chain about ids we never issued", async () => {
    const calls = chain.calls.length;
    expect((await request(app).get(`/api/v1/story/0x${"a".repeat(64)}/proof`)).status).toBe(404);
    expect(chain.calls.length).toBe(calls);
  });
  it("points to the certificate when somebody uses the transaction number", async () => {
    const { id } = await issue();
    const { txHash } = (await publicStory(id)).certificate;
    const res = await request(app).get(`/api/v1/story/${txHash}`);
    expect(res.status).toBe(404);
    expect(res.body.data).toEqual({ certificateId: id });
  });
  it("accepts an id in capitals", async () => {
    const { id } = await issue();
    expect((await publicStory("0x" + id.slice(2).toUpperCase())).certificate.id).toBe(id);
  });
});

describe("proof from the chain", () => {
  it("is verified with the values from the chain", async () => {
    const { id } = await issue();
    expect(await proof(id)).toMatchObject({
      status: "verified",
      differences: [],
      record: { region: "Example Town", milestoneDate: "2026-03-10T00:00:00.000Z", sdgIndicator: "SDG 8", coverageAmount: 24 },
    });
  });

  it("says revoked, not found, not ours and could not check", async () => {
    const { id } = await issue();
    chain.revoke(id);
    expect(await proof(id)).toMatchObject({ status: "revoked", revokedAt: expect.any(String) });

    const record = chain.attestations.get(id)!;
    await forget();
    chain.attestations.set(id, { ...record, attester: "0x000000000000000000000000000000000000dEaD" });
    expect((await proof(id)).status).toBe("not_ours");
    await forget();
    chain.attestations.set(id, { ...record, schema: "0x" + "12".repeat(32) });
    expect((await proof(id)).status).toBe("not_ours");
    await forget();
    chain.attestations.delete(id);
    expect((await proof(id)).status).toBe("not_found");
    await forget();
    chain.mode = "down";
    expect((await proof(id)).status).toBe("unavailable");
    chain.attestations.set(id, { ...record, revocationTime: 0n });
    chain.mode = "ok";
    expect((await proof(id)).status).toBe("verified"); // a failed check is not remembered
  });

  it("warns when our database says something else", async () => {
    const { id } = await issue();
    await (await import("./helpers")).db().then((p) =>
      p.certificate.update({ where: { id }, data: { sdgIndicator: "SDG 1", milestoneDate: new Date("2020-01-01") } })
    );
    const p = await proof(id);
    expect(p.differences.sort()).toEqual(["milestoneDate", "sdgIndicator"]);
    expect(p.record.sdgIndicator).toBe("SDG 8");
  });

  it("does not call a photo recorded when the record holds none", async () => {
    const { id } = await issue();
    const db = await (await import("./helpers")).db();
    await db.certificate.update({ where: { id }, data: { certificateImageUrl: "https://res.cloudinary.com/demo/later.jpg" } });
    expect((await proof(id)).differences).toEqual(["photo"]);
  });

  it("does not show coverage 0 when none was given", async () => {
    const { id } = await issue({ coverageAmount: "" });
    expect((await proof(id)).record.coverageAmount).toBeNull();
  });
});

describe("without the blockchain", () => {
  it("shows the story and lets the founder manage consent", async () => {
    const f = await founder();
    await upload(f);
    chain.mode = "down";
    expect((await publicStory(f.id)).certificate.region).toBe("Example Town");
    const [person] = (await manage(f)).story.people;
    expect((await consent(f, [{ id: person.id, consentPublic: false }])).status).toBe(200);
    expect((await publicStory(f.id)).story.visiblePeople).toEqual([]);
  });
});

describe("answers in general", () => {
  it("are never cached and never indexed", async () => {
    const { id } = await issue();
    const res = await request(app).get(`/api/v1/story/${id}`);
    expect(res.headers).toMatchObject({ "cache-control": "no-store", "x-robots-tag": "noindex", "x-content-type-options": "nosniff" });
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });
  it("turn broken requests into client errors", async () => {
    const bad = await request(app).post("/api/v1/auth/founder-login").set("Content-Type", "application/json").send("{broken");
    expect(bad.status).toBe(400);
    const big = await request(app).post("/api/v1/auth/founder-login").send({ password: "x".repeat(200_000) });
    expect(big.status).toBe(413);
  });
  it("keep the node address with its key out of the logs", async () => {
    const { vi } = await import("vitest");
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    chain.mode = "down";
    await sendIssue(form());
    await checkIssue("nothing");
    const lines = log.mock.calls.flat().join(" ");
    log.mockRestore();
    expect(lines).toContain("[chain]");
    expect(lines).not.toContain(process.env.SEPOLIA_RPC_URL);
  });
});

it("warns once when a proxy is in front of the server but the setting says there is none", async () => {
  const { warnAboutProxy } = await import("../src/middlewares/rateLimit.middleware");
  const lines: string[] = [];
  const check = warnAboutProxy(0, (line) => lines.push(line));
  const visit = (headers: object) => check({ headers } as never, {} as never, () => undefined);
  visit({});
  expect(lines).toEqual([]);
  visit({ "x-forwarded-for": "203.0.113.1" });
  visit({ "x-forwarded-for": "203.0.113.1" });
  expect(lines).toHaveLength(1);
  expect(lines[0]).toMatch(/TRUST_PROXY_HOPS/);
});
