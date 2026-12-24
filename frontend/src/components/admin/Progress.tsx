import { Check } from "lucide-react";
import type { IssueView } from "../../hooks/useAdmin";
import { formatDay } from "../../lib/format";
import { Button } from "../ui/Button";
import { Notice } from "../ui/Notice";
import { Waiting } from "../ui/Waiting";
import { Screen } from "./Screen";

interface ProgressProps {
  what: Pick<IssueView, "workshopName" | "region" | "milestoneDate">;
  hasPhoto: boolean;
  /** null: still on the way to our server. */
  sent: { problem: string | null; notReached: string | null; paused: boolean } | null;
  onCheckAgain: () => void;
  onBack: () => void;
}

/** Three steps, each one a state that the server really reported. */
export function Progress({ what, hasPhoto, sent, onCheckAgain, onBack }: ProgressProps) {
  const now = sent ? 1 : 0;
  return (
    <Screen title="Recording the certificate">
      <p className="mt-2">
        {what.workshopName}, {what.region}, {formatDay(what.milestoneDate)}
      </p>
      <div className="mt-8 grid gap-x-16 gap-y-8 lg:grid-cols-2">
        <ol className="space-y-4">
          {["Send it to our server", "Wait for the public record to confirm it", "Certificate issued"].map((step, i) => (
            <li key={step} aria-current={i === now ? "step" : undefined} className={`flex items-center gap-4 ${i === now ? "font-semibold" : "text-ink-soft"}`}>
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${
                  i > now ? "border-line" : i === now ? "border-ink bg-ink text-white" : "border-ink text-ink"
                }`}
              >
                {i < now ? <Check size={18} aria-hidden /> : i + 1}
              </span>
              <span>
                {step}
                {i < now && <span className="sr-only"> (done)</span>}
              </span>
            </li>
          ))}
        </ol>
        <div className="max-w-text space-y-5">
          {!sent && (
            <Waiting>
              Sending the details to our server. {hasPhoto && "The photo is blurred there before it is stored. "}Please keep this page open
              during this step.
            </Waiting>
          )}
          {sent && !sent.paused && (
            <>
              <Waiting>
                It was sent. We ask every few seconds whether the public record has confirmed it. This usually takes less than a minute. That is
                a normal time for the test network, not a promise.
              </Waiting>
              {sent.problem && <Notice kind="care">{sent.problem}</Notice>}
              {sent.notReached && <Notice kind="care">We could not ask just now. {sent.notReached} We keep trying.</Notice>}
            </>
          )}
          {sent?.paused && (
            <Notice kind="care" title="There is no confirmation yet" action={<Button onClick={onCheckAgain}>Check again</Button>}>
              We stopped asking after 5 minutes. This does not mean that something went wrong. The certificate is saved on our server and cannot
              be recorded twice.
            </Notice>
          )}
          {sent && (
            <>
              <p>
                You can close this page. The certificate is not sent twice. Later you find it at the top of your list, where you can continue. The
                password for the founder is made at the end.
              </p>
              <Button variant="outline" onClick={onBack}>
                Back to all certificates
              </Button>
            </>
          )}
        </div>
      </div>
    </Screen>
  );
}
