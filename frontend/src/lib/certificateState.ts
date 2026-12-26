import type { Proof } from "../hooks/useStory";

/** checking: we are asking. example and draft never existed in the public record. */
export type CertificateState = Proof["status"] | "checking" | "example" | "draft";

/** The one place that says what each state is called and what it means. */
export const STATES: Record<CertificateState, { label: string; meaning: string }> = {
  verified: { label: "Verified", meaning: "We checked the public record. This certificate is there and was not taken back. Nobody can edit it afterwards." },
  revoked: { label: "Taken back", meaning: "The organisation revoked this certificate. Do not rely on it any more." },
  not_found: { label: "Not in the public record", meaning: "The public record does not know this certificate. Do not rely on it." },
  not_ours: { label: "Not verified", meaning: "There is a record with this number, but it was not written by this organisation in our format. Do not rely on it." },
  unavailable: { label: "Could not check now", meaning: "The public record did not answer. This says nothing bad about the certificate. Please try again later." },
  checking: { label: "Checking…", meaning: "We are asking the public record." },
  example: { label: "Example", meaning: "This is an invented certificate. It is not in the public record." },
  draft: { label: "Not issued yet", meaning: "Nothing has been recorded." },
};
