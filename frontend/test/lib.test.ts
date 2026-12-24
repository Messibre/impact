import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isCertificateId, readCertificateInput } from "../src/lib/certificateId";
import { recordUrl } from "../src/lib/explorer";
import { deleteDraft, Draft, emptyDraft, forgetOldDrafts, loadDraft, saveDraft } from "../src/lib/draft";
import { formatDay } from "../src/lib/format";
import { clipProblem, draftProblems, MAX_FILE_BYTES, privateNamesIn, voiceProblem } from "../src/lib/storyRules";
import { ID, photo, sound } from "./fakeServer";

describe("what people paste into the home page", () => {
  it.each([
    ["the bare ID", ID],
    ["capital letters and spaces around it", `  ${ID.toUpperCase().replace("0X", "0x")} `],
    ["a story link", `https://example.org/story/${ID}?from=qr`],
    ["a founder link", `https://example.org/upload/${ID}/dashboard`],
    ["a link to the public record", `https://sepolia.easscan.org/attestation/view/${ID}`],
  ])("understands %s", (_name, text) => expect(readCertificateInput(text)).toEqual({ kind: "certificate", id: ID }));

  it("explains a transaction link instead of opening it", () =>
    expect(readCertificateInput(`https://sepolia.etherscan.io/tx/${ID}`).kind).toBe("transaction"));
  it.each(["abc", "0x12", ID + "00", "https://example.org/", `see ${ID}`])("refuses %s with a reason", (text) =>
    expect(readCertificateInput(text)).toMatchObject({ kind: "invalid", message: expect.any(String) }));
  it("knows an empty field", () => expect(readCertificateInput("  ").kind).toBe("empty"));
  it.each([undefined, "abc", ID.slice(0, -1)])("%s is not an ID", (id) => expect(isCertificateId(id)).toBe(false));
});

it("shows the milestone day itself, also west of Greenwich (this suite runs in New York time)", () => {
  expect(new Date("2026-06-05T00:00:00.000Z").getDate()).toBe(4); // the trap
  expect(formatDay("2026-06-05T00:00:00.000Z")).toBe("5 June 2026");
});

it("links the public record by certificate ID", () => expect(recordUrl(ID)).toBe(`https://sepolia.easscan.org/attestation/view/${ID}`));

describe("files are checked before the upload", () => {
  const sized = (name: string, type: string, size: number) => Object.defineProperty(new File(["x"], name, { type }), "size", { value: size });
  it("accepts normal files", () => {
    expect(voiceProblem(sound(), 10)).toBeNull();
    expect(clipProblem(photo())).toBeNull();
  });
  it("refuses too large, empty, too short and wrong files", () => {
    expect(voiceProblem(sized("v", "audio/mp4", MAX_FILE_BYTES + 1), 10)).toMatch(/50 MB/);
    expect(clipProblem(sized("c", "video/mp4", MAX_FILE_BYTES + 1))).toMatch(/50 MB/);
    expect(clipProblem(sized("c", "video/mp4", 0))).toMatch(/empty/);
    expect(voiceProblem(sound(), 2)).toMatch(/3 seconds/);
    expect(clipProblem(new File(["<svg/>"], "x.svg", { type: "image/svg+xml" }))).toMatch(/video or a photo/);
    expect(clipProblem(new File(["x"], "x.HEIC", { type: "" }))).toMatch(/HEIC/);
  });
});

describe("what still stops a story from being sent", () => {
  const person = (name: string, consentPublic: boolean | null) => ({ key: name, name, role: "", consentPublic });
  const ready: Draft = { ...emptyDraft, voice: sound(), clip: photo(), sentence: "We opened our workshop.", people: [person("Person One", true)] };
  it("nothing, when all is there", () => expect(draftProblems(ready)).toEqual({}));
  it("no answer about a person is not an answer", () =>
    expect(draftProblems({ ...ready, people: [person("Person One", null)] }).people).toMatch(/public or private/));
  it("a person without a name", () => expect(draftProblems({ ...ready, people: [person(" ", true)] }).people).toMatch(/name/));
  it("no people needs a clear confirmation", () => {
    expect(draftProblems({ ...ready, people: [] }).people).toMatch(/confirm/);
    expect(draftProblems({ ...ready, people: [], nobodyRecognisable: true })).toEqual({});
  });
  it("a sentence that names a private person", () => {
    const d = { ...ready, sentence: "Selam opened her shop.", people: [person("Selam Example", false)] };
    expect(draftProblems(d).sentence).toContain("Selam Example");
  });
  it("a role that names a private person", () => {
    const people = [{ ...person("Lina", false) }, { ...person("Dawit", true), role: "Teacher of Lina" }];
    expect(draftProblems({ ...ready, people }).people).toMatch(/role names Lina/);
  });
  it("uses the same rules for names as the server", () => {
    const rules = (file: string) => readFileSync(file, "utf8").split("*/\n").slice(1).join("*/\n");
    expect(rules("src/lib/names.ts")).toBe(rules("../backend/src/services/names.ts"));
  });
  it("finds names in other scripts, and not inside other words", () => {
    expect(privateNamesIn("ሰላም ሱቅ ከፈተች", [{ name: "ሰላም", consentPublic: false }])).toHaveLength(1);
    expect(privateNamesIn("We had a banner", [{ name: "Ann", consentPublic: false }])).toHaveLength(0);
    expect(privateNamesIn("Ann was there", [{ name: "Ann", consentPublic: true }])).toHaveLength(0);
  });
});

describe("the unfinished story on the phone", () => {
  afterEach(() => vi.restoreAllMocks());
  const draft: Draft = { ...emptyDraft, voice: sound(), sentence: "Half a sen" };
  it("comes back after the tab was closed", async () => {
    expect(await saveDraft(ID, draft)).toBe(true);
    expect((await loadDraft(ID))?.sentence).toBe("Half a sen");
    expect(await loadDraft("0x" + "00".repeat(32))).toBeNull();
  });
  it("is gone after deleting, and after seven days", async () => {
    await saveDraft(ID, draft);
    await deleteDraft(ID);
    expect(await loadDraft(ID)).toBeNull();
    await saveDraft(ID, draft);
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 8 * 86_400_000);
    expect(await loadDraft(ID)).toBeNull();
  });
  it("old ones of every certificate are forgotten at start, new ones stay", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-01-01") });
    await saveDraft("old", { ...emptyDraft, sentence: "old" });
    vi.setSystemTime(new Date("2026-01-09"));
    await saveDraft("new", { ...emptyDraft, sentence: "new" });
    await forgetOldDrafts();
    vi.setSystemTime(new Date("2026-01-01"));
    expect(await loadDraft("old")).toBeNull();
    expect((await loadDraft("new"))?.sentence).toBe("new");
  });
  it("says so when this browser cannot keep it", async () => {
    vi.spyOn(indexedDB, "open").mockImplementation(() => {
      throw new Error("private window");
    });
    expect(await saveDraft(ID, draft)).toBe(false);
  });
});
