import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { IssueForm, useIssue } from "../src/hooks/useAdmin";
import { useCopy } from "../src/hooks/useCopy";
import { useConsent, useFounderStory, useSendStory } from "../src/hooks/useFounder";
import { useRecorder } from "../src/hooks/useRecorder";
import { useStory } from "../src/hooks/useStory";
import { sessionState, startSession } from "../src/lib/session";
import { emptyDraft } from "../src/lib/draft";
import { fakeServer, founder, ID, photo, sound, story } from "./fakeServer";
import { wrapper } from "./render";

const STORY = `/certificates/${ID}/story`;

describe("recorder", () => {
  const track = { stop: vi.fn() };
  let recorders: FakeRecorder[] = [];
  class FakeRecorder {
    static supported: string[] = [];
    static isTypeSupported = (t: string) => FakeRecorder.supported.includes(t);
    state = "inactive";
    ondataavailable?: (e: unknown) => void;
    onstop?: () => void;
    mimeType: string;
    constructor(_s: unknown, o: { mimeType: string }) {
      this.mimeType = o.mimeType;
      recorders.push(this);
    }
    start() {
      this.state = "recording";
    }
    stop() {
      this.state = "inactive";
      this.ondataavailable?.({ data: new Blob(["sound"]) });
      this.onstop?.();
    }
  }
  const camera = (getUserMedia: () => Promise<unknown>) => {
    vi.stubGlobal("MediaRecorder", FakeRecorder);
    Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia }, configurable: true });
  };
  beforeEach(() => {
    track.stop.mockClear();
    recorders = [];
    FakeRecorder.supported = ["audio/mp4", "video/mp4;codecs=avc1"];
  });
  const stream = { getTracks: () => [track] };

  it("gives the live picture while recording, then a file in the format this phone really records", async () => {
    camera(async () => stream);
    const onFile = vi.fn();
    const { result } = renderHook(() => useRecorder("video", 30, onFile));
    await act(() => result.current.start());
    expect(result.current).toMatchObject({ state: "recording", stream });
    act(() => result.current.stop());
    expect(onFile.mock.calls[0][0]).toMatchObject({ name: "clip.mp4", type: "video/mp4" });
    expect(track.stop).toHaveBeenCalled();
    expect(result.current).toMatchObject({ state: "idle", stream: null });
  });
  it.each([
    ["NotAllowedError", "denied"],
    ["NotFoundError", "no-device"],
    ["NotReadableError", "in-use"],
  ])("explains %s", async (name, problem) => {
    camera(async () => {
      throw new DOMException("", name);
    });
    const { result } = renderHook(() => useRecorder("audio", 30, vi.fn()));
    await act(() => result.current.start());
    expect(result.current).toMatchObject({ state: "problem", problem });
  });
  it("switches the camera off when the page is left, and delivers nothing", async () => {
    camera(async () => stream);
    const onFile = vi.fn();
    const { result, unmount } = renderHook(() => useRecorder("video", 30, onFile));
    await act(() => result.current.start());
    unmount();
    expect(track.stop).toHaveBeenCalled();
    expect(onFile).not.toHaveBeenCalled();
  });
  it("switches the camera off when permission comes after the page was left", async () => {
    let allow!: (s: unknown) => void;
    camera(() => new Promise((r) => (allow = r)));
    const { result, unmount } = renderHook(() => useRecorder("video", 30, vi.fn()));
    act(() => void result.current.start());
    unmount();
    await act(async () => allow(stream));
    expect(track.stop).toHaveBeenCalled();
  });
  it("a double tap starts one recording", async () => {
    camera(async () => stream);
    const { result } = renderHook(() => useRecorder("audio", 30, vi.fn()));
    await act(async () => void (await Promise.all([result.current.start(), result.current.start()])));
    expect(recorders.filter((r) => r.state === "recording")).toHaveLength(1);
  });
});

