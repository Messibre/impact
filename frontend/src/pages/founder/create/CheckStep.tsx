import { ReactNode } from "react";
import { DraftPlayer } from "../../../components/founder/DraftPlayer";
import { StepFrame } from "../../../components/founder/steps";
import { useMediaSeconds } from "../../../components/founder/useMediaSeconds";
import { VisitorView } from "../../../components/founder/VisitorView";
import type { Draft } from "../../../lib/draft";
import { formatSeconds } from "../../../lib/format";
import { isPhoto } from "../../../lib/storyRules";
import { draftForVisitors, listNames } from "../visitors";

export function CheckStep({ draft, locked, onOpen }: { draft: Draft; locked: boolean; onOpen: (step: number) => void }) {
  const seen = draftForVisitors(draft);
  const voice = useMediaSeconds(draft.voice);
  const names = listNames(seen.hiddenNames);
  const row = (step: number, label: string, value: ReactNode) => (
    <div className="flex items-center justify-between gap-4 py-2">
      <div className="min-w-0">
        <dt className="text-base text-ink-soft">{label}</dt>
        <dd className="[overflow-wrap:anywhere]">{value}</dd>
      </div>
      <dd className="shrink-0">
        <button type="button" className="link-row disabled:opacity-55" disabled={locked} aria-label={`Change: ${label}`} onClick={() => onOpen(step)}>
          Change
        </button>
      </dd>
    </div>
  );

  return (
    <StepFrame title="Check what everybody will see">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-12">
        <section className="min-w-0">
          <h2 className="mb-3 text-heading">What visitors will see</h2>
          <VisitorView
            video={seen.videoPublic && draft.voice && draft.clip ? <DraftPlayer voice={draft.voice} clip={draft.clip} /> : null}
            sentence={seen.sentence}
            people={seen.people}
          />
          {seen.videoPublic && (
            <p className="mt-3 text-base text-ink-soft">Your phone plays the voice and the clip together here. The finished video is made after you send it.</p>
          )}
        </section>
        <div className="space-y-8">
          <section>
            <h2 className="text-heading">What stays hidden</h2>
            {seen.videoPublic ? (
              <p className="mt-1">Nothing. Everybody can watch the video, read the sentence{seen.people.length > 0 && " and the names"}, and keep a copy.</p>
            ) : (
              <ul className="mt-1 list-disc space-y-1.5 pl-5">
                <li>
                  The video, because {names} {seen.hiddenNames.length === 1 ? "is" : "are"} private. Only you can watch it after you log in.
                </li>
                <li>
                  The {seen.hiddenNames.length === 1 ? "name" : "names"} {names}.
                </li>
                {!seen.sentence && <li>The sentence, because nobody in the story is public.</li>}
              </ul>
            )}
          </section>
          <section>
            <h2 className="text-heading">Your story</h2>
            <dl className="mt-1 divide-y divide-hair border-y border-hair">
              {row(0, "Voice", voice === null ? "Recorded" : `${formatSeconds(voice)} long`)}
              {row(1, "Clip", draft.clip && isPhoto(draft.clip) ? "A photo" : "A clip without its sound")}
              {row(2, "Sentence", draft.sentence)}
              {row(
                3,
                "People",
                draft.people.length
                  ? draft.people.map((p) => (
                      <span key={p.key} className="block">
                        {p.name}: {p.consentPublic ? "public" : "private"}
                      </span>
                    ))
                  : "Nobody can be recognised"
              )}
            </dl>
          </section>
        </div>
      </div>
    </StepFrame>
  );
}
