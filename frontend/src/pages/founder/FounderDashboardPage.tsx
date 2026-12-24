import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Navigate, useParams } from "react-router-dom";
import { PageShell } from "../../components/common/PageShell";
import { PasswordForm } from "../../components/founder/PasswordForm";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { Notice } from "../../components/ui/Notice";
import { Waiting } from "../../components/ui/Waiting";
import { useFounderStory } from "../../hooks/useFounder";
import { useLeaveWarning } from "../../hooks/useLeaveWarning";
import { toFailure } from "../../lib/api";
import { isCertificateId } from "../../lib/certificateId";
import { endSession, useSession } from "../../lib/session";
import NotFoundPage from "../NotFoundPage";
import { CreateStory, Risk } from "./create/CreateStory";
import { ManageStory } from "./manage/ManageStory";

export default function FounderDashboardPage() {
  const { certificateId } = useParams();
  if (!isCertificateId(certificateId)) return <NotFoundPage />;
  return <Dashboard key={certificateId} id={certificateId.toLowerCase()} />;
}

const LEAVE: Record<Risk, string> = {
  recording: "Your recording is still running. If you leave now, it is lost.",
  sending: "Your story is still being sent. If you leave now, it may not arrive.",
  "not-kept": "This browser cannot keep your work. If you leave now, everything you made here is gone.",
};

function Dashboard({ id }: { id: string }) {
  const session = useSession(id);
  const queries = useQueryClient();
  const { data, error, isPending, isPaused, refetch, stillWaiting, askAgain } = useFounderStory(id);
  const [risk, setRisk] = useState<Risk | null>(null);
  const [logout, setLogout] = useState<"no" | "asked" | "sure">("no");
  const [loginLater, setLoginLater] = useState(false);
  const [deleted, setDeleted] = useState<{ filesDeleted: boolean } | null>(null);
  const blocker = useLeaveWarning(risk !== null && logout !== "sure");
  const held = blocker.state === "blocked";
  const stay = () => {
    blocker.reset?.();
    setLogout("no");
  };

  // Only after the leave warning is off, otherwise it would hold back the way to the login page.
  useEffect(() => {
    if (logout === "sure") endSession(id, queries);
  }, [logout]);
  useEffect(() => {
    if (!risk && held) blocker.reset?.();
  }, [risk, held]);
  useEffect(() => {
    if (session === "active") setLoginLater(false);
  }, [session]);

  if (session === "none") return <Navigate to={`/upload/${id}`} replace />;
  const reread = async () => {
    const fresh = await refetch();
    return fresh.isError ? null : (fresh.data ?? null);
  };
  const creating = !!data && !data.story;

  return (
    <PageShell
      title="Your story | Proof of Impact"
      action={
        <Button variant="quiet" className="!px-0" onClick={() => setLogout(risk ? "asked" : "sure")}>
          Log out
        </Button>
      }
    >
      {loginLater && (
        <div className="mx-auto max-w-page px-4 pb-4 sm:px-6">
          <Notice kind="care" title="Your login ended" action={<Button onClick={() => setLoginLater(false)}>Log in</Button>}>
            You can go on working here. Log in again before you send your story.
          </Notice>
        </div>
      )}
      {data?.story ? (
        <ManageStory id={id} view={data} story={data.story} stillWaiting={stillWaiting} askAgain={askAgain} reread={reread} onDeleted={setDeleted} />
      ) : data ? (
        <CreateStory id={id} loggedIn={session === "active"} askLogin={() => setLoginLater(false)} reload={refetch} onRisk={setRisk} deleted={deleted} />
      ) : (
        <div className="mx-auto max-w-page space-y-5 px-4 pt-4 sm:px-6">
          <h1 className="text-title">Your story</h1>
          {session === "expired" ? (
            <p>Please log in to open your story.</p>
          ) : isPaused ? (
            <Notice kind="care">You are offline. Your story opens as soon as the internet is back.</Notice>
          ) : isPending ? (
            <Waiting>Loading your story</Waiting>
          ) : (
            <Notice kind="stop" title="Your story could not be loaded" action={<Button onClick={() => refetch()}>Try again</Button>}>
              {toFailure(error).message}
            </Notice>
          )}
        </div>
      )}
      <Dialog
        open={session === "expired" && !loginLater}
        onClose={() => (creating ? setLoginLater(true) : endSession(id, queries))}
        title="Please log in again"
      >
        <p className="mb-4">Your login ended. Everything on this page is still here.</p>
        <PasswordForm certificateId={id} onDone={() => refetch()} />
      </Dialog>
      <Dialog open={!!risk && (held || logout === "asked")} onClose={stay} title="Leave this page?">
        <p>{risk && LEAVE[risk]}</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Button onClick={stay}>Stay here</Button>
          <Button variant="outline" onClick={() => (held ? blocker.proceed?.() : setLogout("sure"))}>
            {held ? "Leave" : "Log out"}
          </Button>
        </div>
      </Dialog>
    </PageShell>
  );
}
