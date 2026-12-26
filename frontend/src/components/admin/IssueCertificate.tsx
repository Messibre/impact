import { useEffect, useState } from "react";
import { IssueForm, IssueView, useIssue } from "../../hooks/useAdmin";
import type { Failure } from "../../lib/api";
import { Button } from "../ui/Button";
import { Notice } from "../ui/Notice";
import { CheckScreen } from "./CheckScreen";
import { HandOver } from "./HandOver";
import { Progress } from "./Progress";
import { Screen } from "./Screen";
import { LeaveWarning, useLeaveDialog } from "./useLeaveDialog";
import { PASSWORD_WARNING, Renewal } from "./useRenewal";

interface IssueCertificateProps {
  token: string;
  form: IssueForm;
  resume?: IssueView;
  renewal: Renewal;
  onRefused: (issue: IssueView | null) => void;
  onChange: () => void;
  onStartAgain: (issue: IssueView) => void;
  onAnother: () => void;
  onBack: () => void;
}

/**
 * From the last look to the hand-over. One mount is one certificate: its number
 * is made here, so changed details always get a new one, and the same details
 * can be sent as often as needed without a second certificate.
 */
export function IssueCertificate({ token, form, resume, renewal, onRefused, onChange, onStartAgain, onAnother, onBack }: IssueCertificateProps) {
  const { issue, failure, sending, paused, send, checkAgain } = useIssue(token, resume);
  const lastTry = useLastTry(issue, failure);
  const [savedPassword, setSavedPassword] = useState<string | null>(null);
  const password = renewal.password ?? issue?.founderPassword ?? null;

  useEffect(() => {
    if (resume) void checkAgain();
  }, []);
  useEffect(() => {
    if (failure?.status === 401) onRefused(issue);
  }, [failure]);

  const phase = sending ? "sending" : issue && issue.status !== "draft" ? issue.status : lastTry.unclear ? "unclear" : "check";
  const { leave, dialog } = useLeaveDialog(
    phase !== "issued" ? WARNINGS[phase] : renewal.pending || (password && savedPassword !== password) ? PASSWORD_WARNING : null
  );

  const screen = () => {
    switch (phase) {
      case "check":
        return <CheckScreen token={token} form={form} problem={lastTry.message} onRecord={() => void send(form)} onChange={onChange} />;
      case "sending":
      case "sent":
        return (
          <Progress
            what={issue ?? form}
            hasPhoto={!!form.image}
            sent={phase === "sent" ? { problem: issue!.problem, notReached: failure?.message ?? null, paused } : null}
            onCheckAgain={() => void checkAgain()}
            onBack={onBack}
          />
        );
      case "unclear":
        return (
          <Screen title="We do not know yet if it was sent">
            <Notice kind="care" className="mt-6 max-w-text" action={<Button onClick={() => void send(form)}>Try again</Button>}>
              <p>{lastTry.message ?? "Our server gave no clear answer."}</p>
              <p className="mt-2">
                Please try again to find out. This sends the same certificate, so it cannot be recorded twice. You can change the details again
                when we are sure that nothing was sent.
              </p>
            </Notice>
          </Screen>
        );
      case "failed":
        return (
          <Screen title="The certificate was not recorded">
            <Notice kind="stop" className="mt-6 max-w-text">
              {issue!.problem} Your details are still here.
            </Notice>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button size="lg" onClick={() => onStartAgain(issue!)}>
                Start again
              </Button>
              <Button variant="outline" onClick={onBack}>
                Back to all certificates
              </Button>
            </div>
          </Screen>
        );
      case "issued":
        return (
          <HandOver
            issue={{ ...issue!, certificateId: issue!.certificateId!, qrUrl: issue!.qrUrl!, uploadUrl: issue!.uploadUrl! }}
            password={password}
            saved={savedPassword === password}
            onSaved={(saved) => setSavedPassword(saved ? password : null)}
            renewing={{ pending: renewal.pending, problem: renewal.problem, start: () => renewal.start(issue!.certificateId!) }}
            onAnother={() => leave(onAnother)}
            onBack={() => leave(onBack)}
          />
        );
    }
  };
  return (
    <>
      {screen()}
      {dialog}
    </>
  );
}

const WARNINGS: Record<"check" | "sending" | "unclear" | "sent" | "failed", LeaveWarning | null> = {
  check: { title: "Leave without recording?", text: "Nothing has been recorded. What you typed will be lost." },
  sending: { title: "It is being sent right now", text: "Please stay until our server has it. If you leave now, look at your list before you start again." },
  unclear: {
    title: "We do not know yet if it was sent",
    text: "Please stay and try again first. If you leave and start a new form, the certificate could be recorded twice.",
  },
  sent: null,
  failed: null,
};

/**
 * What is certain after a try that did not go through. "unclear" is the
 * careful answer: only a clear refusal by our own server makes it false.
 */
function useLastTry(issue: IssueView | null, failure: Failure | null) {
  const [last, setLast] = useState<{ unclear: boolean; message: string } | null>(null);
  useEffect(() => {
    // 401 and 429 are answered before the server looks at the certificate, so they change nothing.
    if (!failure || failure.status === 401 || failure.status === 429) return;
    const refused = failure.status !== null && (failure.status < 500 || /nothing was issued/i.test(failure.message));
    setLast({ unclear: !refused, message: failure.message });
  }, [failure]);
  return {
    unclear: last ? last.unclear : issue?.status === "draft",
    message: failure?.message ?? last?.message ?? null,
  };
}
