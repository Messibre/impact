import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { Call, fakeServer, ID, proof, story } from "../fakeServer";
import { openPage } from "../render";

const day = "2026-06-05T00:00:00.000Z";
const uploadUrl = `https://example.org/upload/${ID}`;
const qrUrl = `https://example.org/story/${ID}`;
const PASSWORD = "abcd-efgh-jkmn";

const issue = (part = {}) => ({
  issueId: "i1", status: "sent", problem: null, workshopName: "Example Workshop", region: "Example Valley", sdgIndicator: "SDG 8", milestoneDate: day,
  coverageAmount: null, certificateImageUrl: null, createdAt: day, txHash: "0x1", certificateId: null, qrUrl: null, uploadUrl: null, founderPassword: null, ...part,
});
const issued = (part = {}) => issue({ status: "issued", certificateId: ID, qrUrl, uploadUrl, founderPassword: PASSWORD, ...part });
const certificate = (part = {}) => ({ certificateId: ID, workshopName: "Example Workshop", region: "Example Valley", milestoneDate: day, hasStory: false, qrUrl, uploadUrl, ...part });
const overview = (part = {}) => ({ data: { issuerName: "Example Foundation", unfinished: [], certificates: [], clientAddress: "::1", ...part } });
const NEVER_SEEN = { status: 404, message: "This certificate request was not found. Nothing was issued with it." };

const SEND = "POST /admin/certificates";
const RENEW = `POST /admin/certificates/${ID}/password`;
type Routes = Parameters<typeof fakeServer>[0];

/** The number of an issue is made in the page, so its check address is only known after sending. */
function server(routes: Routes, check: Routes[string] = NEVER_SEEN) {
  const all: Routes = {
    "GET /admin/overview": overview(),
    [`GET /story/${ID}`]: { data: story() },
    [`GET /story/${ID}/proof`]: { data: proof() },
    "POST /admin/issues/i1/check": check,
    ...routes,
  };
  const send = all[SEND];
  if (send) {
    all[SEND] = async (call: Call, config) => {
      all[`POST /admin/issues/${call.body.issueId}/check`] = check;
      // A real answer takes a moment.
      await new Promise((done) => setTimeout(done, 5));
      return typeof send === "function" ? send(call, config) : send;
    };
  }
  return fakeServer(all);
}

let user = userEvent.setup();
beforeEach(() => void (user = userEvent.setup()));

const press = async (name: RegExp) => user.click(await screen.findByRole("button", { name }));
const title = (name: RegExp) => screen.findByRole("heading", { level: 1, name });
const enter = async () => {
  const page = openPage("/admin/issue");
  await user.type(await screen.findByLabelText(/admin token/i), "token{Enter}");
  return page;
};
const fillIn = async () => {
  await press(/new certificate/i);
  await user.type(screen.getByLabelText(/workshop name/i), "Example Workshop");
  await user.type(screen.getByLabelText(/region/i), "Example Valley");
  await user.type(screen.getByLabelText(/^goal/i), "SDG 8");
  await user.type(screen.getByLabelText(/^date/i), "2026-06-05");
};
const record = async () => {
  await fillIn();
  await press(/next/i);
  await press(/record this certificate/i);
};
const jpeg = () => new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])], "workshop.jpg", { type: "image/jpeg" });

