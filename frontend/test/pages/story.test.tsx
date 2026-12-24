import { focusManager } from "@tanstack/react-query";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeServer, ID, proof, story } from "../fakeServer";
import { openPage } from "../render";

const user = userEvent.setup();

describe("public story", () => {
  const open = (s = story(), p = proof()) => {
    fakeServer({ [`GET /story/${ID}`]: { data: s }, [`GET /story/${ID}/proof`]: { data: p } });
    return openPage(`/story/${ID}`);
  };
  it("shows the story with a video that waits for the visitor, with sound on", async () => {
    const { container } = open();
    expect(await screen.findByText("We opened our workshop.")).toBeInTheDocument();
    const video = container.querySelector("video")!;
    expect(video).toHaveAttribute("src", expect.stringContaining(`/api/v1/story/${ID}/clip`));
    expect(video.autoplay).toBe(false);
    expect(video.muted).toBe(false);
  });
  it("links the independent record by certificate ID", async () => {
    open();
    const links = await screen.findAllByRole("link", { name: /independent website/i });
    expect(links[0]).toHaveAttribute("href", expect.stringContaining(`/attestation/view/${ID}`));
  });
  it.each([
    ["revoked", /revoked|taken back|took this/i],
    ["not_ours", /not verified|not written by/i],
    ["not_found", /not in the public record/i],
    ["unavailable", /could not check/i],
  ] as const)("%s never looks verified", async (status, words) => {
    open(story(), proof({ status, record: status === "revoked" ? proof().record : null, revokedAt: status === "revoked" ? "2026-07-01T00:00:00Z" : null }));
    expect((await screen.findAllByText(words)).length).toBeGreaterThan(0);
    expect(screen.queryByText(/^verified/i)).not.toBeInTheDocument();
  });
  it("shows the value of the public record and warns when ours differs", async () => {
    open(story(), proof({ record: { ...proof().record!, region: "Other Hills" }, differences: ["region"] }));
    expect((await screen.findAllByText(/other hills/i)).length).toBeGreaterThan(0);
    expect(screen.getByRole("alert")).toHaveTextContent(/region/i);
  });
  it("the story stays readable when the check fails", async () => {
    fakeServer({ [`GET /story/${ID}`]: { data: story() }, [`GET /story/${ID}/proof`]: { status: 404 } });
    openPage(`/story/${ID}`);
    expect(await screen.findByText("We opened our workshop.")).toBeInTheDocument();
    expect((await screen.findAllByText(/could not check/i)).length).toBeGreaterThan(0);
  });
  it("leads from a transaction number to the certificate", async () => {
    const other = "0x" + "cd".repeat(32);
    fakeServer({ [`GET /story/${other}`]: { status: 404, data: { certificateId: ID } } });
    openPage(`/story/${other}`);
    expect(await screen.findByRole("link", { name: /certificate/i })).toHaveAttribute("href", `/story/${ID}`);
  });
  it("asks the server nothing for an impossible ID", async () => {
    const server = fakeServer({});
    openPage("/story/abc");
    expect(await screen.findByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(server.calls).toHaveLength(0);
  });

  const before = (first: Element, second: Element) => !!(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
  const PHOTO = "https://pictures.example/blurred.jpg";
  const withPhoto = () => story({ certificate: { ...story().certificate, certificateImageUrl: PHOTO } });
  const noWords = { generatedClipUrl: null, milestoneText: "", visiblePeople: [] };

  it("says above the story what was checked, where, when and by whom, and leads to the certificate", async () => {
    open();
    const line = await screen.findByRole("link", { name: /^verified.*example valley, 5 june 2026.*recorded by example foundation/i });
    expect(line).toHaveAttribute("href", "#certificate");
    expect(before(line, screen.getByRole("heading", { level: 1 }))).toBe(true);
    expect(document.getElementById("certificate")).toContainElement(screen.getByRole("heading", { name: /certificate of a milestone/i }));
  });
  it("does not look verified while the check is running", async () => {
    fakeServer({ [`GET /story/${ID}`]: { data: story() }, [`GET /story/${ID}/proof`]: () => new Promise(() => undefined) });
    openPage(`/story/${ID}`);
    expect(await screen.findByRole("link", { name: /^checking/i })).toBeInTheDocument();
    expect(screen.queryByText(/^verified/i)).not.toBeInTheDocument();
    expect(screen.getByText(/come from our own notes. They are not checked/i)).toBeInTheDocument();
  });
  it.each([
    ["revoked", /taken back/i],
    ["not_found", /not in the public record/i],
    ["not_ours", /not verified/i],
  ] as const)("%s warns before the story", async (status, words) => {
    open(story(), proof({ status, record: status === "revoked" ? proof().record : null, revokedAt: status === "revoked" ? "2026-07-01T12:00:00Z" : null }));
    const warning = await screen.findByRole("alert");
    expect(warning).toHaveTextContent(words);
    expect(warning).toHaveTextContent(/do not rely on it/i);
    expect(before(warning, screen.getByRole("heading", { level: 1 }))).toBe(true);
    if (status === "revoked") expect(warning).toHaveTextContent("1 July 2026");
  });
  it("checks again when asked", async () => {
    let answers = 0;
    fakeServer({
      [`GET /story/${ID}`]: { data: story() },
      [`GET /story/${ID}/proof`]: () => ({ data: ++answers === 1 ? proof({ status: "unavailable", record: null }) : proof() }),
    });
    openPage(`/story/${ID}`);
    await user.click(await screen.findByRole("button", { name: /check again/i }));
    expect((await screen.findAllByText("Verified")).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /check again/i })).not.toBeInTheDocument();
  });

  describe("when a later request fails", () => {
    afterEach(() => focusManager.setFocused(undefined));
    it.each([
      ["verified", /could not check now/i],
      ["revoked", /taken back/i],
    ] as const)("keeps the story, and %s is not shown better than it is", async (status, words) => {
      const now = Date.now();
      let down = false;
      fakeServer({
        [`GET /story/${ID}`]: () => (down ? { status: 404 } : { data: story() }),
        [`GET /story/${ID}/proof`]: () => (down ? { status: 404 } : { data: proof({ status }) }),
      });
      openPage(`/story/${ID}`);
      await screen.findAllByText(status === "verified" ? "Verified" : "Taken back");
      down = true;
      vi.spyOn(Date, "now").mockReturnValue(now + 120_000);
      act(() => focusManager.setFocused(false));
      await act(async () => focusManager.setFocused(true));
      expect((await screen.findAllByText(words)).length).toBeGreaterThan(0);
      if (status === "verified") await waitFor(() => expect(screen.queryByText("Verified")).not.toBeInTheDocument());
      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("We opened our workshop.");
      vi.restoreAllMocks();
    });
  });

  it("shows the workshop photo with an honest caption", async () => {
    open(withPhoto());
    expect(await screen.findByRole("img", { name: /workshop photo/i })).toHaveAttribute("src", PHOTO);
    expect(await screen.findByText(/fingerprint of a photo, and it is the one in our notes/i)).toHaveTextContent(/blurred/i);
  });
  it("does not show a photo that is not the recorded one", async () => {
    open(withPhoto(), proof({ differences: ["photo"] }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/photo we have is not the one that was recorded/i);
    expect(screen.queryByRole("img", { name: /workshop photo/i })).not.toBeInTheDocument();
  });

  it.each([
    ["generating", /appears here by itself/i],
    ["not_started", /no story on this page right now/i],
    ["no_video", /no public video for this story right now/i],
  ] as const)("%s without a sentence still has a title from the certificate", async (storyStatus, words) => {
    const { container } = open(story({ storyStatus, story: noWords }));
    expect(await screen.findByText(words)).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Example Valley");
    expect(container).not.toHaveTextContent(/told by the founder|private|hidden|failed/i);
  });
  it("keeps names and the sentence out of the tab title", async () => {
    open();
    await screen.findByText("We opened our workshop.");
    expect(document.title).toBe("Story and certificate | Proof of Impact");
  });
  it("works when the server gives no name for the organisation", async () => {
    const { container } = open(story({ certificate: { ...story().certificate, issuerName: null } }));
    expect((await screen.findAllByText(/recorded by the organisation that runs this page/i)).length).toBeGreaterThan(0);
    expect(container).not.toHaveTextContent("null");
  });
  it("shows why the story did not load, and loads it after trying again", async () => {
    let down = true;
    fakeServer({ [`GET /story/${ID}`]: () => (down ? { status: 429, message: "Too many requests" } : { data: story() }), [`GET /story/${ID}/proof`]: { data: proof() } });
    openPage(`/story/${ID}`);
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many requests");
    down = false;
    await user.click(screen.getByRole("button", { name: /try again/i }));
    expect(await screen.findByText("We opened our workshop.")).toBeInTheDocument();
  });
  it("says that an unknown certificate is unknown", async () => {
    fakeServer({ [`GET /story/${ID}`]: { status: 404 } });
    openPage(`/story/${ID}`);
    expect(await screen.findByRole("heading", { level: 1, name: /do not know this certificate/i })).toBeInTheDocument();
  });
});
