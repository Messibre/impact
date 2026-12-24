import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Navigate, useParams } from "react-router-dom";
import { ConsentChoice } from "../../components/common/ConsentChoice";
import { CopyButton, ShareButton } from "../../components/common/CopyButton";
import { LoginForm } from "../../components/common/LoginForm";
import { QRCode } from "../../components/common/QRCode";
import { RecorderField } from "../../components/common/Recorder";
import { VideoPlayer } from "../../components/common/VideoPlayer";
import { Alert } from "../../components/ui/Alert";
import { Button } from "../../components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/Card";
import { Dialog } from "../../components/ui/Dialog";
import { Field } from "../../components/ui/Field";
import { Input } from "../../components/ui/Input";
import { useDraft } from "../../hooks/useDraft";
import { FounderView, useConsent, useDeleteStory, useFounderStory, useFounderVideo, useRemakeVideo, useSendStory } from "../../hooks/useFounder";
import { toFailure } from "../../lib/api";
import { isCertificateId } from "../../lib/certificateId";
import { DraftPerson } from "../../lib/draft";
import { endSession, useSession } from "../../lib/session";
import { draftProblems, MAX_NAME, MAX_SENTENCE } from "../../lib/storyRules";
import NotFoundPage from "../NotFoundPage";

export default function FounderDashboardPage() {
  const { certificateId } = useParams();
  if (!isCertificateId(certificateId)) return <NotFoundPage />;
  return <Dashboard key={certificateId} id={certificateId.toLowerCase()} />;
}

function Dashboard({ id }: { id: string }) {
  const session = useSession(id);
  const queries = useQueryClient();
  const { data, error, isPending, refetch, stillWaiting, askAgain } = useFounderStory(id);
  if (session === "none") return <Navigate to={`/upload/${id}`} replace />;

  return (
    <main className="mx-auto max-w-2xl space-y-6 px-4 py-10 sm:py-14">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold tracking-tight">Your story</h1>
        <Button variant="outline" onClick={() => endSession(id, queries)}>Log out</Button>
      </header>
      {data ? (
        data.story ? (
          <Manage id={id} story={data.story} stillWaiting={stillWaiting} askAgain={askAgain} />
        ) : (
          <Create id={id} />
        )
      ) : error && session === "active" ? (
        <Alert variant="destructive">
          <span>
            {toFailure(error).message}{" "}
            <button type="button" className="min-h-11 underline" onClick={() => refetch()}>Try again</button>
          </span>
        </Alert>
      ) : (
        isPending && <p role="status">Loading your story…</p>
      )}
      <Dialog open={session === "expired"} onClose={() => endSession(id, queries)} title="Please log in again">
        <p className="mb-4 text-sm text-muted">Your login ended. Everything on this page is still here.</p>
        <LoginForm certificateId={id} onDone={() => refetch()} />
      </Dialog>
    </main>
  );
}

function Create({ id }: { id: string }) {
  const { draft, change, restored, kept, discard, close } = useDraft(id);
  const send = useSendStory(id);
  const [busy, setBusy] = useState({ voice: false, clip: false });
  if (!draft) return <p role="status">Loading…</p>;

  const problems = draftProblems(draft);
  const first = Object.values(problems)[0];
  const setPerson = (key: string, part: Partial<DraftPerson>) =>
    change({ people: draft.people.map((p) => (p.key === key ? { ...p, ...part } : p)) });

  return (
    <Card>
      <CardHeader><CardTitle>Add your story</CardTitle></CardHeader>
      <CardContent className="space-y-8">
        {restored && (
          <Alert>
            <span>
              We kept what you started on this phone.{" "}
              <button type="button" className="min-h-11 underline" onClick={discard}>Delete it and start again</button>
            </span>
          </Alert>
        )}
        {!kept && <Alert>This browser cannot keep your work. Please stay on this page until the story is sent.</Alert>}
        <section className="space-y-2">
          <h3 className="font-semibold">Voice, 3 to 30 seconds</h3>
          <RecorderField kind="audio" file={draft.voice} onFile={(voice) => change({ voice })} onBusy={(voice) => setBusy((b) => ({ ...b, voice }))} />
        </section>
        <section className="space-y-2">
          <h3 className="font-semibold">Clip or photo</h3>
          <p className="text-sm text-muted">Faces are not blurred. The sound of the clip is not used.</p>
          <RecorderField kind="video" file={draft.clip} onFile={(clip) => change({ clip })} onBusy={(clip) => setBusy((b) => ({ ...b, clip }))} />
        </section>
        <Field label="One sentence: what happened?" hint="Everybody can read this. Do not name a person who wants to stay private." error={problems.sentence?.includes("names") ? problems.sentence : null}>
          <Input value={draft.sentence} maxLength={MAX_SENTENCE} onChange={(e) => change({ sentence: e.target.value })} />
        </Field>
        <section className="space-y-3">
          <h3 className="font-semibold">Who can be seen or heard?</h3>
          <p className="text-sm text-muted">Ask every person first. If one person is private, nobody can watch the video.</p>
          {draft.people.map((p, i) => (
            <div key={p.key} className="space-y-3 rounded-xl border border-border p-3">
              <Field label={`Name of person ${i + 1}`}>
                <Input value={p.name} maxLength={MAX_NAME} onChange={(e) => setPerson(p.key, { name: e.target.value })} />
              </Field>
              <Field label="Role (optional)">
                <Input value={p.role} maxLength={MAX_NAME} onChange={(e) => setPerson(p.key, { role: e.target.value })} />
              </Field>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <ConsentChoice personName={p.name} value={p.consentPublic} onChange={(consentPublic) => setPerson(p.key, { consentPublic })} />
                <Button type="button" variant="ghost" onClick={() => change({ people: draft.people.filter((x) => x.key !== p.key) })}>Remove</Button>
              </div>
            </div>
          ))}
          <Button type="button" variant="outline" onClick={() => change({ nobodyRecognisable: false, people: [...draft.people, { key: crypto.randomUUID(), name: "", role: "", consentPublic: null }] })}>
            Add a person
          </Button>
          {draft.people.length === 0 && (
            <label className="flex min-h-11 items-center gap-3 text-sm">
              <input type="checkbox" className="h-5 w-5" checked={draft.nobodyRecognisable} onChange={(e) => change({ nobodyRecognisable: e.target.checked })} />
              Nobody can be recognised in the voice or the picture
            </label>
          )}
        </section>
        {send.isError && toFailure(send.error).status !== 401 && (
          <Alert variant="destructive">{toFailure(send.error).message} Nothing is lost, you can send it again.</Alert>
        )}
        {first && <p className="text-sm text-muted">Still missing: {first}</p>}
        <Button size="lg" className="w-full" disabled={!!first || busy.voice || busy.clip || send.isPending} onClick={() => send.mutate(draft, { onSuccess: close })}>
          {send.isPending ? `Sending… ${Math.round(send.progress * 100)}%` : "Send story"}
        </Button>
      </CardContent>
    </Card>
  );
}

