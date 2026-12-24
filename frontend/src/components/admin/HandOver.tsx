import { ReactNode } from "react";
import type { IssueView } from "../../hooks/useAdmin";
import { useProof, useStory } from "../../hooks/useStory";
import { Certificate } from "../common/Certificate";
import { Button } from "../ui/Button";
import { Notice } from "../ui/Notice";
import { DonorPart } from "./DonorPart";
import { FounderPart } from "./FounderPart";
import { Screen } from "./Screen";

interface HandOverProps {
  issue: IssueView & { certificateId: string; qrUrl: string; uploadUrl: string };
  password: string | null;
  saved: boolean;
  onSaved: (saved: boolean) => void;
  renewing: { pending: boolean; problem: string | null; start: () => void };
  onAnother: () => void;
  onBack: () => void;
}

export function HandOver({ issue, password, saved, onSaved, renewing, onAnother, onBack }: HandOverProps) {
  return (
    <Screen title="The certificate is issued">
      <p className="mt-2 max-w-text">
        {issue.workshopName}. Two things are left: send the first part to the founder, and use the second part for donors.
      </p>
      <div className="mt-8 grid items-start gap-x-14 gap-y-10 lg:grid-cols-2">
        <Part title="1. For the founder">
          {password ? (
            <FounderPart uploadUrl={issue.uploadUrl} password={password} saved={saved} onSaved={onSaved} />
          ) : (
            <Notice
              kind="care"
              title="The password cannot be shown again"
              action={
                <Button disabled={renewing.pending} onClick={renewing.start}>
                  {renewing.pending ? "Making a new password…" : "Make a new password"}
                </Button>
              }
            >
              It is shown only once, and that answer did not reach this page. Make a new one for the founder. If somebody already sent the first
              password, that one stops working at once.
              {renewing.problem && (
                <p role="alert" className="mt-2 font-medium text-stop">
                  {renewing.problem}
                </p>
              )}
            </Notice>
          )}
        </Part>
        <Part title="2. For donors">
          <DonorPart {...issue} />
        </Part>
      </div>
      <div className="mt-12 grid items-start gap-x-14 gap-y-8 lg:grid-cols-2">
        <Recorded issue={issue} />
        <div className="flex flex-col items-start gap-3">
          <Button size="lg" onClick={onAnother}>
            Issue another certificate
          </Button>
          <Button variant="outline" onClick={onBack}>
            Back to all certificates
          </Button>
        </div>
      </div>
    </Screen>
  );
}

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="border-t-2 border-ink pt-4">
    <h2 className="mb-3 text-heading">{title}</h2>
    {children}
  </section>
);

/** What really stands in the public record now, not what was typed. */
function Recorded({ issue }: { issue: HandOverProps["issue"] }) {
  const { data: proof, isFetching, isError, refetch } = useProof(issue.certificateId);
  const story = useStory(issue.certificateId);
  const state = proof?.status ?? (isError ? "unavailable" : "checking");
  return (
    <Certificate id={issue.certificateId} state={state} facts={proof?.record ?? issue} issuerName={story.data?.certificate.issuerName ?? null}>
      {state === "unavailable" && (
        <Button variant="outline" disabled={isFetching} onClick={() => void refetch()}>
          {isFetching ? "Checking…" : "Check again"}
        </Button>
      )}
    </Certificate>
  );
}
