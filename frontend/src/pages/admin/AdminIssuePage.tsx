import { FormEvent, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CopyButton } from "../../components/common/CopyButton";
import { QRCode } from "../../components/common/QRCode";
import { Alert } from "../../components/ui/Alert";
import { Button } from "../../components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/Card";
import { Dialog } from "../../components/ui/Dialog";
import { Field } from "../../components/ui/Field";
import { Input } from "../../components/ui/Input";
import { IssueForm, IssueView, useAdminLogin, useIssue, useNewPassword, useOverview } from "../../hooks/useAdmin";
import { useLeaveWarning } from "../../hooks/useLeaveWarning";
import { toFailure } from "../../lib/api";
import { recordUrl } from "../../lib/explorer";
import { formatDay } from "../../lib/format";

export default function AdminIssuePage() {
  const [token, setToken] = useState<string | null>(null);
  return (
    <main className="mx-auto max-w-lg space-y-6 px-4 py-10">
      <h1 className="text-2xl font-extrabold">Certificates</h1>
      {token ? <Admin token={token} /> : <TokenForm onToken={setToken} />}
    </main>
  );
}

function TokenForm({ onToken }: { onToken: (token: string) => void }) {
  const [typed, setTyped] = useState("");
  const login = useAdminLogin();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    login.mutate(typed.trim(), { onSuccess: () => onToken(typed.trim()) });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Admin token" error={login.isError ? toFailure(login.error).message : null}>
        <Input type="password" autoComplete="off" required value={typed} onChange={(e) => setTyped(e.target.value)} />
      </Field>
      <Button type="submit" disabled={login.isPending}>{login.isPending ? "Checking…" : "Continue"}</Button>
    </form>
  );
}

const newRound = (resume?: IssueView) => ({ key: crypto.randomUUID(), resume });

function Admin({ token }: { token: string }) {
  const [round, setRound] = useState(newRound());
  const overview = useOverview(token);
  const queries = useQueryClient();
  const next = (resume?: IssueView) => {
    setRound(newRound(resume));
    void queries.invalidateQueries({ queryKey: ["admin"] });
  };
  return (
    <>
      <Issue key={round.key} token={token} resume={round.resume} onNext={() => next()} />
      {overview.data?.unfinished.filter((i) => i.issueId !== round.resume?.issueId).map((i) => (
        <Alert key={i.issueId}>
          <span>
            {i.workshopName} ({i.region}) was sent but is not confirmed yet.{" "}
            <button type="button" className="min-h-11 underline" onClick={() => next(i)}>Continue</button>
          </span>
        </Alert>
      ))}
      <Certificates token={token} />
    </>
  );
}

const empty: IssueForm = { workshopName: "", region: "", sdgIndicator: "", milestoneDate: "", coverageAmount: "", image: null };

function Issue({ token, resume, onNext }: { token: string; resume?: IssueView; onNext: () => void }) {
  const { issue, failure, sending, paused, send, checkAgain } = useIssue(token, resume);
  const [form, setForm] = useState(empty);
  const text = (field: Exclude<keyof IssueForm, "image">) => ({
    value: form[field],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [field]: e.target.value }),
  });

  if (issue?.status === "issued") {
    return <HandOff certificateId={issue.certificateId!} uploadUrl={issue.uploadUrl!} qrUrl={issue.qrUrl!} password={issue.founderPassword} token={token} onNext={onNext} />;
  }
  if (issue?.status === "sent") {
    return (
      <Alert>
        <span role="status">
          The certificate was sent to the test network. Waiting for confirmation, usually less than a minute. You can close this page. Nothing is lost and it is not sent twice.
          {issue.problem && ` ${issue.problem}`} {failure?.message}{" "}
          {paused && <button type="button" className="min-h-11 underline" onClick={checkAgain}>Check again</button>}
        </span>
      </Alert>
    );
  }
  if (issue?.status === "failed") {
    return <Alert variant="destructive"><span>{issue.problem} <button type="button" className="min-h-11 underline" onClick={onNext}>Start again</button></span></Alert>;
  }
  return (
    <Card>
      <CardHeader><CardTitle>New certificate</CardTitle></CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void send(form); }}>
          <Alert>Region, goal, date and coverage become public and cannot be edited later. Never write a person's name there.</Alert>
          <Field label="Workshop name" hint="Not public. Only for you and the founder."><Input required maxLength={120} {...text("workshopName")} /></Field>
          <Field label="Region"><Input required maxLength={120} {...text("region")} /></Field>
          <Field label="SDG goal" hint="For example SDG 8"><Input required maxLength={60} {...text("sdgIndicator")} /></Field>
          <Field label="Date of the milestone"><Input type="date" required max={new Date().toISOString().slice(0, 10)} {...text("milestoneDate")} /></Field>
          <Field label="Coverage (optional)" hint="How many people or things this milestone covers"><Input type="number" min={1} step={1} {...text("coverageAmount")} /></Field>
          <Field label="Workshop photo (optional)" hint="Our server blurs it before it is stored. The original is not kept.">
            <Input type="file" accept="image/jpeg,image/png,image/webp" className="h-auto py-2.5" onChange={(e) => setForm({ ...form, image: e.target.files?.[0] ?? null })} />
          </Field>
          {failure && <Alert variant="destructive">{failure.message}</Alert>}
          <Button type="submit" size="lg" className="w-full" disabled={sending}>{sending ? "Sending…" : "Issue certificate"}</Button>
        </form>
      </CardContent>
    </Card>
  );
}