function Manage({ id, story, stillWaiting, askAgain }: { id: string; story: NonNullable<FounderView["story"]>; stillWaiting: boolean; askAgain: () => void }) {
  const video = useFounderVideo(id, story.video.state === "ready");
  const consent = useConsent(id);
  const remake = useRemakeVideo(id);
  const remove = useDeleteStory(id);
  const [confirming, setConfirming] = useState(false);
  const storyUrl = `${window.location.origin}/story/${id}`;

  return (
    <>
      <Alert>
        {story.videoPublic
          ? "Everybody with the link can watch the video."
          : "The video is hidden from the public, because at least one person is private. Only you can see it here."}
      </Alert>
      {story.video.state === "making" && (
        <p role="status">
          {stillWaiting ? "This takes longer than usual. " : "Your video is being made. This takes about a minute."}
          {stillWaiting && <button type="button" className="min-h-11 underline" onClick={askAgain}>Check again</button>}
        </p>
      )}
      {story.video.state === "failed" && (
        <Alert variant="destructive">
          {story.video.reason === "FILES_MISSING" ? (
            "The recordings are no longer on the server. Please delete this story and add it again."
          ) : (
            <span>
              The video could not be made.{" "}
              <button type="button" className="min-h-11 underline" disabled={remake.isPending} onClick={() => remake.mutate()}>Try again</button>
            </span>
          )}
        </Alert>
      )}
      {remake.isError && <Alert variant="destructive">{toFailure(remake.error).message}</Alert>}
      {video.url && <VideoPlayer src={video.url} label="Preview of your video" />}
      {video.isError && <Alert variant="destructive">The preview could not be loaded. <button type="button" className="underline" onClick={() => video.refetch()}>Try again</button></Alert>}
      <p className="text-lg">{story.milestoneText}</p>
      {!story.sentencePublic && <Alert>Visitors do not see this sentence, because it names a private person or because everybody is private.</Alert>}

      <Card>
        <CardHeader><CardTitle>Share</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <QRCode url={storyUrl} size={140} label="QR code that opens the public story page" />
          <p className="break-all text-sm">{storyUrl}</p>
          <div className="flex flex-wrap gap-2">
            <ShareButton url={storyUrl} label="Share link" />
            <CopyButton text={storyUrl} label="Copy link" />
            <a href={storyUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center px-3 text-sm font-semibold underline">Open public page</a>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Who is public?</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {story.people.length === 0 && <p className="text-muted">You said that nobody can be recognised in this story.</p>}
          {story.people.map((p) => (
            <div key={p.id} className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p><span className="font-semibold">{p.name}</span>{p.role && `, ${p.role}`}</p>
                <ConsentChoice personName={p.name} value={p.consentPublic} disabled={p.id in consent.saving} onChange={(v) => consent.setConsent(p.id, v)} />
              </div>
              {p.id in consent.saving && <p role="status" className="text-sm">Saving…</p>}
              {consent.failed[p.id] && (
                <Alert variant="destructive">
                  Not saved. {p.name} is still {p.consentPublic ? "public" : "private"}. {consent.failed[p.id].message}
                </Alert>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Delete story</CardTitle></CardHeader>
        <CardContent>
          <Button variant="destructive" onClick={() => setConfirming(true)}>Delete my story</Button>
        </CardContent>
      </Card>
      <Dialog open={confirming} onClose={() => setConfirming(false)} title="Delete this story?">
        <p className="mb-4 text-sm">This removes the voice, the clip, the video, the sentence and all names from our server. The certificate stays.</p>
        {remove.isError && <Alert variant="destructive" className="mb-4">Not deleted. {toFailure(remove.error).message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setConfirming(false)}>Keep it</Button>
          <Button variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate()}>{remove.isPending ? "Deleting…" : "Delete story"}</Button>
        </div>
      </Dialog>
    </>
  );
}
