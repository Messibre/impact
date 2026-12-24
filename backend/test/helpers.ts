import { execFileSync } from "child_process";
import { randomUUID } from "crypto";
import type { Express } from "express";
import fs from "fs";
import os from "os";
import path from "path";
import { PrismaClient } from "@prisma/client";
import request from "supertest";
import { afterAll, beforeAll, beforeEach } from "vitest";
import { FakeChain } from "./fakes/fakeChain";
import { FakeCloudinary } from "./fakes/fakeCloudinary";
import { testDatabaseUrl } from "./testDatabase";

export const ADMIN = "test-admin-token-0123456789";
export const chain = new FakeChain();
export const cloudinary = new FakeCloudinary();
export const mediaDir = fs.mkdtempSync(path.join(os.tmpdir(), "poi-media-"));
export let app: Express;

export const settings = (rpc: string, images: string): NodeJS.ProcessEnv => ({
  DATABASE_URL: own.href,
  JWT_SECRET: "test-jwt-secret-0123456789-0123456789",
  JWT_EXPIRES_IN_SECONDS: "3600",
  ADMIN_TOKEN: ADMIN,
  SEPOLIA_RPC_URL: rpc,
  SIGNER_PRIVATE_KEY: "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
  EAS_SCHEMA_UID: "0x776c2a51230590510ecbdeaac00e822d62eef4c8a38414fd8bc7bd6d2d61b2cf",
  EAS_CONTRACT_ADDRESS: "0xC2679fBD37d54388Ce493F1DB75320D236e1815e",
  CLOUDINARY_URL: `cloudinary://key:secret@demo?upload_prefix=${images}`,
  CLOUDINARY_CLOUD_NAME: "demo",
  CLOUDINARY_API_KEY: "key",
  CLOUDINARY_API_SECRET: "secret",
  STORAGE_LOCAL_DIR: mediaDir,
  ISSUER_NAME: "Example Foundation",
  PUBLIC_APP_BASE_URL: "https://impact.example/",
  TRUST_PROXY_HOPS: "1",
});

const template = new URL(testDatabaseUrl());
const own = new URL(template);
own.pathname = `${template.pathname}_${randomUUID().slice(0, 8)}`;
const quoted = (url: URL) => `"${url.pathname.slice(1)}"`;

async function onServer(sql: string) {
  const server = new URL(template);
  server.pathname = "/postgres";
  const client = new PrismaClient({ datasourceUrl: server.href });
  await client.$executeRawUnsafe(sql).finally(() => client.$disconnect());
}

/** Starts the real app on fakes. Call once at the top of a test file. */
export function useApp() {
  beforeAll(async () => {
    await onServer(`CREATE DATABASE ${quoted(own)} TEMPLATE ${quoted(template)}`);
    Object.assign(process.env, settings(await chain.start(), await cloudinary.start()));
    const storage = await import("../src/services/storage.service");
    await storage.prepareStorage();
  });
  beforeEach(async () => {
    // A new app has new, empty limits.
    app = (await import("../src/app")).createApp();
    (await import("../src/services/proof.service")).forgetProofs();
    chain.reset();
    cloudinary.fail = false;
  });
  afterAll(async () => {
    await idle();
    await (await db()).$disconnect();
    await Promise.all([chain.stop(), cloudinary.stop()]);
    fs.rmSync(mediaDir, { recursive: true, force: true });
    await onServer(`DROP DATABASE ${quoted(own)}`);
  });
}

export const db = async () => (await import("../src/utils/prisma")).prisma;
export const idle = async () => (await import("../src/services/generator.service")).generationIdle();
export const filesOnDisk = () => fs.readdirSync(mediaDir).filter((f) => f !== "incoming").sort();
export const incomingFiles = () => fs.readdirSync(path.join(mediaDir, "incoming"));

export const form = (over: Record<string, string> = {}) => ({
  issueId: randomUUID(),
  workshopName: "Example sewing workshop",
  region: "Example Town",
  sdgIndicator: "SDG 8",
  milestoneDate: "2026-03-10",
  coverageAmount: "24",
  ...over,
});

export const sendIssue = (body: object) =>
  request(app).post("/api/v1/admin/certificates").set("Authorization", `Bearer ${ADMIN}`).send(body);
export const checkIssue = (issueId: string) =>
  request(app).post(`/api/v1/admin/issues/${issueId}/check`).set("Authorization", `Bearer ${ADMIN}`);