describe("copy and share", () => {
  const clipboard = (writeText: () => Promise<void>) => Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  const sharing = (share: unknown) => Object.defineProperty(navigator, "share", { value: share, configurable: true });

  it("says copied only when it was copied", async () => {
    clipboard(async () => {
      throw new Error("blocked");
    });
    const { result } = renderHook(() => useCopy());
    await act(async () => void (await result.current.copy("x")));
    expect(result.current.result).toBe("failed");
    clipboard(async () => undefined);
    await act(async () => void (await result.current.copy("x")));
    expect(result.current.result).toBe("copied");
  });
  it("closing the share window copies nothing", async () => {
    const write = vi.fn(async () => undefined);
    clipboard(write);
    sharing(async () => {
      throw new DOMException("", "AbortError");
    });
    const { result } = renderHook(() => useCopy());
    await act(() => result.current.share({ url: "x" }));
    expect(write).not.toHaveBeenCalled();
    expect(result.current.result).toBe("idle");
    sharing(undefined);
  });
});

describe("founder", () => {
  beforeEach(() => startSession(ID, "token-1"));

  it("an ended login becomes 'expired', and a late old answer does not end a new login", async () => {
    let refuse!: () => void;
    fakeServer({
      [`GET ${STORY}`]: (c) => (c.token === "token-1" ? new Promise((r) => (refuse = () => r({ status: 401 }))) : { data: founder() }),
    });
    const { result } = renderHook(() => useFounderStory(ID), { wrapper: wrapper() });
    await waitFor(() => expect(refuse).toBeDefined());
    act(() => startSession(ID, "token-2"));
    await act(async () => refuse());
    expect(sessionState(ID)).toBe("active");
    fakeServer({ [`GET ${STORY}`]: { status: 401 } });
    await act(async () => void (await result.current.refetch()));
    await waitFor(() => expect(sessionState(ID)).toBe("expired"));
  });

  it("shows a consent change only after the server confirmed it, and names the person when it failed", async () => {
    let answer!: (a: { status?: number }) => void;
    let people = founder().story!.people;
    fakeServer({
      [`GET ${STORY}`]: () => ({ data: founder({ people }) }),
      [`PATCH /certificates/${ID}/consent`]: () => new Promise((r) => (answer = r)),
    });
    const { result } = renderHook(() => ({ story: useFounderStory(ID), consent: useConsent(ID) }), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.story.data).toBeDefined());
    const isPublic = () => result.current.story.data!.story!.people[0].consentPublic;

    act(() => void result.current.consent.setConsent("p1", false));
    await waitFor(() => expect(result.current.consent.saving).toEqual({ p1: false }));
    expect(isPublic()).toBe(true);
    await act(async () => answer({ status: 500 }));
    await waitFor(() => expect(result.current.consent.failed.p1).toBeDefined());
    expect(isPublic()).toBe(true);

    act(() => void result.current.consent.setConsent("p1", false));
    await waitFor(() => expect(result.current.consent.saving).toEqual({ p1: false }));
    people = [{ ...people[0], consentPublic: false }, people[1]];
    await act(async () => answer({}));
    await waitFor(() => expect(isPublic()).toBe(false));
    expect(result.current.consent.failed).toEqual({});
  });

  it("does not upload again when the story already arrived but the answer got lost", async () => {
    let arrived = false;
    const server = fakeServer({
      [`GET ${STORY}`]: () => ({ data: founder(arrived ? {} : null) }),
      [`POST ${STORY}`]: () => ((arrived = true), "no-connection"),
    });
    const { result } = renderHook(() => useSendStory(ID), { wrapper: wrapper() });
    const draft = { ...emptyDraft, voice: sound(), clip: photo(), sentence: "We opened.", nobodyRecognisable: true };
    await act(async () => void (await result.current.mutateAsync(draft).catch(() => undefined)));
    await waitFor(() => expect(result.current.isError).toBe(true));
    await act(() => result.current.mutateAsync(draft));
    expect(server.count(`POST ${STORY}`)).toBe(1);
    expect(server.calls.find((c) => c.method === "POST")!.body).toMatchObject({ nobodyRecognisable: "true", people: "[]" });
  });
});

