import { useEffect, useRef } from "react";
import { VisitorView } from "../../../components/founder/VisitorView";
import { VideoPlayer } from "../../../components/common/VideoPlayer";
import { Button } from "../../../components/ui/Button";
import { Notice } from "../../../components/ui/Notice";
import { Waiting } from "../../../components/ui/Waiting";
import { FounderView, useFounderVideo, useRemakeVideo } from "../../../hooks/useFounder";
import { toFailure } from "../../../lib/api";
import { deleteDraft } from "../../../lib/draft";
import { formatDay } from "../../../lib/format";
import { visibility } from "../visitors";
import { DeleteStory } from "./DeleteStory";
import { PeopleConsent } from "./PeopleConsent";
import { ShareStory } from "./ShareStory";

type Story = NonNullable<FounderView["story"]>;

interface ManageStoryProps {
  /** True when he just sent it, and the page changed under him. */
  arrived: boolean;
  id: string;
  view: FounderView;
  story: Story;
  stillWaiting: boolean;
  askAgain: () => void;
  /** Asks the server again. Resolves to what it says now, or null without an answer. */
  reread: () => Promise<FounderView | null>;
  onDeleted: (result: { filesDeleted: boolean }) => void;
}

export function ManageStory({ arrived, id, view, story, stillWaiting, askAgain, reread, onDeleted }: ManageStoryProps) {
  const { title, why } = visibility(story);
  const visitorsWatch = story.videoPublic && story.video.state === "ready";
  // Kept here, so that a changed choice does not load the video again.
  const video = useFounderVideo(id, story.video.state === "ready");
  const player = <OwnVideo id={id} story={story} video={video} stillWaiting={stillWaiting} askAgain={askAgain} />;

  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (arrived) heading.current!.focus();
  }, []);

  // The story is on the server. Names and recordings of an earlier try must not stay on this phone.
  useEffect(() => void deleteDraft(id), [id]);

  return (
    <div className="mx-auto max-w-page px-4 pt-2 sm:px-6 lg:pt-6">
      <header className="max-w-3xl">
        <h1 ref={heading} tabIndex={-1} className="text-display">{title}</h1>
        <p className="mt-3 text-lg [overflow-wrap:anywhere]">{why}</p>
        <p className="mt-2 text-base text-ink-soft [overflow-wrap:anywhere]">
          {view.certificate.workshopName}, {view.certificate.region}, {formatDay(view.certificate.milestoneDate)}
        </p>
        <nav aria-label="On this page" className="flex flex-wrap gap-x-6 lg:hidden">
          <a href="#people" className="link-row">
            Who is public
          </a>
          <a href="#share" className="link-row">
            Share
          </a>
          <a href="#delete" className="link-row">
            Delete
          </a>
        </nav>
      </header>
      <div className="mt-6 grid gap-12 lg:mt-10 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-14">
        <div className="min-w-0 space-y-10">
          {!visitorsWatch && (
            <section>
              <h2 className="mb-3 text-heading">Your video</h2>
              <div className="stage">{player}</div>
            </section>
          )}
          <section>
            <h2 className="mb-3 text-heading">What visitors see</h2>
            <VisitorView
              video={visitorsWatch ? player : null}
              instead={story.videoPublic && story.video.state === "making" ? "The video is being made. It appears here by itself." : undefined}
              sentence={story.sentencePublic ? story.milestoneText : ""}
              people={story.people.filter((p) => p.consentPublic).map((p) => ({ name: p.name, role: p.publicRole }))}
            />
            {!story.sentencePublic && (
              <Notice className="mt-3" title="Visitors do not see your sentence">
                <p className="[overflow-wrap:anywhere]">“{story.milestoneText}”</p>
                <p className="mt-1">
                  {story.people.some((p) => p.consentPublic) ? "It names a person who is private." : "Nobody in this story is public."}
                </p>
              </Notice>
            )}
          </section>
        </div>
        <div className="min-w-0 space-y-12">
          <PeopleConsent id={id} story={story} reread={reread} />
          <ShareStory id={id} warning={visitorsWatch ? null : why} />
          <DeleteStory id={id} reread={reread} onDeleted={onDeleted} />
        </div>
      </div>
    </div>
  );
}

interface OwnVideoProps extends Pick<ManageStoryProps, "id" | "story" | "stillWaiting" | "askAgain"> {
  video: ReturnType<typeof useFounderVideo>;
}

function OwnVideo({ id, story, video, stillWaiting, askAgain }: OwnVideoProps) {
  const remake = useRemakeVideo(id);
  const box = "flex min-h-60 flex-col items-start justify-center gap-4 bg-ink-deep px-5 py-8 sm:px-8";

  if (story.video.state === "making") {
    return (
      <div className={box}>
        {stillWaiting ? (
          <>
            <p role="status">This takes longer than usual. Your story is safe on the server.</p>
            <Button variant="stage" onClick={askAgain}>
              Check again
            </Button>
          </>
        ) : (
          <Waiting>We are making your video. This can take a few minutes. You can close this page and come back later.</Waiting>
        )}
      </div>
    );
  }
  if (story.video.state === "failed") {
    return (
      <div className={box}>
        {story.video.reason === "FILES_MISSING" ? (
          <>
            <p>The files of your story are missing on the server.</p>
            <p>You can try to make the video again. If that does not work, delete this story and tell it again.</p>
          </>
        ) : (
          <p>The video could not be made. Your voice and your clip are still on the server.</p>
        )}
        <Button variant="stage" disabled={remake.isPending} onClick={() => remake.mutate()}>
          {remake.isPending ? "Starting…" : "Make the video again"}
        </Button>
        {remake.isPaused && <p role="status">You are offline. We start when the internet is back.</p>}
        {remake.isError && <Notice kind="stop">{toFailure(remake.error).message}</Notice>}
      </div>
    );
  }
  if (video.url) return <VideoPlayer src={video.url} label="Your finished video" />;
  return (
    <div className={box}>
      {video.isError ? (
        <>
          <p role="alert">Your video could not be loaded. {toFailure(video.error).message}</p>
          <Button variant="stage" onClick={() => video.refetch()}>
            Try again
          </Button>
        </>
      ) : video.isPaused ? (
        <p role="status">You are offline. Your video loads when the internet is back.</p>
      ) : (
        <Waiting>Loading your video</Waiting>
      )}
    </div>
  );
}
