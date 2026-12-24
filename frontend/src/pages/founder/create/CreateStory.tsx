import { useEffect, useState } from "react";
import { StepBar, StepNav, STEPS } from "../../../components/founder/steps";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { Notice } from "../../../components/ui/Notice";
import { Waiting } from "../../../components/ui/Waiting";
import { useDraft } from "../../../hooks/useDraft";
import { useSendStory } from "../../../hooks/useFounder";
import { Failure, toFailure } from "../../../lib/api";
import { draftProblems, MIN_SENTENCE } from "../../../lib/storyRules";
import { CheckStep } from "./CheckStep";
import { ClipStep } from "./ClipStep";
import { PeopleStep } from "./PeopleStep";
import { SentenceStep } from "./SentenceStep";
import { VoiceStep } from "./VoiceStep";

/** What would be lost if the page closed now. */
export type Risk = "recording" | "sending" | "not-kept";

const NEXT = ["Next: a clip or a photo.", "Next: one sentence.", "Next: the people in your story.", "Next: check everything.", "Everything is ready to send."];

interface CreateStoryProps {
  id: string;
  loggedIn: boolean;
  askLogin: () => void;
  /** Loads the page again after sending, if that did not work by itself. */
  reload: () => void;
  onRisk: (risk: Risk | null) => void;
  /** Set when he comes here because he just deleted his story. */
  deleted: { filesDeleted: boolean } | null;
}

export function CreateStory({ id, loggedIn, askLogin, reload, onRisk, deleted }: CreateStoryProps) {
  const { draft, change, restored, kept, discard, close } = useDraft(id);
  const send = useSendStory(id);
  const [busy, setBusy] = useState(false);
  const [goneOn, setGoneOn] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  // A new number opens the step from its beginning.
  const [round, setRound] = useState(0);

  const risk: Risk | null = busy ? "recording" : send.isPending ? "sending" : kept ? null : "not-kept";
  useEffect(() => {
    onRisk(risk);
    return () => onRisk(null);
  }, [risk]);

  if (!draft) return <Waiting>Looking for unfinished work on this phone</Waiting>;
  if (send.isSuccess) {
    return (
      <Notice title="Your story has arrived" action={<Button onClick={reload}>Open my story</Button>}>
        The server has everything. This page opens your story as soon as it can be loaded.
      </Notice>
    );
  }

  const step = Math.min(Math.max(draft.step, 0), STEPS.length - 1);
  const problems = draftProblems(draft);
  const inOrder = [problems.voice, problems.clip, problems.sentence, problems.people];
  const firstProblem = inOrder.findIndex(Boolean);
  const reachable = firstProblem === -1 ? STEPS.length - 1 : firstProblem;
  const blocked = reachable <= step && firstProblem !== -1;
  const locked = busy || send.isPending;
  const open = (next: number) => {
    setGoneOn(true);
    send.reset();
    change({ step: next });
  };
  const submit = () => (loggedIn ? send.mutate(draft, { onSuccess: close }) : askLogin());
  const last = step === STEPS.length - 1;
  const percent = Math.round(send.progress * 100);

  const status = busy ? (
    "Finish the recording first."
  ) : send.isPending ? (
    send.isPaused ? (
      "You are offline. We send your story as soon as the internet is back. Keep this page open."
    ) : (
      <Sending percent={percent} kept={kept} />
    )
  ) : blocked ? (
    <>
      {/* The sentence step already says next to the field which name is in it. */}
      {step === 2 && draft.sentence.trim().length >= MIN_SENTENCE ? "Take the private name out first." : inOrder[reachable]}
      {reachable < step && (
        <button type="button" className="link-row !flex" onClick={() => open(reachable)}>
          Go to step {reachable + 1}, {STEPS[reachable]}
        </button>
      )}
    </>
  ) : send.isError ? null : last ? (
    "Everything is ready to send. We then make the video, which can take a few minutes."
  ) : (
    NEXT[step]
  );

  return (
    <>
      <div className="mx-auto max-w-page space-y-5 px-4 sm:px-6">
        <StepNav current={step} reachable={reachable} locked={locked} onOpen={open} />
        {!kept && (
          <Notice kind="care" title="This browser cannot keep your work">
            Please stay on this page until your story is sent. If you close it, everything here is gone.
          </Notice>
        )}
        {deleted && !goneOn && (
          <Notice title="Your story was deleted">
            The certificate is unchanged. You can tell a new story here.
            {!deleted.filesDeleted && " Some files could not be removed yet. The server tries again by itself. Nobody can open them."}
          </Notice>
        )}
        {restored && !goneOn && (
          <Notice
            title="Your unfinished story is still here"
            action={
              <button type="button" className="link-row" disabled={locked} onClick={() => setDiscarding(true)}>
                Delete it and start again
              </button>
            }
          >
            It was kept on this phone only. You can go on where you stopped.
          </Notice>
        )}
        <div key={`${step}-${round}`} className="pt-1">
          {step === 0 && <VoiceStep draft={draft} change={change} onBusy={setBusy} />}
          {step === 1 && <ClipStep draft={draft} change={change} onBusy={setBusy} />}
          {step === 2 && <SentenceStep draft={draft} change={change} />}
          {step === 3 && <PeopleStep draft={draft} change={change} />}
          {last && <CheckStep draft={draft} locked={locked} onOpen={open} />}
        </div>
      </div>
      <StepBar
        step={step}
        status={status}
        locked={locked}
        onBack={() => open(step - 1)}
        message={last && send.isError && <NotSent failure={toFailure(send.error)} loggedIn={loggedIn} />}
      >
        {last ? (
          <Button size="lg" className="flex-1 lg:min-w-60" disabled={blocked || locked} onClick={submit}>
            {send.isPending ? "Sending…" : send.isError ? "Send again" : "Send story"}
          </Button>
        ) : (
          <Button size="lg" className="flex-1 lg:min-w-60" disabled={blocked || locked} onClick={() => open(step + 1)}>
            Continue
          </Button>
        )}
      </StepBar>
      <Dialog open={discarding} onClose={() => setDiscarding(false)} title="Delete your unfinished story?">
        <p>This deletes the recordings, the sentence and the names from this phone. Nobody can bring them back.</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Button
            variant="danger"
            onClick={() => {
              setDiscarding(false);
              setRound(round + 1);
              void discard();
            }}
          >
            Delete and start again
          </Button>
          <Button variant="outline" onClick={() => setDiscarding(false)}>
            Keep it
          </Button>
        </div>
      </Dialog>
    </>
  );
}

