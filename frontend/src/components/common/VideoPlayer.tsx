import { useState } from "react";

/** Never starts by itself, so the visitor hears the voice when they press play. Keeps the shape of the video. */
export function VideoPlayer({ src, label }: { src: string; label: string }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (failedSrc === src) {
    return (
      <p role="status" className="rounded-lg bg-primary-soft p-6 text-center text-sm">
        This video could not be loaded.{" "}
        <button type="button" className="min-h-11 font-semibold underline" onClick={() => setFailedSrc(null)}>
          Try again
        </button>
      </p>
    );
  }
  return (
    <video controls playsInline preload="metadata" src={src} aria-label={label} onError={() => setFailedSrc(src)} className="mx-auto max-h-[75vh] max-w-full rounded-lg bg-black" />
  );
}
