import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { DetailsForm } from "../../components/admin/DetailsForm";
import { IssueCertificate } from "../../components/admin/IssueCertificate";
import { emptyIssue } from "../../components/admin/issueRules";
import { NewPassword } from "../../components/admin/NewPassword";
import { Screen } from "../../components/admin/Screen";
import { Start } from "../../components/admin/Start";
import { TokenForm } from "../../components/admin/TokenForm";
import { useRenewal } from "../../components/admin/useRenewal";
import { PageShell } from "../../components/common/PageShell";
import { Dialog } from "../../components/ui/Dialog";
import type { AdminCertificate, IssueForm, IssueView } from "../../hooks/useAdmin";

/** The token lives only in this state. Leaving the page forgets it and the list. */
export default function AdminIssuePage() {
  const [token, setToken] = useState<string | null>(null);
  const queries = useQueryClient();
  useEffect(() => () => queries.removeQueries({ queryKey: ["admin"] }), [queries]);
  return (
    <PageShell
      title="Certificates | Proof of Impact"
      action={
        token && (
          <Link to="/" className="link-row">
            Log out
          </Link>
        )
      }
    >
      {token ? (
        <Admin token={token} onToken={setToken} />
      ) : (
        <div className="mx-auto max-w-page px-4 pt-6 sm:px-6 sm:pt-10">
          <div className="max-w-md">
            <h1 className="mb-2 text-title">Issue and manage certificates</h1>
            <p className="mb-6">This page is only for the organisation. Founders use the link they received.</p>
            <TokenForm onToken={setToken} />
          </div>
        </div>
      )}
    </PageShell>
  );
}

type View =
  | { at: "start" }
  | { at: "form"; form: IssueForm; photoLost?: boolean }
  | { at: "issue"; key: string; form: IssueForm; resume?: IssueView }
  | { at: "password"; certificate: AdminCertificate };

function Admin({ token, onToken }: { token: string; onToken: (token: string) => void }) {
  const [view, setView] = useState<View>({ at: "start" });
  // "over": asked on top of the open screen. "instead": the screen is closed, because it would go on asking with the refused token.
  const [askToken, setAskToken] = useState<"over" | "instead" | null>(null);
  const renewal = useRenewal(token, () => setAskToken("over"));

  const go = (next: View) => {
    renewal.reset();
    setView(next);
  };
  const toStart = () => go({ at: "start" });
  const toForm = () => go({ at: "form", form: emptyIssue });
  const toIssue = (form: IssueForm, resume?: IssueView) => go({ at: "issue", key: crypto.randomUUID(), form, resume });
  const accept = (next: string) => {
    onToken(next);
    setAskToken(null);
  };

  if (askToken === "instead") {
    return (
      <Screen title="Please type the admin token again">
        <p className="mb-6 mt-2 max-w-text">The server did not accept it any more. Your certificate was sent and is not lost. We continue where you were.</p>
        <div className="max-w-md">
          <TokenForm onToken={accept} />
        </div>
      </Screen>
    );
  }
  return (
    <>
      {view.at === "start" && (
        <Start
          token={token}
          onNew={toForm}
          onContinue={(issue) => toIssue(formOf(issue), issue)}
          onNewPassword={(certificate) => {
            go({ at: "password", certificate });
            renewal.start(certificate.certificateId);
          }}
          onRefused={() => setAskToken("over")}
        />
      )}
      {view.at === "form" && <DetailsForm start={view.form} photoLost={!!view.photoLost} onNext={(form) => toIssue(form)} onBack={toStart} />}
      {view.at === "issue" && (
        <IssueCertificate
          key={view.key}
          token={token}
          form={view.form}
          resume={view.resume}
          renewal={renewal}
          onRefused={(issue) => {
            if (issue?.status !== "sent") return setAskToken("over");
            toIssue(view.form, issue);
            setAskToken("instead");
          }}
          onChange={() => go({ at: "form", form: view.form })}
          onStartAgain={(issue) => go({ at: "form", form: view.form, photoLost: !!issue.certificateImageUrl && !view.form.image })}
          onAnother={toForm}
          onBack={toStart}
        />
      )}
      {view.at === "password" && <NewPassword certificate={view.certificate} renewal={renewal} onBack={toStart} />}
      <Dialog open={askToken === "over"} onClose={() => setAskToken(null)} title="Please type the admin token again">
        <p className="mb-4">The server did not accept it any more. Everything on this page stays as it is.</p>
        <TokenForm onToken={accept} />
      </Dialog>
    </>
  );
}

/** The form of an earlier visit, as far as the server knows it. The photo itself is not kept. */
const formOf = (issue: IssueView): IssueForm => ({
  workshopName: issue.workshopName,
  region: issue.region,
  sdgIndicator: issue.sdgIndicator,
  milestoneDate: issue.milestoneDate.slice(0, 10),
  coverageAmount: issue.coverageAmount?.toString() ?? "",
  image: null,
});
