import { RecorderField } from "../../../components/founder/Recorder";
import { StepFrame } from "../../../components/founder/steps";
import type { StepProps } from "./steps";

export function VoiceStep({ draft, change, onBusy }: StepProps & { onBusy: (busy: boolean) => void }) {
  return (
    <StepFrame
      title="Tell what happened"
      guide={
        <>
          <p>Speak for 3 to 30 seconds. These questions can help you:</p>
          <ul className="list-disc space-y-1 pl-5 font-serif text-xl leading-snug">
            <li>What did you do in the workshop?</li>
            <li>What can people do now?</li>
            <li>What was the best moment?</li>
          </ul>
        </>
      }
    >
      <RecorderField kind="audio" file={draft.voice} onFile={(voice) => change({ voice })} onBusy={onBusy} />
    </StepFrame>
  );
}