/** Issues a certificate and waits until it is confirmed, as the admin page does. */
export async function issue(over: Record<string, string> = {}) {
  const body = form(over);
  let res = await sendIssue(body);
  for (let i = 0; i < 5 && res.body.data?.status === "sent"; i++) res = await checkIssue(body.issueId);
  if (res.body.data?.status !== "issued") throw new Error(`not issued: ${JSON.stringify(res.body)}`);
  return { id: res.body.data.certificateId as string, password: res.body.data.founderPassword as string, issueId: body.issueId };
}

export const login = (certificateId: string, password: string, address = "203.0.113.1") =>
  request(app).post("/api/v1/auth/founder-login").set("X-Forwarded-For", address).send({ certificateId, password });

export async function founder() {
  const certificate = await issue();
  const token = (await login(certificate.id, certificate.password)).body.data.token as string;
  return { ...certificate, token, auth: { Authorization: `Bearer ${token}` } };
}
export type Founder = Awaited<ReturnType<typeof founder>>;

export interface TestPerson {
  name: string;
  role?: string;
  consentPublic?: boolean;
}

export const upload = (
  f: Pick<Founder, "id" | "auth">,
  { voice = media.voice(5), clip = media.photo(), text = "24 people finished the course.", people = [{ name: "Test Person", consentPublic: true }] as TestPerson[] } = {}
) =>
  request(app)
    .post(`/api/v1/certificates/${f.id}/story`)
    .set(f.auth)
    .field("milestoneText", text)
    .field("people", JSON.stringify(people))
    .field("nobodyRecognisable", String(people.length === 0))
    .attach("voice", voice)
    .attach("clip", clip);

export const publicStory = async (id: string) => (await request(app).get(`/api/v1/story/${id}`)).body.data;
export const manage = async (f: Founder) => (await request(app).get(`/api/v1/certificates/${f.id}/story`).set(f.auth)).body.data;
export const consent = (f: Founder, people: { id: string; consentPublic: boolean }[]) =>
  request(app).patch(`/api/v1/certificates/${f.id}/consent`).set(f.auth).send({ people });

// --- invented media, made by ffmpeg ---------------------------------------
const made = fs.mkdtempSync(path.join(os.tmpdir(), "poi-made-"));
function make(name: string, ...args: string[]): string {
  const file = path.join(made, name);
  if (!fs.existsSync(file)) execFileSync("ffmpeg", ["-v", "error", "-y", ...args, file]);
  return file;
}
export const media = {
  voice: (seconds: number) => make(`voice${seconds}.wav`, "-f", "lavfi", "-i", `sine=330:duration=${seconds}`),
  /** Like a browser recording: WebM without a length in the header. */
  browserVoice: (seconds: number) =>
    make(`voice${seconds}.webm`, "-f", "lavfi", "-i", `sine=330:duration=${seconds}`, "-c:a", "libopus", "-live", "1", "-f", "webm"),
  photo: (size = "1201x901") => make(`photo${size}.jpg`, "-f", "lavfi", "-i", `testsrc2=size=${size}:rate=1:duration=1`, "-frames:v", "1"),
  video: (size: string, seconds: number, ...extra: string[]) =>
    make(`video${size}-${seconds}${extra.length}.mp4`, "-f", "lavfi", "-i", `testsrc2=size=${size}:rate=30:duration=${seconds}`, "-pix_fmt", "yuv420p", ...extra),
  file: (name: string, content: string | Buffer) => {
    const file = path.join(made, name);
    fs.writeFileSync(file, content);
    return file;
  },
};

export function probe(file: string) {
  const out = execFileSync("ffprobe", [
    "-v", "error", "-show_entries", "stream=codec_name,pix_fmt,width,height:format=duration:format_tags", "-of", "json", file,
  ]);
  const { streams, format } = JSON.parse(out.toString());
  const video = streams.find((s: { width?: number }) => s.width);
  return { seconds: Number(format.duration), codecs: streams.map((s: { codec_name: string }) => s.codec_name).sort(), ...video, tags: format.tags };
}

/** Average strength of sharp edges in a picture, 0 to 255. A blurred picture has none. */
export function edges(file: string): number {
  const gray = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-vf", "scale=960:-2,format=gray,edgedetect", "-f", "rawvideo", "-"], {
    maxBuffer: 50_000_000,
  });
  return gray.reduce((sum, v) => sum + v, 0) / gray.length;
}
