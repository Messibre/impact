import { useState } from "react";
import type { StoryView } from "../../hooks/useStory";
import { formatMoment } from "../../lib/format";
import { Certificate } from "../common/Certificate";
import { Button } from "../ui/Button";
import type { Check } from "./check";

export function ProofPanel({ certificate, check }: { certificate: StoryView["certificate"]; check: Check }) {
  const { state, proof, facts, again } = check;
  // Keeps the pressed button in its place while the new check runs.
  const [asked, setAsked] = useState(false);
  const checking = state === "checking";
  return (
    <Certificate id={certificate.id} facts={facts} state={state} issuerName={certificate.issuerName}>
      {(state === "unavailable" || (checking && asked)) && (
        <Button
          variant="outline"
          aria-disabled={checking}
          className={checking ? "opacity-55" : ""}
          onClick={() => {
            if (checking) return;
            setAsked(true);
            again();
          }}
        >
          Check again
        </Button>
      )}
      <p className="border-t border-hair pt-3 text-base text-ink-soft">
        {!proof?.record
          ? "Place, date, goal and coverage come from our own notes. They are not checked."
          : state === "verified" || state === "revoked"
            ? "Place, date, goal and coverage come from the public record. The name of the organisation comes from this website."
            : `Place, date, goal and coverage come from the public record, as we read it on ${formatMoment(proof.checkedAt)}.`}
      </p>
      <p className="text-base text-ink-soft">
        {/\bSDG\b/i.test(facts.sdgIndicator) && "SDG means one of the 17 Sustainable Development Goals of the United Nations. "}
        {facts.coverageAmount !== null && "Coverage is a number the organisation entered, for example how many people took part."}
      </p>
    </Certificate>
  );
}