interface HandOffProps { certificateId: string; uploadUrl: string; qrUrl?: string; password: string | null; token: string; onNext: () => void }

function HandOff({ certificateId, uploadUrl, qrUrl, password, token, onNext }: HandOffProps) {
  const renew = useNewPassword(token);
  const [saved, setSaved] = useState(false);
  const current = renew.data?.founderPassword ?? password;
  const blocker = useLeaveWarning(!!current && !saved);
  const message = `Add your story here: ${uploadUrl}\nYour password: ${current}`;
  return (
    <Card>
      <CardHeader><CardTitle>{qrUrl ? "Certificate issued" : "New password"}</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <p className="break-all text-sm">Founder link: {uploadUrl}</p>
        {current ? (
          <>
            <p>Founder password, shown only now: <strong className="font-mono text-lg">{current}</strong></p>
            <p className="text-sm text-muted">It stays valid until you make a new one. Send it in a private message.</p>
            <CopyButton variant="default" text={message} label="Copy link and password" onCopied={() => setSaved(true)} />
          </>
        ) : (
          <Alert><span>The password was shown before and is not stored. <button type="button" className="min-h-11 underline" disabled={renew.isPending} onClick={() => renew.mutate(certificateId)}>Make a new password</button></span></Alert>
        )}
        {renew.isError && <Alert variant="destructive">{toFailure(renew.error).message}</Alert>}
        {qrUrl && (
          <>
            <QRCode url={qrUrl} label="QR code that opens the public story page" />
            <CopyButton text={qrUrl} label="Copy donor link" />
            <a className="flex min-h-11 items-center underline" href={recordUrl(certificateId)} target="_blank" rel="noreferrer">See the public record</a>
          </>
        )}
        {current && (
          <label className="flex min-h-11 items-center gap-3">
            <input type="checkbox" className="h-5 w-5" checked={saved} onChange={(e) => setSaved(e.target.checked)} /> I saved or sent the password
          </label>
        )}
        <Button variant="outline" disabled={!!current && !saved} onClick={onNext}>Done</Button>
      </CardContent>
      <Dialog open={blocker.state === "blocked"} onClose={() => blocker.reset?.()} title="The password is not saved yet">
        <p className="mb-4">If you leave now, you must make a new password for this founder.</p>
        <div className="flex gap-2">
          <Button onClick={() => blocker.reset?.()}>Stay here</Button>
          <Button variant="outline" onClick={() => blocker.proceed?.()}>Leave</Button>
        </div>
      </Dialog>
    </Card>
  );
}

function Certificates({ token }: { token: string }) {
  const { data, error } = useOverview(token);
  const renew = useNewPassword(token);
  const [asking, setAsking] = useState<string | null>(null);
  if (error && !data) return <Alert variant="destructive">{toFailure(error).message}</Alert>;
  if (renew.data) return <HandOff {...renew.data} password={renew.data.founderPassword} token={token} onNext={() => renew.reset()} />;
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-bold">Issued certificates</h2>
      {data?.certificates.length === 0 && <p className="text-muted">None yet.</p>}
      <ul className="space-y-3">
        {data?.certificates.map((c) => (
          <li key={c.certificateId} className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <span>{c.workshopName}, {c.region}, {formatDay(c.milestoneDate)}</span>
            <Button variant="outline" onClick={() => setAsking(c.certificateId)}>New password</Button>
          </li>
        ))}
      </ul>
      <Dialog open={!!asking} onClose={() => setAsking(null)} title="Make a new password?">
        <p className="mb-4">The old password stops working at once, and the founder is logged out.</p>
        {renew.isError && <Alert variant="destructive" className="mb-4">{toFailure(renew.error).message}</Alert>}
        <Button disabled={renew.isPending} onClick={() => renew.mutate(asking!, { onSuccess: () => setAsking(null) })}>Make new password</Button>
      </Dialog>
    </section>
  );
}
