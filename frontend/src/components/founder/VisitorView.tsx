import { ReactNode } from "react";
import { FromFounder, NO_PUBLIC_VIDEO, PublicStory } from "../common/PublicStory";

interface VisitorViewProps {
  /** null: visitors get no video. */
  video: ReactNode | null;
  /** Said in place of the video. */
  instead?: string;
  /** Empty when it is hidden. */
  sentence: string;
  people: { name: string; role: string | null }[];
}

/** The founder's part of the public page, with the same words that visitors read there. */
export function VisitorView({ video, instead = NO_PUBLIC_VIDEO, sentence, people }: VisitorViewProps) {
  const stage = video ?? <p className="bg-ink-deep px-5 py-8 sm:px-8">{instead}</p>;
  if (!video && !sentence && people.length === 0) return <div className="stage">{stage}</div>;
  return (
    <PublicStory video={stage} sentence={sentence} people={people}>
      <FromFounder />
    </PublicStory>
  );
}
