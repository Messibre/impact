import { Link, useParams } from "react-router-dom";
import { ShareButton } from "../../components/common/CopyButton";
import { ProofPanel } from "../../components/common/ProofPanel";
import { VideoPlayer } from "../../components/common/VideoPlayer";
import { Button } from "../../components/ui/Button";
import { Card, CardContent } from "../../components/ui/Card";
import { useStory } from "../../hooks/useStory";
import { mediaUrl, toFailure } from "../../lib/api";
import { isCertificateId } from "../../lib/certificateId";

export default function StoryPage() {
  const { certificateId } = useParams();
  return (
    <main className="mx-auto max-w-4xl px-4 py-10 sm:py-14">
      {isCertificateId(certificateId) ? <Story certificateId={certificateId.toLowerCase()} /> : <NotFound />}
    </main>
  );
}

function NotFound({ certificateId }: { certificateId?: string }) {
  return (
    <Card>
      <CardContent className="space-y-3 py-10 text-center">
        <h1 className="text-2xl font-bold">We do not know this certificate</h1>
        {certificateId ? (
          <p>
            You used a transaction number. <Link className="underline" to={`/story/${certificateId}`}>Open the certificate that belongs to it.</Link>
          </p>
        ) : (
          <p className="text-muted">Please check the link. A certificate ID starts with 0x and has 66 characters.</p>
        )}
        <Link to="/" className="inline-flex min-h-11 items-center underline">Go to the start page</Link>
      </CardContent>
    </Card>
  );
}

function Story({ certificateId }: { certificateId: string }) {
  const { data, error, isPending, refetch, stillWaiting } = useStory(certificateId);
  if (isPending) return <p role="status">Loading the story…</p>;
  if (!data) {
    const failure = toFailure(error);
    if (failure.status === 404) return <NotFound certificateId={(failure.data as { certificateId?: string } | null)?.certificateId} />;
    return (
      <Card>
        <CardContent className="space-y-3 py-10 text-center">
          <h1 className="text-2xl font-bold">The story could not be loaded</h1>
          <p role="alert">{failure.message}</p>
          <Button onClick={() => refetch()}>Try again</Button>
        </CardContent>
      </Card>
    );
  }
  const { certificate, story, storyStatus } = data;
  return (
    <>
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">{certificate.sdgIndicator} milestone</h1>
          <p className="mt-1 text-muted">{certificate.region}</p>
        </div>
        <ShareButton url={`${window.location.origin}/story/${certificateId}`} label="Share this story" />
      </header>
      <div className="grid gap-6 md:grid-cols-3">
        <div className="space-y-4 md:col-span-2">
          {storyStatus === "ready" && story.generatedClipUrl ? (
            <VideoPlayer src={mediaUrl(story.generatedClipUrl)} label="Story video with voice" />
          ) : (
            <Card>
              <CardContent className="py-12 text-center text-muted" role="status">
                {storyStatus === "generating"
                  ? stillWaiting
                    ? "The video takes longer than usual. Please come back later."
                    : "The video is being made. This page shows it when it is ready."
                  : storyStatus === "not_started"
                    ? "There is no story on this page right now."
                    : "There is no public video for this story right now."}
              </CardContent>
            </Card>
          )}
          {story.milestoneText && <p className="text-lg font-medium">{story.milestoneText}</p>}
          {story.visiblePeople.length > 0 && (
            <section>
              <h2 className="font-bold">People in this story</h2>
              <ul>{story.visiblePeople.map((p, i) => <li key={i}>{p.name}{p.role && `, ${p.role}`}</li>)}</ul>
            </section>
          )}
        </div>
        <ProofPanel certificate={certificate} />
      </div>
    </>
  );
}
