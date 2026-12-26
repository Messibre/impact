import { RecorderField } from "../../../components/founder/Recorder";
import { StepFrame } from "../../../components/founder/steps";
import { useMediaSeconds } from "../../../components/founder/useMediaSeconds";
import { Notice } from "../../../components/ui/Notice";
import { formatSeconds } from "../../../lib/format";
import { MAX_SECONDS } from "../../../lib/storyRules";
import type { StepProps } from "./steps";

export function ClipStep({ draft, change, onBusy }: StepProps & { onBusy: (busy: boolean) => void }) {
  const voice = useMediaSeconds(draft.voice);
  return (
    <StepFrame
      title="Show it with a clip or a photo"
      guide={
        <>
          <Notice kind="care" title="Faces are not blurred">
            Everybody you film can be recognised. Ask them before you record.
          </Notice>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>People hear your voice recording. The sound of the clip is not used.</li>
            <li>
              The video is as long as your voice
              {voice !== null && `, ${formatSeconds(Math.min(voice, MAX_SECONDS))}`}. A shorter clip stays on its last picture. A longer clip is
              cut at the end.
            </li>
            <li>A photo stands still while your voice plays.</li>
          </ul>
        </>
      }
    >
      <RecorderField kind="video" file={draft.clip} onFile={(clip) => change({ clip })} onBusy={onBusy} />
    </StepFrame>
  );
}
