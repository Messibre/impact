import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { fakeServer, ID, proof, story } from "../fakeServer";
import { openPage } from "../render";

const user = userEvent.setup();

describe("home page", () => {
  it("opens a certificate from a pasted link, and explains a wrong one", async () => {
    fakeServer({ [`GET /story/${ID}`]: { data: story() }, [`GET /story/${ID}/proof`]: { data: proof() } });
    const { router } = openPage("/");
    const field = await screen.findByLabelText(/certificate id or/i);
    await user.type(field, "abc{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent(/not a certificate id/i);
    expect(field).toBeInvalid();
    expect(field).toHaveAccessibleDescription(/not a certificate id/i);
    await user.clear(field);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await user.type(field, `https://sepolia.etherscan.io/tx/${ID}{Enter}`);
    expect(screen.getByRole("alert")).toHaveTextContent(/transaction/i);
    await user.clear(field);
    await user.type(field, `https://x.org/story/${ID}{Enter}`);
    await waitFor(() => expect(router.state.location.pathname).toBe(`/story/${ID}`));
  });

  it("opens a certificate from its bare ID with the button, and asks for one when the field is empty", async () => {
    fakeServer({ [`GET /story/${ID}`]: { data: story() }, [`GET /story/${ID}/proof`]: { data: proof() } });
    const { router } = openPage("/");
    const check = await screen.findByRole("button", { name: "Check" });
    await user.click(check);
    expect(screen.getByRole("alert")).toHaveTextContent(/paste a certificate id/i);
    await user.type(screen.getByLabelText(/certificate id or/i), ` ${ID.toUpperCase().replace("0X", "0x")} `);
    await user.click(check);
    await waitFor(() => expect(router.state.location.pathname).toBe(`/story/${ID}`));
  });

  it("marks the example as invented and never as verified", async () => {
    openPage("/");
    const certificate = (await screen.findByText("Certificate of a milestone")).closest("article")!;
    expect(within(certificate).getByText(/invented certificate\. It is not in the public record/i)).toBeVisible();
    expect(screen.getByText(/this story is invented/i)).toBeVisible();
    expect(screen.queryByText("Verified")).not.toBeInTheDocument();
  });

  it("says what the certificate cannot show, and how consent works", async () => {
    openPage("/");
    const limits = await screen.findByRole("region", { name: /what you can rely on/i });
    expect(within(limits).getByText(/whether the course really took place/i)).toBeVisible();
    expect(within(limits).getByText(/whether the video and the sentence are true/i)).toBeVisible();
    const consent = screen.getByRole("region", { name: /one private person/i });
    expect(within(consent).getByText(/faces in the video are not blurred/i)).toBeVisible();
    expect(within(consent).getByText(/must ask every person/i)).toBeVisible();
  });
});

describe("unknown links", () => {
  it("show a real 'not found' page", () => {
    openPage("/something");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/does not exist/i);
    expect(screen.getByRole("link", { name: /start page/i })).toHaveAttribute("href", "/");
  });
});
