import { ReactNode } from "react";

/** Said in place of the video. It never says why: the reason could be a private person. */
export const NO_PUBLIC_VIDEO = "There is no public video for this story right now.";

export function FromFounder() {
  return (
    <p className="mt-5 border-t border-stage-line pt-4 text-base text-stage-soft">
      This part comes from the founder of the workshop. It is not in the public record.
    </p>
  );
}

interface PublicStoryProps {
  /** The player, or a message why there is none. */
  video: ReactNode;
  sentence: string;
  /** Only people who are public. */
  people: { name: string; role: string | null }[];
  /** The sentence is the title of the public page. */
  as?: "h1" | "h2" | "h3" | "p";
  children?: ReactNode;
  className?: string;
}

/**
 * The founder's part, exactly as visitors see it. The public page and the
 * founder's preview both use this, so the preview cannot promise something else.
 */
export function PublicStory({ video, sentence, people, as: Sentence = "p", children, className = "" }: PublicStoryProps) {
  return (
    <article className={`stage overflow-hidden ${className}`}>
      {video}
      <div className="px-5 py-6 sm:px-8 sm:py-7">
        <p className="text-base text-stage-soft">Told by the founder</p>
        {sentence && <Sentence className="mt-1 text-balance font-serif text-title font-semibold">{sentence}</Sentence>}
        {people.length > 0 && (
          <p className="mt-4 text-stage-soft">
            With{" "}
            {people.map((p, i) => (
              <span key={i}>
                {i > 0 && (i === people.length - 1 ? " and " : ", ")}
                <span className="font-semibold text-stage-text">{p.name}</span>
                {p.role && ` (${p.role})`}
              </span>
            ))}
          </p>
        )}
        {children}
      </div>
    </article>
  );
}
