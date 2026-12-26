import { Proof, StoryView, useProof } from "../../hooks/useStory";
import type { Facts } from "../common/Certificate";

export type CheckState = Proof["status"] | "checking";

export interface Check {
  state: CheckState;
  /** The last answer, if there was one. */
  proof: Proof | undefined;
  /** From the public record when we have it, otherwise our own notes. */
  facts: Facts;
  again: () => void;
}

export const isBad = (state: CheckState | undefined): state is "revoked" | "not_found" | "not_ours" =>
  state === "revoked" || state === "not_found" || state === "not_ours";

/** One reading of the check for the whole page, so no part can look better than another. */
export function useCheck(certificate: StoryView["certificate"]): Check {
  const { data: proof, isError, isFetching, refetch } = useProof(certificate.id);
  return { state: stateOf(proof, isError, isFetching), proof, facts: proof?.record ?? certificate, again: () => void refetch() };
}

function stateOf(proof: Proof | undefined, failed: boolean, asking: boolean): CheckState {
  // A warning stays when a later check fails. "Verified" does not: we no longer know.
  if (proof && (isBad(proof.status) || (proof.status === "verified" && !failed))) return proof.status;
  return asking ? "checking" : "unavailable";
}
