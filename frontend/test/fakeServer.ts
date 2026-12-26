import { AxiosError, InternalAxiosRequestConfig } from "axios";
import { api } from "../src/lib/api";
import type { FounderView } from "../src/hooks/useFounder";
import type { Proof, StoryView } from "../src/hooks/useStory";

/** Stands in for the server at the HTTP border, so pages and hooks run unchanged. */
export const ID = "0x" + "ab".repeat(32);

export interface Call {
  method: string;
  url: string;
  body: any;
  token: string | null;
}
type Answer = { status?: number; data?: unknown; message?: string } | "no-connection";
type Handler = (call: Call, config: InternalAxiosRequestConfig) => Answer | Promise<Answer>;

export function fakeServer(routes: Record<string, Handler | Answer>) {
  const calls: Call[] = [];
  api.defaults.adapter = async (config) => {
    const method = (config.method ?? "get").toUpperCase();
    const body = typeof config.data === "string" ? JSON.parse(config.data) : config.data instanceof FormData ? Object.fromEntries(config.data) : config.data;
    const call: Call = { method, url: config.url!, body, token: String(config.headers.Authorization ?? "").replace("Bearer ", "") || null };
    calls.push(call);
    const route = routes[`${method} ${config.url}`];
    if (!route) throw new Error(`The test has no answer for ${method} ${config.url}`);
    const answer = typeof route === "function" ? await route(call, config) : route;
    if (answer === "no-connection") throw new AxiosError("Network Error", "ERR_NETWORK", config);
    const status = answer.status ?? 200;
    const raw = config.responseType === "blob";
    const response = {
      status, statusText: "", headers: {}, config,
      data: raw && status < 400 ? answer.data : { statusCode: status, success: status < 400, message: answer.message ?? "", data: answer.data ?? null },
    };
    if (status >= 400) throw new AxiosError("refused", "ERR", config, null, response);
    return response;
  };
  return { calls, count: (key: string) => calls.filter((c) => `${c.method} ${c.url}` === key).length };
}

const facts = { region: "Example Valley", milestoneDate: "2026-06-05T00:00:00.000Z", sdgIndicator: "SDG 8", coverageAmount: 24 };

export const story = (part: Partial<StoryView> = {}): StoryView => ({
  certificate: { id: ID, ...facts, txHash: "0x" + "cd".repeat(32), chainNetwork: "sepolia", certificateImageUrl: null, issuerName: "Example Foundation" },
  story: { generatedClipUrl: `/api/v1/story/${ID}/clip`, milestoneText: "We opened our workshop.", visiblePeople: [{ name: "Example Person", role: "Trainer" }] },
  storyStatus: "ready",
  ...part,
});

export const proof = (part: Partial<Proof> = {}): Proof => ({
  status: "verified",
  checkedAt: "2026-07-01T10:00:00.000Z",
  record: { ...facts, recordedAt: "2026-06-06T09:30:00.000Z", signedBy: "0x" + "12".repeat(20) },
  revokedAt: null,
  differences: [],
  ...part,
});

export const founder = (part: Partial<NonNullable<FounderView["story"]>> | null = {}): FounderView => ({
  certificate: { id: ID, workshopName: "Example Workshop", ...facts },
  story: part && {
    milestoneText: "We opened our workshop.",
    sentencePublic: true,
    videoPublic: true,
    video: { state: "ready", reason: null },
    people: [
      { id: "p1", name: "Person One", role: null, publicRole: null, consentPublic: true },
      { id: "p2", name: "Person Two", role: "Trainer", publicRole: "Trainer", consentPublic: true },
    ],
    ...part,
  },
});

export const sound = () => new File([new Uint8Array(2000)], "voice.m4a", { type: "audio/mp4" });
export const photo = () => new File([new Uint8Array(2000)], "clip.jpg", { type: "image/jpeg" });
