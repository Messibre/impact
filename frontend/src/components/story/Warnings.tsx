import type { Proof, StoryView } from "../../hooks/useStory";
import { formatDay, formatMoment } from "../../lib/format";
import { Notice } from "../ui/Notice";
import { Check, isBad } from "./check";

const TITLE = {
  revoked: "This certificate was taken back",
  not_found: "This certificate is not in the public record",
  not_ours: "This certificate is not verified",
};

/** Stands before the story, so nobody watches the story and misses it. */
export function BadCertificate({ check: { state, proof, facts }, issuer }: { check: Check; issuer: string }) {
  if (!isBad(state)) return null;
  return (
    <div role="alert" className="mb-4 bg-stop px-5 py-5 text-white sm:px-8 sm:py-6 lg:mb-6 [&_:focus-visible]:outline-white">
      <p className="text-balance font-serif text-title font-semibold">{TITLE[state]}</p>
      <p className="mt-2 max-w-text font-semibold">
        {facts.region}, {formatDay(facts.milestoneDate)}
      </p>
      <p className="max-w-text">
        {state === "revoked" && (
          <>
            It was recorded by {issuer}
            {proof?.revokedAt && ` and taken back on ${formatMoment(proof.revokedAt)}`}.
          </>
        )}
        {state === "not_found" && `This page says that it was recorded by ${issuer}. The public record does not know it.`}
        {state === "not_ours" && `This page says that it was recorded by ${issuer}. The record with this number was not written by them in our format.`}{" "}
        <strong>Do not rely on it.</strong>
      </p>
      <a href="#certificate" className="link-row lg:hidden">
        See the certificate
      </a>
    </div>
  );
}

type Field = Proof["differences"][number];
const FIELD: Record<Exclude<Field, "photo">, string> = {
  region: "the region",
  milestoneDate: "the date",
  sdgIndicator: "the goal",
  coverageAmount: "the coverage",
};

const list = (words: string[]) => (words.length < 2 ? words.join() : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`);

/** Our own notes and the public record say different things. */
export function Differences({ proof, certificate }: { proof: Proof | undefined; certificate: StoryView["certificate"] }) {
  if (!proof?.differences.length) return null;
  const fields = proof.differences.filter((d): d is keyof typeof FIELD => d !== "photo").map((d) => FIELD[d]);
  return (
    <Notice kind="stop" title="Warning: our notes do not match the public record" className="mb-4 lg:mb-6">
      {fields.length > 0 && (
        <p>
          We have something else in our notes for {list(fields)}. The certificate on this page shows what the public record says.
        </p>
      )}
      {proof.differences.includes("photo") && (
        <p>
          {certificate.certificateImageUrl
            ? "The workshop photo we have is not the one that was recorded. We do not show it."
            : "A workshop photo was recorded, but we do not have it."}
        </p>
      )}
    </Notice>
  );
}
