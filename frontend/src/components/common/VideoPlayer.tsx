import { Play } from "lucide-react";
import { useRef, useState } from "react";

/**
 * Waits for the visitor, then plays with sound. Upright phone videos stay
 * upright, and no part is cut off.
 */
export function VideoPlayer({ src, label, className = "" }: { src: string; label: string; className?: string }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  if (failedSrc === src) {
    return (
      <div role="alert" className={`px-5 py-10 text-center ${className}`}>
        <p>This video could not be loaded.</p>
        <button type="button" className="link-row" onClick={() => setFailedSrc(null)}>
          Try again
        </button>
      </div>
    );
  }
  return (
    <div className={`relative flex min-h-60 items-center justify-center bg-ink-deep ${className}`}>
      {/* "#t" asks iPhones to show the first picture instead of an empty box. */}
      <video
        ref={video}
        playsInline
        preload="metadata"
        controls={started}
        src={`${src}#t=0.1`}
        aria-label={label}
        onPlay={() => setStarted(true)}
        onEnded={() => setStarted(false)}
        onError={() => setFailedSrc(src)}
        className="max-h-[70svh] w-auto max-w-full"
      />
      {!started && (
        <button
          type="button"
          onClick={() => {
            const v = video.current!;
            v.muted = false;
            v.currentTime = 0;
            // The browser's own controls stay as the way out if it refuses to start.
            void v.play()?.catch(() => setStarted(true));
          }}
          className="group absolute inset-0 flex items-end justify-center pb-6"
        >
          <span className="flex min-h-14 items-center gap-3 rounded-full bg-white py-2 pl-3 pr-6 text-lg font-semibold text-ink group-hover:bg-desk">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-ink text-white">
              <Play size={20} fill="currentColor" aria-hidden />
            </span>
            Play with sound
          </span>
        </button>
      )}
    </div>
  );
}
