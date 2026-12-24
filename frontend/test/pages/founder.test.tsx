import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DraftPerson, emptyDraft, loadDraft, saveDraft } from "../../src/lib/draft";
import { startSession } from "../../src/lib/session";
import { fakeServer, founder, ID, photo, sound } from "../fakeServer";
import { openPage } from "../render";

const STORY = `/certificates/${ID}/story`;
const user = userEvent.setup();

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
    expect(screen.getByRole("group", { name: /person one/i })).toBeInTheDocument();
  });

  it("goes to the login when nobody is logged in", async () => {
    sessionStorage.clear();
    const { router } = openPage(`/upload/${ID}/dashboard`);
    await waitFor(() => expect(router.state.location.pathname).toBe(`/upload/${ID}`));
  });
});

const openDashboard = () => openPage(`/upload/${ID}/dashboard`);
const radio = (person: RegExp, answer: RegExp) => within(screen.getByRole("group", { name: person })).getByRole("radio", { name: answer });

describe("login", () => {
  const LOGIN = "POST /auth/founder-login";

  it("goes straight to the dashboard when he is logged in already", async () => {
    startSession(ID, "token-1");
    fakeServer({ [`GET ${STORY}`]: { data: founder() } });
    const { router } = openPage(`/upload/${ID}`);
    await waitFor(() => expect(router.state.location.pathname).toBe(`/upload/${ID}/dashboard`));
  });

  it("shows the typed password only when asked", async () => {
    openPage(`/upload/${ID}`);
    const field = await screen.findByLabelText("Password");
    expect(field).toHaveAttribute("type", "password");
    await user.click(screen.getByRole("checkbox", { name: /show what i type/i }));
    expect(field).toHaveAttribute("type", "text");
  });

  it.each([
    [{ status: 401, message: "Wrong password" }, /password is wrong/i],
    [{ status: 429, message: "Too many wrong passwords. Please wait 15 minutes, then try again." }, /wait 15 minutes/i],
    ["no-connection" as const, /no connection/i],
  ])("explains what went wrong %#", async (answer, text) => {
    fakeServer({ [LOGIN]: answer });
    const { router } = openPage(`/upload/${ID}`);
    await user.type(await screen.findByLabelText("Password"), "abc{Enter}");
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/upload/${ID}`);
  });

  it("says that a wrong link does not exist", async () => {
    openPage("/upload/0x123");
    expect(await screen.findByRole("heading", { name: /does not exist/i })).toBeInTheDocument();
  });
});

describe("telling a story", () => {
  const person = (name: string, consentPublic: boolean | null): DraftPerson => ({ key: name, name, role: "", consentPublic });
  const ready = { ...emptyDraft, voice: sound(), clip: photo(), sentence: "We opened our workshop.", people: [person("Person One", true)], step: 4 };
  const noStory = { [`GET ${STORY}`]: { data: founder(null) } };
  const next = () => screen.getByRole("button", { name: "Continue" });

  beforeEach(() => {
    startSession(ID, "token-1");
    // Browsers keep files in their storage. The files of this test browser do not survive the copying.
    vi.stubGlobal("structuredClone", (value: object) => ({ ...value }));
  });

  it("says what is missing and does not go on without it", async () => {
    fakeServer(noStory);
    openDashboard();
    expect(await screen.findByText(/step 1 of 5/i)).toBeInTheDocument();
    expect(screen.getByText(/record or choose a voice message first/i)).toBeInTheDocument();
    expect(next()).toBeDisabled();
  });

  it("brings back unfinished work, and moves the focus to the heading of the next step", async () => {
    await saveDraft(ID, { ...ready, step: 2 });
    fakeServer(noStory);
    openDashboard();
    expect(await screen.findByText(/unfinished story is still here/i)).toBeInTheDocument();
    expect(screen.getByLabelText("What happened?")).toHaveValue("We opened our workshop.");
    await user.click(next());
    expect(screen.getByRole("heading", { level: 1, name: /ask every person/i })).toHaveFocus();
  });

  it("deletes unfinished work only after he confirmed it", async () => {
    await saveDraft(ID, { ...ready, step: 2 });
    fakeServer(noStory);
    openDashboard();
    await user.click(await screen.findByRole("button", { name: /delete it and start again/i }));
    expect(screen.getByLabelText("What happened?")).toHaveValue("We opened our workshop.");
    await user.click(screen.getByRole("button", { name: "Delete and start again" }));
    expect(await screen.findByText(/step 1 of 5/i)).toBeInTheDocument();
    expect(next()).toBeDisabled();
  });

  it("chooses nothing for a person, and warns that one private person hides the video", async () => {
    await saveDraft(ID, { ...ready, people: [], step: 3 });
    fakeServer(noStory);
    openDashboard();
    await user.click(await screen.findByRole("button", { name: "Add a person" }));
    await user.type(screen.getByLabelText("Name"), "Person Two");
    expect(radio(/person two/i, /public/i)).not.toBeChecked();
    expect(radio(/person two/i, /private/i)).not.toBeChecked();
    expect(next()).toBeDisabled();
    await user.click(radio(/person two/i, /private/i));
    expect(screen.getByText(/the video will be hidden/i)).toBeInTheDocument();
    expect(next()).toBeEnabled();
  });

  it("gives a removed person back", async () => {
    await saveDraft(ID, { ...ready, people: [person("Person One", false)], step: 3 });
    fakeServer(noStory);
    openDashboard();
    await user.click(await screen.findByRole("button", { name: "Remove Person One" }));
    expect(screen.queryByLabelText("Name")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Put back" }));
    expect(screen.getByLabelText("Name")).toHaveValue("Person One");
    expect(radio(/person one/i, /private/i)).toBeChecked();
  });

  it("does not go on while the sentence names a private person, and leads back to the sentence", async () => {
    await saveDraft(ID, { ...ready, sentence: "Selam opened our workshop.", people: [person("Selam Example", false)], step: 3 });
    fakeServer(noStory);
    openDashboard();
    await user.click(await screen.findByRole("button", { name: /go to step 3/i }));
    expect(screen.getByLabelText("What happened?")).toHaveAccessibleDescription(/names selam example/i);
    expect(next()).toBeDisabled();
  });

  const visitorView = () => screen.getByText("Told by the founder").closest("article")!;

  it("shows before sending what visitors get when one person is private", async () => {
    await saveDraft(ID, { ...ready, people: [person("Person One", true), person("Person Two", false)] });
    fakeServer(noStory);
    openDashboard();
    await screen.findByRole("button", { name: "Send story" });
    expect(visitorView()).toHaveTextContent(/no public video/i);
    expect(visitorView()).toHaveTextContent("We opened our workshop.");
    expect(visitorView()).toHaveTextContent("Person One");
    expect(visitorView()).not.toHaveTextContent("Person Two");
    expect(screen.queryByRole("button", { name: /play/i })).not.toBeInTheDocument();
    expect(screen.getByText(/because person two is private/i)).toBeInTheDocument();
  });

  it("hides the sentence as well when everybody is private", async () => {
    await saveDraft(ID, { ...ready, people: [person("Person Two", false)] });
    fakeServer(noStory);
    openDashboard();
    await screen.findByRole("button", { name: "Send story" });
    expect(screen.queryByText("Told by the founder")).not.toBeInTheDocument();
    expect(screen.getByText(/the sentence, because nobody/i)).toBeInTheDocument();
  });

  it("shows the video, sentence and names when everybody is public", async () => {
    await saveDraft(ID, ready);
    fakeServer(noStory);
    openDashboard();
    await screen.findByRole("button", { name: "Send story" });
    expect(within(visitorView()).getByRole("button", { name: /play with sound/i })).toBeInTheDocument();
    expect(visitorView()).toHaveTextContent("Person One");
  });

  it.each([
    ["no-connection" as const, /connection broke/i],
    [{ status: 413 }, /too large/i],
    [{ status: 400, message: "We could not open the clip." }, /could not open the clip/i],
    [{ status: 500 }, /server has a problem/i],
  ])("explains a failed sending and sends again %#", async (answer, text) => {
    await saveDraft(ID, ready);
    let works = false;
    fakeServer({
      [`GET ${STORY}`]: () => ({ data: founder(works ? { video: { state: "making", reason: null } } : null) }),
      [`POST ${STORY}`]: () => (works ? { status: 201 } : answer),
    });
    openDashboard();
    await user.click(await screen.findByRole("button", { name: "Send story" }));
    expect(await screen.findByText(text)).toBeInTheDocument();
    works = true;
    await user.click(screen.getByRole("button", { name: "Send again" }));
    expect(await screen.findByRole("heading", { level: 1, name: /not ready yet/i })).toBeInTheDocument();
  });

  it("keeps everything when the login ends while sending, and goes on after a new login", async () => {
    await saveDraft(ID, ready);
    let good = "token-1";
    let arrived = false;
    fakeServer({
      [`GET ${STORY}`]: () => ({ data: founder(arrived ? {} : null) }),
      [`GET ${STORY}/clip`]: { status: 404 },
      [`POST ${STORY}`]: (c) => (good !== "token-1" && c.token === good ? ((arrived = true), { status: 201 }) : { status: 401 }),
      "POST /auth/founder-login": () => ((good = "token-2"), { data: { token: "token-2" } }),
    });
    openDashboard();
    await user.click(await screen.findByRole("button", { name: "Send story" }));
    await user.type(await screen.findByLabelText("Password"), "abc{Enter}");
    expect(await screen.findByText(/you are logged in again/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Send again" }));
    expect(await screen.findByRole("heading", { level: 1, name: /video is public/i })).toBeInTheDocument();
  });

  it("closing the login does not close his work", async () => {
    await saveDraft(ID, ready);
    fakeServer({ ...noStory, [`POST ${STORY}`]: { status: 401 } });
    openDashboard();
    await user.click(await screen.findByRole("button", { name: "Send story" }));
    await screen.findByLabelText("Password");
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();
    expect(screen.getByText(/you can go on working here/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Send again" }));
    expect(await screen.findByLabelText("Password")).toBeInTheDocument();
  });

  it.each([
    ["Keep it and log out", "Half a story"],
    ["Delete it and log out", undefined],
  ])("asks at log out what happens to unfinished work: %s", async (answer, left) => {
    await saveDraft(ID, { ...emptyDraft, sentence: "Half a story" });
    fakeServer(noStory);
    const { router } = openDashboard();
    await screen.findByText(/unfinished story is still here/i);
    await user.click(screen.getByRole("button", { name: "Log out" }));
    await user.click(await screen.findByRole("button", { name: answer }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/upload/${ID}`));
    await waitFor(async () => expect((await loadDraft(ID))?.sentence).toBe(left));
  });

  it("warns when this browser cannot keep the work, and asks before he logs out", async () => {
    vi.stubGlobal("indexedDB", { open: () => { throw new Error("blocked"); }, deleteDatabase: () => undefined });
    fakeServer(noStory);
    const { router } = openDashboard();
    await screen.findByText(/step 1 of 5/i);
    // This test browser cannot tell the length of a sound. The page stops waiting for it after four seconds.
    await user.upload(screen.getByLabelText(/choose a sound file/i), sound());
    expect(await screen.findByText(/cannot keep your work/i, undefined, { timeout: 6000 })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Log out" }));
    expect(screen.getByRole("heading", { name: "Leave this page?" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/upload/${ID}/dashboard`);
  }, 10_000);
});

describe("managing a story", () => {
  const failedVideo = { video: { state: "failed", reason: "FAILED" } } as const;
  const [one, two] = founder().story!.people;
  beforeEach(() => startSession(ID, "token-1"));

  it.each([
    [{ videoPublic: true, video: { state: "making", reason: null } } as const, /not ready yet/i],
    [{ videoPublic: false, video: { state: "making", reason: null }, people: [one, { ...two, consentPublic: false }] } as const, /video is hidden/i],
    [failedVideo, /there is no video/i],
  ])("says first whether others can watch the video %#", async (part, title) => {
    fakeServer({ [`GET ${STORY}`]: { data: founder(part as never) } });
    openDashboard();
    expect(await screen.findByRole("heading", { level: 1, name: title })).toBeInTheDocument();
    expect(screen.getByText(/visitors do not see a video right now/i)).toBeInTheDocument();
  });

  it("asks before it makes somebody public, and changes nothing without a yes", async () => {
    let people = [one, { ...two, consentPublic: false }];
    const server = fakeServer({
      [`GET ${STORY}`]: () => ({ data: founder({ ...failedVideo, people, videoPublic: people.every((p) => p.consentPublic) }) }),
      [`PATCH /certificates/${ID}/consent`]: () => ((people = [one, two]), {}),
    });
    openDashboard();
    await screen.findByRole("group", { name: /person two/i });
    await user.click(radio(/person two/i, /public/i));
    await user.click(await screen.findByRole("button", { name: "Keep private" }));
    expect(server.count(`PATCH /certificates/${ID}/consent`)).toBe(0);
    expect(radio(/person two/i, /private/i)).toBeChecked();

    await user.click(radio(/person two/i, /public/i));
    await user.click(await screen.findByRole("button", { name: "Yes, make public" }));
    expect(await screen.findByText(/person two is public now/i)).toBeInTheDocument();
    expect(server.calls.find((c) => c.method === "PATCH")!.body).toEqual({ people: [{ id: "p2", consentPublic: true }] });
  });

  it("says at once that the video is hidden, also when the page cannot be read again", async () => {
    let reads = 0;
    const people = [one, { ...two, role: "Friend of Person", publicRole: "Friend of Person" }];
    fakeServer({
      [`GET ${STORY}`]: () => (++reads === 1 ? { data: founder({ ...failedVideo, video: { state: "making", reason: null }, people }) } : "no-connection"),
      [`PATCH /certificates/${ID}/consent`]: {},
    });
    openDashboard();
    await screen.findByRole("group", { name: /person one/i });
    await user.click(radio(/person one/i, /private/i));
    expect(await screen.findByText(/person one is private now/i)).toHaveTextContent(/your video is hidden/i);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/hidden/i);
    expect(screen.queryByText(/everybody can watch it/i)).not.toBeInTheDocument();
  });

  it("a long press of Enter opens the question and does not answer it", async () => {
    const server = fakeServer({ [`GET ${STORY}`]: { data: founder(failedVideo) } });
    openDashboard();
    (await screen.findByRole("button", { name: "Delete my story" })).focus();
    await user.keyboard("{Enter>8/}");
    expect(screen.getByRole("heading", { name: "Delete this story?" })).toHaveFocus();
    expect(server.count(`DELETE ${STORY}`)).toBe(0);
  });

  it("finds out that a change was saved although the answer got lost", async () => {
    let people = [one, two];
    fakeServer({
      [`GET ${STORY}`]: () => ({ data: founder({ ...failedVideo, people }) }),
      [`PATCH /certificates/${ID}/consent`]: () => ((people = [{ ...one, consentPublic: false }, two]), "no-connection"),
    });
    openDashboard();
    await screen.findByRole("group", { name: /person one/i });
    await user.click(radio(/person one/i, /private/i));
    expect(await screen.findByText(/person one is private now/i)).toBeInTheDocument();
    expect(screen.queryByText(/not saved/i)).not.toBeInTheDocument();
  });

  it("deletes the story and lets him tell a new one", async () => {
    let gone = false;
    fakeServer({
      [`GET ${STORY}`]: () => ({ data: founder(gone ? null : failedVideo) }),
      [`DELETE ${STORY}`]: () => ((gone = true), { data: { filesDeleted: true } }),
    });
    openDashboard();
    await user.click(await screen.findByRole("button", { name: "Delete my story" }));
    expect(screen.getByText(/the certificate and its values in the public record/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Delete story" }));
    expect(await screen.findByText(/your story was deleted/i)).toBeInTheDocument();
    expect(screen.getByText(/step 1 of 5/i)).toBeInTheDocument();
  });
});