it("stops asking for a video after five minutes", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const server = fakeServer({ [`GET /story/${ID}`]: { data: story({ storyStatus: "generating" }) } });
  const { result } = renderHook(() => useStory(ID), { wrapper: wrapper() });
  await act(() => vi.advanceTimersByTimeAsync(5 * 60_000 + 5_000));
  expect(result.current.stillWaiting).toBe(true);
  const asked = server.calls.length;
  expect(asked).toBeGreaterThan(50);
  await act(() => vi.advanceTimersByTimeAsync(5 * 60_000));
  // Only the slow once-a-minute look remains.
  expect(server.calls.length - asked).toBeLessThanOrEqual(6);
});

describe("issuing", () => {
  const form: IssueForm = { workshopName: "Example", region: "Valley", sdgIndicator: "SDG 8", milestoneDate: "2026-06-05", coverageAmount: "", image: null };

  it("a lost answer leads to a look, never to a second certificate, and keeps the password", async () => {
    let id = "";
    let status = "sent";
    const server = fakeServer({
      "POST /admin/certificates": (c) => ((id = c.body.issueId), "no-connection"),
    });
    const { result } = renderHook(() => useIssue("t"), { wrapper: wrapper() });
    // The address holds an id that only exists after the first call.
    const view = () => ({ data: { issueId: id, status, founderPassword: status === "issued" ? "abcd-efgh-jkmn" : null } });
    const original = server.calls;
    await act(async () => void (await result.current.send(form)));
    expect(original.map((c) => c.url)).toEqual(["/admin/certificates", `/admin/issues/${id}/check`]);
    status = "issued";
    fakeServer({ [`POST /admin/issues/${id}/check`]: view });
    await act(() => result.current.checkAgain());
    expect(result.current.issue).toMatchObject({ status: "issued", founderPassword: "abcd-efgh-jkmn" });
    fakeServer({ [`POST /admin/issues/${id}/check`]: () => ({ data: { issueId: id, status: "issued", founderPassword: null } }) });
    await act(() => result.current.checkAgain());
    expect(result.current.issue!.founderPassword).toBe("abcd-efgh-jkmn");
  });

  it("a slow old answer does not take back 'issued', and a refused token is not tried again", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const start = { issueId: "i1", status: "sent" } as Parameters<typeof useIssue>[1];
    let late!: () => void;
    let calls = 0;
    fakeServer({
      "POST /admin/issues/i1/check": () =>
        calls++ === 0 ? new Promise((r) => (late = () => r({ data: { issueId: "i1", status: "sent" } }))) : { data: { issueId: "i1", status: "issued" } },
    });
    const { result } = renderHook(() => useIssue("t", start), { wrapper: wrapper() });
    act(() => void result.current.checkAgain());
    await act(() => result.current.checkAgain());
    await act(async () => late());
    expect(result.current.issue!.status).toBe("issued");

    const server = fakeServer({ "POST /admin/issues/i1/check": { status: 401 } });
    renderHook(() => useIssue("t", start), { wrapper: wrapper() });
    for (let i = 0; i < 5; i++) await act(() => vi.advanceTimersByTimeAsync(4_000));
    expect(server.calls).toHaveLength(1);
  });

  it("sends the same id when the form is sent twice", async () => {
    const server = fakeServer({ "POST /admin/certificates": { status: 400, message: "Region is missing" } });
    const { result } = renderHook(() => useIssue("t"), { wrapper: wrapper() });
    await act(() => result.current.send(form));
    await act(() => result.current.send(form));
    expect(server.calls[0].body.issueId).toBe(server.calls[1].body.issueId);
    expect(result.current.failure!.message).toBe("Region is missing");
  });
});