describe("admin login", () => {
  it.each([
    ["a wrong token", { status: 401, message: "no" }, /not correct/i],
    ["too many tries", { status: 429, message: "Too many failed requests. Please wait 15 minutes, then try again." }, /wait 15 minutes/i],
    ["no connection", "no-connection" as const, /no connection/i],
  ])("says what is wrong after %s, and shows nothing else", async (_name, answer, words) => {
    fakeServer({ "GET /admin/overview": answer });
    await enter();
    expect(await screen.findByRole("alert")).toHaveTextContent(words);
    expect(screen.queryByRole("button", { name: /new certificate/i })).not.toBeInTheDocument();
  });

  it("keeps the token out of the browser's storage and forgets it when the page is left", async () => {
    server({});
    const { router } = await enter();
    await title(/^certificates$/i);
    expect(JSON.stringify([{ ...sessionStorage }, { ...localStorage }])).not.toContain("token");
    await user.click(screen.getByRole("link", { name: /log out/i }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/"));
    await router.navigate("/admin/issue");
    expect(await screen.findByLabelText(/admin token/i)).toHaveValue("");
  });
});

describe("list of certificates", () => {
  it("shows an empty list honestly", async () => {
    server({});
    await enter();
    expect(await screen.findByText(/no certificates yet/i)).toBeInTheDocument();
  });

  it("puts a certificate that is not confirmed yet on top and continues it", async () => {
    const { count } = server({ "GET /admin/overview": overview({ unfinished: [issue()] }) }, { data: issued() });
    await enter();
    await press(/continue with example workshop/i);
    expect(await screen.findByText(PASSWORD)).toBeInTheDocument();
    expect(count(SEND)).toBe(0);
  });

  it("finds one certificate among many", async () => {
    const certificates = Array.from({ length: 9 }, (_, i) => certificate({ certificateId: `0x${i}`, workshopName: `Workshop ${i}`, region: i === 4 ? "Example Hills" : "Valley" }));
    server({ "GET /admin/overview": overview({ certificates }) });
    await enter();
    await user.type(await screen.findByLabelText(/find a certificate/i), "hills june");
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByRole("listitem")).toHaveTextContent("Workshop 4");
    await user.type(screen.getByLabelText(/find a certificate/i), " zebra");
    expect(screen.getByText(/no certificate fits/i)).toBeInTheDocument();
  });

  it("shows the QR code and the public page of a certificate, without any password", async () => {
    server({ "GET /admin/overview": overview({ certificates: [certificate()] }) });
    await enter();
    await press(/qr code and link/i);
    const dialog = screen.getByRole("dialog");
    expect(await within(dialog).findByRole("img", { name: /qr code/i })).toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: /open the public page/i })).toHaveAttribute("href", qrUrl);
    await waitFor(() => expect(within(dialog).getByRole("link", { name: /download/i })).toHaveAttribute("href", expect.stringMatching(/^data:image\/png/)));
    expect(dialog).not.toHaveTextContent(/password/i);
  });
});