const STANDS_STILL_MS = 20_000;

function Sending({ percent, kept }: { percent: number; kept: boolean }) {
  const [still, setStill] = useState(false);
  useEffect(() => {
    setStill(false);
    const timer = setTimeout(() => setStill(true), STANDS_STILL_MS);
    return () => clearTimeout(timer);
  }, [percent]);
  return (
    <>
      {/* The number changes too often to be read aloud each time. */}
      <span className="sr-only">Sending your story. Keep this page open.</span>
      <span aria-hidden className="tabular-nums">
        {percent < 100 ? `${percent}% sent. Keep this page open.` : "100% sent. The server is checking your files. Keep this page open."}
      </span>
      <span
        role="progressbar"
        aria-label="Sending"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-2 block h-2 overflow-hidden rounded-full bg-hair lg:w-96"
      >
        <span className="block h-full bg-ink" style={{ width: `${percent}%` }} />
      </span>
      {still && (
        <span className="mt-2 block">
          {percent < 100 ? "Your internet is very slow or gone. We are still trying." : "The answer takes longer than usual."}
          {kept && " If nothing moves, you can load this page again and send again. Your work is kept on this phone."}
        </span>
      )}
    </>
  );
}

function NotSent({ failure, loggedIn }: { failure: Failure; loggedIn: boolean }) {
  const { status, message } = failure;
  if (status === 401) {
    return (
      <Notice kind="care" title={loggedIn ? "You are logged in again" : "Your login ended"}>
        {loggedIn ? "Everything is still here. Press the button to send your story." : "Everything is still here. Log in, then send your story again."}
      </Notice>
    );
  }
  const [title, help] =
    status === null
      ? ["The connection broke", "Everything is still here. Send it again when you have internet. A story that already arrived is not sent twice."]
      : status === 413
        ? ["Your files are too large", "Each file can have at most 50 MB. Go back and record a shorter clip, or choose a photo."]
        : status >= 500
          ? ["The server has a problem", "Everything is still here. Please send it again in a few minutes."]
          : ["The server did not take your story", `${message} Everything is still here. You can change it and send it again.`];
  return (
    <Notice kind="stop" title={title}>
      {help}
    </Notice>
  );
}
