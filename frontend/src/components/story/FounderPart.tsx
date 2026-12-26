import type { StoryView } from "../../hooks/useStory";
import { mediaUrl } from "../../lib/api";
import { FromFounder, NO_PUBLIC_VIDEO, PublicStory } from "../common/PublicStory";
import { VideoPlayer } from "../common/VideoPlayer";
import { Waiting } from "../ui/Waiting";

/** The dark stage: what the founder tells, or a calm word when there is nothing to show. */
export function FounderPart({ view: { story, storyStatus }, stillWaiting }: { view: StoryView; stillWaiting: boolean }) {
  const ready = storyStatus === "ready" && !!story.generatedClipUrl;
  const generating = storyStatus === "generating";
  const video = ready ? (
    <VideoPlayer src={mediaUrl(story.generatedClipUrl!)} label="Story video with the founder's voice" />
  ) : (
    <div className={`flex flex-col justify-center bg-ink-deep px-5 py-8 sm:px-8 ${generating ? "min-h-60" : ""}`}>
      {generating && !stillWaiting ? (
        <Waiting>The video is being made. If everybody in it is public, it appears here by itself.</Waiting>
      ) : (
        <p role="status">
          {generating
            ? "The video takes longer than usual. Please come back later."
            : storyStatus === "not_started"
              ? "There is no story on this page right now. You can still read the certificate."
              : NO_PUBLIC_VIDEO}
        </p>
      )}
    </div>
  );
  return (
    // On a phone the video leaves room for the first lines of the sentence.
    <div className="max-sm:[&_video]:max-h-[56svh]">
      {ready || story.milestoneText || story.visiblePeople.length > 0 ? (
        <PublicStory video={video} sentence={story.milestoneText} people={story.visiblePeople} as="h1" className="shadow-sheet">
          <FromFounder />
        </PublicStory>
      ) : (
        <div className="stage shadow-sheet">{video}</div>
      )}
      {/* Tells people who cannot see it that the waiting is over. */}
      <p role="status" className="sr-only">
        {ready && "The video is ready."}
      </p>
    </div>
  );
}
