import { Pause, Play } from "lucide-react";
import { useRef, useState } from "react";
import { useObjectUrl } from "../../hooks/useFounder";
import { isPhoto, MAX_SECONDS } from "../../lib/storyRules";

/**
 * Plays the voice over the clip like the finished video will: without the
 * sound of the clip, as long as the voice, a short clip stays on its last picture.
 */
export function DraftPlayer({ voice, clip }: { voice: File; clip: File }) {
  const voiceUrl = useObjectUrl(voice);
  const clipUrl = useObjectUrl(clip);
  const sound = useRef<HTMLAudioElement>(null);
  const picture = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const atStart = useRef(true);

  const pause = () => {
    sound.current?.pause();
    picture.current?.pause();
    setPlaying(false);
  };
  const end = () => {
    pause();
    atStart.current = true;
  };
  const play = () => {
    if (atStart.current) {
      sound.current!.currentTime = 0;
      if (picture.current) picture.current.currentTime = 0;
      atStart.current = false;
    }
    setFailed(false);
    setPlaying(true);
    void sound.current!.play()?.catch(() => (pause(), setFailed(true)));
    if (picture.current && !picture.current.ended) void picture.current.play()?.catch(() => undefined);
  };

  const look = "max-h-[60svh] w-auto max-w-full";
  return (
    <div className="bg-ink-deep">
      <div className="relative flex min-h-60 items-center justify-center">
        {clipUrl &&
          (isPhoto(clip) ? (
            <img src={clipUrl} alt="Your photo" className={look} />
          ) : (
            <video ref={picture} src={`${clipUrl}#t=0.1`} muted playsInline preload="auto" aria-label="Your clip" className={look} />
          ))}
        {voiceUrl && (
          <audio
            ref={sound}
            src={voiceUrl}
            preload="auto"
            onEnded={end}
            onTimeUpdate={(e) => e.currentTarget.currentTime >= MAX_SECONDS && end()}
          />
        )}
        <button type="button" onClick={playing ? pause : play} className="group absolute inset-0 flex items-end justify-center pb-6">
          <span className="flex min-h-14 items-center gap-3 rounded-full bg-white py-2 pl-3 pr-6 text-lg font-semibold text-ink group-hover:bg-desk">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-ink text-white">
              {playing ? <Pause size={20} fill="currentColor" aria-hidden /> : <Play size={20} fill="currentColor" aria-hidden />}
            </span>
            {playing ? "Pause" : "Play with sound"}
          </span>
        </button>
      </div>
      {failed && (
        <p role="alert" className="px-5 py-3">
          This browser cannot play your voice recording here. You can still send it.
        </p>
      )}
    </div>
  );
}
