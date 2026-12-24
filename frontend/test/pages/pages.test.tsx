import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { startSession } from "../../src/lib/session";
import { fakeServer, founder, ID, proof, story } from "../fakeServer";
import { openPage } from "../render";

const STORY = `/certificates/${ID}/story`;
const user = userEvent.setup();

describe("home and unknown links", () => {
  it("opens a certificate from a pasted link, and explains a wrong one", async () => {
    fakeServer({ [`GET /story/${ID}`]: { data: story() }, [`GET /story/${ID}/proof`]: { data: proof() } });
    const { router } = openPage("/");
    const field = screen.getByLabelText(/certificate id or/i);
    await user.type(field, "abc{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent(/not a certificate id/i);
    await user.clear(field);
    await user.type(field, `https://sepolia.etherscan.io/tx/${ID}{Enter}`);
    expect(screen.getByRole("alert")).toHaveTextContent(/transaction/i);
    await user.clear(field);
    await user.type(field, `https://x.org/story/${ID}{Enter}`);
    expect(router.state.location.pathname).toBe(`/story/${ID}`);
  });
  it("shows a real 'not found' page", () => {
    openPage("/something");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/does not exist/i);
  });
});

describe("public story", () => {
  const open = (s = story(), p = proof()) => {
    fakeServer({ [`GET /story/${ID}`]: { data: s }, [`GET /story/${ID}/proof`]: { data: p } });
    return openPage(`/story/${ID}`);
  };
  it("shows the story with a video that waits for the visitor, with sound on", async () => {
    const { container } = open();
    expect(await screen.findByText("We opened our workshop.")).toBeInTheDocument();
    const video = container.querySelector("video")!;
    expect(video).toHaveAttribute("src", `/api/v1/story/${ID}/clip`);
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
    ["not_found", /not found|no record/i],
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
});

describe("founder", () => {
  beforeEach(() => startSession(ID, "token-1"));

  it("never shows the upload form while loading or after an error", async () => {
    fakeServer({ [`GET ${STORY}`]: { status: 400, message: "Broken" } });
    openPage(`/upload/${ID}/dashboard`);
    expect(screen.queryByRole("button", { name: /record/i })).not.toBeInTheDocument();
    expect(await screen.findByText(/broken/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /record/i })).not.toBeInTheDocument();
  });

  it("names the person whose change was not saved, and keeps showing the truth", async () => {
    fakeServer({ [`GET ${STORY}`]: { data: founder({ video: { state: "failed", reason: "FAILED" } }) }, [`PATCH /certificates/${ID}/consent`]: "no-connection" });
    openPage(`/upload/${ID}/dashboard`);
    const group = await screen.findByRole("group", { name: /person one/i });
    await user.click(within(group).getByRole("radio", { name: /private/i }));
    expect(await screen.findByText(/person one is still public/i)).toBeInTheDocument();
    expect(within(group).getByRole("radio", { name: /public/i })).toBeChecked();
  });

  it("asks for the password again and loses nothing", async () => {
    let good = "token-1";
    fakeServer({
      [`GET ${STORY}`]: (c) => (c.token === good ? { data: founder({ video: { state: "failed", reason: "FAILED" } }) } : { status: 401 }),
      [`DELETE ${STORY}`]: { status: 401 },
      "POST /auth/founder-login": () => ((good = "token-2"), { data: { token: "token-2" } }),
    });
    openPage(`/upload/${ID}/dashboard`);
    await user.click(await screen.findByRole("button", { name: /delete (my|this) story/i }));
    const confirm = screen.getAllByRole("dialog").find((d) => d.hasAttribute("open"))!;
    await user.click(within(confirm).getByRole("button", { name: /^(yes, )?delete/i }));
    await user.type(await screen.findByLabelText(/password/i), "abcd-efgh-jkmn{Enter}");
    await waitFor(() => expect(screen.queryByLabelText(/password/i)).not.toBeInTheDocument());
    expect(screen.getByText("Person One")).toBeInTheDocument();
  });

  it("goes to the login when nobody is logged in", async () => {
    sessionStorage.clear();
    const { router } = openPage(`/upload/${ID}/dashboard`);
    await waitFor(() => expect(router.state.location.pathname).toBe(`/upload/${ID}`));
  });
});

describe("admin", () => {
  const empty = { data: { unfinished: [], certificates: [], clientAddress: "::1" } };
  const enter = async () => {
    openPage("/admin/issue");
    await user.type(screen.getByLabelText(/admin (token|key|password)/i), "token{Enter}");
  };
  it("refuses a wrong token before any form is shown", async () => {
    fakeServer({ "GET /admin/overview": { status: 401, message: "This admin token is not correct" } });
    await enter();
    expect(await screen.findByRole("alert")).toHaveTextContent(/not correct/i);
    expect(screen.queryByLabelText(/region/i)).not.toBeInTheDocument();
  });
  it("offers to continue a certificate that is not confirmed yet", async () => {
    const issue = { issueId: "i1", status: "sent", workshopName: "Example Workshop", region: "Valley", milestoneDate: "2026-06-05T00:00:00.000Z", sdgIndicator: "SDG 8", coverageAmount: null };
    fakeServer({ "GET /admin/overview": { data: { unfinished: [issue], certificates: [], clientAddress: "::1" } } });
    await enter();
    expect(await screen.findByText(/example workshop/i)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /continue/i }).length).toBeGreaterThan(0);
  });
  it("shows an empty list honestly", async () => {
    fakeServer({ "GET /admin/overview": empty });
    await enter();
    expect(await screen.findByText(/none yet|no certificates yet/i)).toBeInTheDocument();
  });
});
