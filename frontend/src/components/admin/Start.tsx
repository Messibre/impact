import { useEffect, useState } from "react";
import { AdminCertificate, IssueView, useOverview } from "../../hooks/useAdmin";
import { toFailure } from "../../lib/api";
import { formatDay, formatMoment } from "../../lib/format";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { Field } from "../ui/Field";
import { Input } from "../ui/Input";
import { Notice } from "../ui/Notice";
import { Waiting } from "../ui/Waiting";
import { DonorPart } from "./DonorPart";
import { Screen } from "./Screen";

interface StartProps {
  token: string;
  onNew: () => void;
  onContinue: (issue: IssueView) => void;
  onNewPassword: (certificate: AdminCertificate) => void;
  onRefused: () => void;
}

const FILTER_FROM = 9;

export function Start({ token, onNew, onContinue, onNewPassword, onRefused }: StartProps) {
  const { data, error, isFetching, refetch } = useOverview(token);
  useEffect(() => {
    if (error && toFailure(error).status === 401) onRefused();
  }, [error]);
  return (
    <Screen
      title="Certificates"
      action={
        <Button size="lg" className="w-full sm:w-auto" onClick={onNew}>
          New certificate
        </Button>
      }
    >
      <div className="mt-8 space-y-10">
        {error && (
          <Notice
            kind="stop"
            title={data ? "This list may be out of date" : "The list could not be loaded"}
            action={
              <Button variant="outline" disabled={isFetching} onClick={() => void refetch()}>
                Load it again
              </Button>
            }
          >
            {toFailure(error).message}
          </Notice>
        )}
        {!data && !error && <Waiting>Loading your certificates</Waiting>}
        {data && data.unfinished.length > 0 && <Unfinished issues={data.unfinished} onContinue={onContinue} />}
        {data && <Issued certificates={data.certificates} onNewPassword={onNewPassword} />}
        {data && (
          <p className="max-w-text text-base text-ink-soft [overflow-wrap:anywhere]">
            The server sees your internet address as {data.clientAddress}. If that is not your own address, the server setting TRUST_PROXY_HOPS is
            wrong, and strangers could block logins.
          </p>
        )}
      </div>
    </Screen>
  );
}

function Unfinished({ issues, onContinue }: { issues: IssueView[]; onContinue: (issue: IssueView) => void }) {
  return (
    <section className="border-l-4 border-care bg-care-soft px-4 py-4 sm:px-5">
      <h2 className="text-heading">Sent, not confirmed yet</h2>
      <p>Nothing is lost, and nothing is sent twice. Continue to see how far it is. Please do not fill in the form again for these.</p>
      <ul className="mt-2 divide-y divide-line/40">
        {issues.map((issue) => (
          <li key={issue.issueId} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3 sm:flex-nowrap">
            <div className="min-w-0">
              <p className="font-semibold">{issue.workshopName}</p>
              <p>
                {issue.region}, {formatDay(issue.milestoneDate)}
                {issue.createdAt && `. Started ${formatMoment(issue.createdAt)}`}
              </p>
            </div>
            <Button onClick={() => onContinue(issue)}>
              Continue <span className="sr-only">with {issue.workshopName}</span>
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Issued({ certificates, onNewPassword }: { certificates: AdminCertificate[]; onNewPassword: (certificate: AdminCertificate) => void }) {
  const [wanted, setWanted] = useState("");
  const [open, setOpen] = useState<{ what: "donors" | "password"; certificate: AdminCertificate } | null>(null);
  const words = wanted.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = certificates.filter((c) => {
    const text = `${c.workshopName} ${c.region} ${formatDay(c.milestoneDate)}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
  const close = () => setOpen(null);
  return (
    <section>
      <h2 className="text-heading">Issued certificates</h2>
      {certificates.length === 0 && (
        <p className="mt-1 max-w-text">There are no certificates yet. When you issue the first one, you find it here with its QR code.</p>
      )}
      {certificates.length >= FILTER_FROM && (
        <div className="mt-3 max-w-text">
          <Field label="Find a certificate" hint="By workshop, region or date">
            <Input type="search" autoComplete="off" value={wanted} onChange={(e) => setWanted(e.target.value)} />
          </Field>
          <p role="status" className={shown.length ? "sr-only" : "mt-3"}>
            {words.length > 0 && (shown.length ? `${shown.length} found` : "No certificate fits these words.")}
          </p>
        </div>
      )}
      {shown.length > 0 && (
        <ul className="mt-4 divide-y divide-hair border-y border-hair">
          {shown.map((c) => (
            <li key={c.certificateId} className="grid items-center gap-x-8 gap-y-1 py-4 lg:grid-cols-[minmax(0,1fr)_9rem_auto]">
              <div className="min-w-0">
                <h3 className="break-words font-sans font-semibold">{c.workshopName}</h3>
                <p>
                  {c.region}, {formatDay(c.milestoneDate)}
                </p>
              </div>
              <p className={c.hasStory ? "" : "text-ink-soft"}>{c.hasStory ? "Has a story" : "No story yet"}</p>
              <div className="mt-2 flex flex-wrap gap-2 lg:mt-0">
                <Button variant="outline" className="!px-3 sm:!px-5" onClick={() => setOpen({ what: "donors", certificate: c })}>
                  QR code and link <span className="sr-only">for {c.workshopName}</span>
                </Button>
                <Button variant="outline" className="!px-3 sm:!px-5" onClick={() => setOpen({ what: "password", certificate: c })}>
                  New password <span className="sr-only">for {c.workshopName}</span>
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={open?.what === "donors"} onClose={close} title="For donors">
        {open && (
          <>
            <p className="mb-3 font-semibold">
              {open.certificate.workshopName}, {formatDay(open.certificate.milestoneDate)}
            </p>
            <DonorPart {...open.certificate} />
          </>
        )}
      </Dialog>
      <Dialog open={open?.what === "password"} onClose={close} title="Make a new password?">
        {open && (
          <>
            <p className="font-semibold">
              {open.certificate.workshopName}, {open.certificate.region}
            </p>
            <p className="mt-2">
              The old password stops working at once, and the founder is logged out. The story stays as it is. You must send the new password to
              the founder.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Button onClick={() => onNewPassword(open.certificate)}>Make a new password</Button>
              <Button variant="outline" onClick={close}>
                Keep the old one
              </Button>
            </div>
          </>
        )}
      </Dialog>
    </section>
  );
}
