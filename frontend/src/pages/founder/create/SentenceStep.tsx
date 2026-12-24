import { StepFrame } from "../../../components/founder/steps";
import { Field } from "../../../components/ui/Field";
import { TextArea } from "../../../components/ui/Input";
import { MAX_SENTENCE, MIN_SENTENCE, privateNamesIn } from "../../../lib/storyRules";
import { listNames } from "../visitors";
import type { StepProps } from "./steps";

export function SentenceStep({ draft, change }: StepProps) {
  const named = privateNamesIn(draft.sentence, draft.people);
  return (
    <StepFrame
      title="Say it in one sentence"
      guide={
        <>
          <p>This sentence stands under your video in large letters. Everybody can read it.</p>
          <p>Do not write the name or nickname of a person who wants to stay private.</p>
        </>
      }
    >
      <Field
        label="What happened?"
        hint="For example: 24 people finished our first tailoring course."
        error={named.length > 0 ? `Your sentence names ${listNames(named)}, who chose private. Take the name out.` : null}
      >
        <TextArea
          rows={5}
          value={draft.sentence}
          maxLength={MAX_SENTENCE}
          // The server takes one line only.
          onChange={(e) => change({ sentence: e.target.value.replace(/\s*[\r\n]+\s*/g, " ") })}
          className="font-serif !text-xl"
        />
      </Field>
      <p className="mt-1.5 text-base text-ink-soft">
        {draft.sentence.length} of {MAX_SENTENCE} characters. At least {MIN_SENTENCE}.
      </p>
    </StepFrame>
  );
}