describe("form", () => {
  it("shows each mistake at its field, goes to the first one and sends nothing", async () => {
    const { count } = server({ [SEND]: { data: issued() } });
    await enter();
    await press(/new certificate/i);
    await user.type(screen.getByLabelText(/workshop name/i), "Example Workshop");
    await user.type(screen.getByLabelText(/region/i), "call 0123 456 789");
    await user.type(screen.getByLabelText(/^goal/i), "x".repeat(61));
    await user.type(screen.getByLabelText(/^date/i), "2999-01-01");
    await user.type(screen.getByLabelText(/coverage/i), "24 people");
    await press(/next/i);
    expect(screen.getByLabelText(/region/i)).toHaveFocus();
    expect(screen.getByLabelText(/region/i)).toHaveAccessibleDescription(/phone number/i);
    expect(screen.getByLabelText(/^goal/i)).toHaveAccessibleDescription(/61 characters, and 60 are allowed/i);
    expect(screen.getByLabelText(/^date/i)).toHaveAccessibleDescription(/in the future/i);
    expect(screen.getByLabelText(/coverage/i)).toHaveAccessibleDescription(/whole number, only digits/i);
    expect(count(SEND)).toBe(0);
  });

  it("refuses a HEIC photo whatever its name says, and goes on only when that is settled", async () => {
    server({});
    await enter();
    await fillIn();
    await user.upload(screen.getByLabelText(/workshop photo/i), new File(["\0\0\0\x18ftypheic"], "photo.jpg", { type: "image/jpeg" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/HEIC/);
    await press(/next/i);
    expect(screen.getByLabelText(/workshop photo/i)).toHaveFocus();
    await press(/go on without a photo/i);
    await press(/next/i);
    expect(await screen.findByText(/you chose no photo/i)).toBeInTheDocument();
  });

  it("refuses a photo over 15 MB", async () => {
    server({});
    await enter();
    await press(/new certificate/i);
    await user.upload(screen.getByLabelText(/workshop photo/i), new File([await jpeg().arrayBuffer(), new Uint8Array(15 * 1024 * 1024)], "big.jpg", { type: "image/jpeg" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/too large/i);
  });

  it("shows everything before recording, and going back loses nothing", async () => {
    const { count } = server({ [SEND]: { data: issued() } });
    await enter();
    await fillIn();
    await user.upload(screen.getByLabelText(/workshop photo/i), jpeg());
    await screen.findByRole("img", { name: /photo you chose/i });
    await press(/next/i);
    const sheet = await screen.findByRole("article");
    expect(sheet).toHaveTextContent(/Example Valley.*5 June 2026.*SDG 8.*Not issued yet/);
    expect(sheet).not.toHaveTextContent("Example Workshop");
    expect(screen.getByText("Example Workshop")).toBeInTheDocument();
    expect(screen.getByText(/only a blurred version/i)).toBeInTheDocument();
    expect(screen.getByText(/cannot edit it afterwards/i)).toBeInTheDocument();
    await press(/go back and change/i);
    expect(screen.getByLabelText(/workshop name/i)).toHaveValue("Example Workshop");
    expect(screen.getByLabelText(/^date/i)).toHaveValue("2026-06-05");
    expect(screen.getByRole("img", { name: /photo you chose/i })).toBeInTheDocument();
    expect(count(SEND)).toBe(0);
  });
});

describe("recording", () => {
  it("sends one certificate when the button is pressed twice", async () => {
    const { calls, count } = server({ [SEND]: { data: issued() } });
    await enter();
    await fillIn();
    await press(/next/i);
    await user.dblClick(await screen.findByRole("button", { name: /record this certificate/i }));
    await title(/certificate is issued/i);
    expect(count(SEND)).toBe(1);
    expect(calls.find((c) => c.method === "POST")!.body).toMatchObject({ workshopName: "Example Workshop", region: "Example Valley", sdgIndicator: "SDG 8", milestoneDate: "2026-06-05" });
  });

  it("says that a sent certificate waits for confirmation and that the page can be closed", async () => {
    server({ [SEND]: { data: issue() } }, { data: issue() });
    await enter();
    await record();
    expect(await screen.findByText(/it was sent/i)).toBeInTheDocument();
    expect(screen.getByText(/you can close this page/i)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("never calls a lost answer a failure, and tries again with the same certificate", async () => {
    let lost = true;
    const { calls } = server({ [SEND]: () => (lost ? "no-connection" : { data: issued() }) }, "no-connection");
    await enter();
    await record();
    await title(/do not know yet if it was sent/i);
    expect(screen.queryByRole("button", { name: /go back and change/i })).not.toBeInTheDocument();
    lost = false;
    await press(/try again/i);
    await title(/certificate is issued/i);
    const numbers = calls.filter((c) => c.url === "/admin/certificates").map((c) => c.body.issueId);
    expect(numbers).toHaveLength(2);
    expect(numbers[0]).toBe(numbers[1]);
  });

  it("gives changed details a new number after the server clearly refused the first ones", async () => {
    let refuse = true;
    const { calls } = server(
      { [SEND]: () => (refuse ? { status: 503, message: "The test network cannot be reached right now. Nothing was issued." } : { data: issued() }) },
      { data: issue({ status: "draft" }) }
    );
    await enter();
    await record();
    expect(await screen.findByRole("alert")).toHaveTextContent(/cannot be reached right now/i);
    refuse = false;
    await press(/go back and change/i);
    await user.type(screen.getByLabelText(/region/i), " North");
    await press(/next/i);
    await press(/record this certificate/i);
    await title(/certificate is issued/i);
    const [first, second] = calls.filter((c) => c.url === "/admin/certificates").map((c) => c.body);
    expect(second.region).toBe("Example Valley North");
    expect(second.issueId).not.toBe(first.issueId);
  });

  it("gives the server's reason when nothing was recorded, and starts again with the same details", async () => {
    server({ [SEND]: { data: issue({ status: "failed", problem: "The test network rejected this certificate." }) } });
    await enter();
    await record();
    expect(await screen.findByRole("alert")).toHaveTextContent(/rejected this certificate/i);
    await press(/start again/i);
    expect(screen.getByLabelText(/region/i)).toHaveValue("Example Valley");
  });

  it("asks for a refused token again and keeps the details", async () => {
    let refuse = true;
    const { calls } = server({ [SEND]: () => (refuse ? { status: 401, message: "This admin token is not correct" } : { data: issued() }) });
    await enter();
    await record();
    const dialog = await screen.findByRole("dialog", { name: /token again/i });
    refuse = false;
    await user.type(within(dialog).getByLabelText(/admin token/i), "second{Enter}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByRole("article")).toHaveTextContent("Example Valley");
    await press(/try again/i);
    await title(/certificate is issued/i);
    expect(calls.filter((c) => c.url === "/admin/certificates").slice(-1)[0].token).toBe("second");
  });

  it("stops asking with a refused token while waiting, then continues the same certificate", async () => {
    let refuse = true;
    const { count } = server({ "GET /admin/overview": overview({ unfinished: [issue()] }) }, () => (refuse ? { status: 401 } : { data: issued() }));
    await enter();
    await press(/continue with/i);
    await title(/token again/i);
    refuse = false;
    await user.type(screen.getByLabelText(/admin token/i), "second{Enter}");
    expect(await screen.findByText(PASSWORD)).toBeInTheDocument();
    expect(count(SEND)).toBe(0);
  });
});

describe("hand-over", () => {
  it("gives the founder a ready message, and the donors a page without the password", async () => {
    server({ [SEND]: { data: issued() } });
    await enter();
    await record();
    expect(await screen.findByText(PASSWORD)).toBeInTheDocument();
    expect(await screen.findByText("Verified")).toBeInTheDocument();
    await press(/copy link and password/i);
    const message = await navigator.clipboard.readText();
    expect(message).toContain(uploadUrl);
    expect(message).toContain(PASSWORD);
    expect(message).toMatch(/ask every person/i);
    await press(/copy donor link/i);
    expect(await navigator.clipboard.readText()).toBe(qrUrl);
  });

  it("holds the admin back until the password is saved", async () => {
    server({ [SEND]: { data: issued() } });
    const { router } = await enter();
    await record();
    await screen.findByText(PASSWORD);
    await press(/issue another certificate/i);
    await press(/stay here/i);
    expect(screen.getByText(PASSWORD)).toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: /log out/i }));
    expect(await screen.findByRole("dialog", { name: /not saved/i })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/admin/issue");
    await press(/stay here/i);
    await user.click(screen.getByRole("checkbox", { name: /saved or sent/i }));
    await press(/issue another certificate/i);
    await title(/new certificate/i);
    expect(screen.getByLabelText(/region/i)).toHaveValue("");
  });

  it("explains a missing password and makes a new one", async () => {
    server({ [SEND]: { data: issued({ founderPassword: null }) }, [RENEW]: { data: { certificateId: ID, uploadUrl, founderPassword: "wxyz-wxyz-wxyz" } } });
    await enter();
    await record();
    expect(await screen.findByText(/cannot be shown again/i)).toBeInTheDocument();
    await press(/make a new password/i);
    expect(await screen.findByText("wxyz-wxyz-wxyz")).toBeInTheDocument();
  });
});

describe("new password for an issued certificate", () => {
  it("warns first, then shows it once with the same protection", async () => {
    const { count } = server({ "GET /admin/overview": overview({ certificates: [certificate()] }), [RENEW]: { data: { certificateId: ID, uploadUrl, founderPassword: PASSWORD } } });
    await enter();
    await press(/new password for/i);
    expect(screen.getByRole("dialog")).toHaveTextContent(/stops working at once, and the founder is logged out/i);
    expect(count(RENEW)).toBe(0);
    await press(/^make a new password$/i);
    expect(await screen.findByText(PASSWORD)).toBeInTheDocument();
    await press(/back to all certificates/i);
    expect(screen.getByRole("dialog", { name: /not saved/i })).toBeInTheDocument();
    await press(/^leave$/i);
    await title(/^certificates$/i);
    expect(screen.queryByText(PASSWORD)).not.toBeInTheDocument();
  });

  it("says honestly that the old password may be gone when no answer came", async () => {
    server({ "GET /admin/overview": overview({ certificates: [certificate()] }), [RENEW]: "no-connection" });
    await enter();
    await press(/new password for/i);
    await press(/^make a new password$/i);
    expect(await screen.findByRole("alert")).toHaveTextContent(/old password may already have stopped/i);
  });
});

it("shows the same organisation name before issuing as visitors see later", async () => {
  server({});
  await enter();
  await fillIn();
  await press(/next/i);
  expect(await screen.findByText("To be recorded by Example Foundation")).toBeInTheDocument();
});
