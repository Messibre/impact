import { recordUrl } from "../../lib/explorer";
import { CheckState, isBad } from "./check";

const ANSWER: Record<CheckState, string> = {
  verified: "We checked this certificate in the public record. This is what that means:",
  checking: "The check is still running. This is what it means when a certificate is verified:",
  unavailable: "We could not check this certificate now. This is what it means when a certificate is verified:",
  revoked: "Not any more. The organisation took this certificate back. This page does not know the reason. You can ask the organisation.",
  not_found: "Not because of this certificate. The public record does not know it. Ask the person who gave you the link or the QR code.",
  not_ours: "Not because of this certificate. There is a record with this number, but not from this organisation in our format. Ask the person who gave you the link or the QR code.",
};

export function RecordLink({ id, children }: { id: string; children: string }) {
  return (
    <a href={recordUrl(id)} target="_blank" rel="noreferrer" className="link-row">
      {children}
    </a>
  );
}

export function WhyBelieve({ id, state }: { id: string; state: CheckState }) {
  const bad = isBad(state);
  return (
    <section>
      <h2 className="text-title">{bad ? "Can I believe this?" : "Why can I believe this?"}</h2>
      <p className="mt-3">{ANSWER[state]}</p>
      {!bad && (
        <ul className="mt-3 list-disc space-y-2 pl-5 marker:text-ink-soft">
          <li>The record shows which account wrote it and when. Verified means that it is the account of this organisation.</li>
          <li>Nobody can edit it afterwards. The organisation can only take it back, and then this page says so.</li>
          <li>The public record is not kept by us. Many computers around the world hold a copy, so you can check it without us.</li>
        </ul>
      )}
      {state !== "not_found" && <RecordLink id={id}>See this record on an independent website</RecordLink>}
      <h3 className="mt-6 text-heading">What a certificate does not prove</h3>
      <p className="mt-2">
        It does not prove that the milestone really happened, or that the story is true. For that you have to trust the organisation and the
        founder.
      </p>
    </section>
  );
}
