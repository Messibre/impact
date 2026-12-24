import { useEffect, useRef, useState } from "react";
import { useObjectUrl } from "../../hooks/useFounder";
import { RecorderProblem, useRecorder } from "../../hooks/useRecorder";
import { formatSeconds } from "../../lib/format";
import { mediaSeconds } from "../../lib/mediaSeconds";
import { clipProblem, isPhoto, MAX_SECONDS, voiceProblem } from "../../lib/storyRules";
import { Button } from "../ui/Button";

export const recorderProblemText = (kind: "audio" | "video", problem: RecorderProblem): string => {
  const device = kind === "audio" ? "microphone" : "camera";
  return {
    denied: `This page may not use your ${device}. Allow it in your browser settings, or choose a file instead.`,
    "no-device": `We found no ${device} on this device. Please choose a file instead.`,
    "in-use": `Your ${device} is used by another app. Close that app and try again.`,
    unsupported: "This browser cannot record. Please choose a file instead.",
    failed: "The recording did not work. Please try again, or choose a file instead.",
  }[problem];
};

/** Live picture of the camera while recording. */
export function CameraPreview({ stream, className }: { stream: MediaStream; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    ref.current!.srcObject = stream;
    void ref.current!.play()?.catch(() => undefined);
  }, [stream]);
  return <video ref={ref} muted playsInline aria-label="Camera preview" className={className} />;
}

interface RecorderFieldProps {
  kind: "audio" | "video";
  file: File | null;
  onFile: (file: File | null) => void;
  onBusy: (busy: boolean) => void;
}

/** Record, listen or look, record again, or choose a file. */
export function RecorderField({ kind, file, onFile, onBusy }: RecorderFieldProps) {
  const [problem, setProblem] = useState<string | null>(null);
  const url = useObjectUrl(file);
  const accept = (candidate: File, seconds: number | null) => {
    const reason = kind === "audio" ? voiceProblem(candidate, seconds) : clipProblem(candidate);
    setProblem(reason);
    if (!reason) onFile(candidate);
  };
  const recorder = useRecorder(kind, MAX_SECONDS, accept);
  const busy = recorder.state === "recording" || recorder.state === "asking";
  useEffect(() => onBusy(busy), [busy]);

  return (
    <div className="space-y-3">
      {recorder.stream && kind === "video" && <CameraPreview stream={recorder.stream} className="max-h-80 rounded-lg bg-black" />}
      {url && !busy && kind === "audio" && <audio controls src={url} className="w-full" aria-label="Your voice recording" />}
      {url && !busy && kind === "video" && file && isPhoto(file) && <img src={url} alt="The photo you chose" className="max-h-80 rounded-lg" />}
      {url && !busy && kind === "video" && file && !isPhoto(file) && (
        <video controls playsInline src={url} className="max-h-80 rounded-lg bg-black" aria-label="The clip you chose" />
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant={recorder.state === "recording" ? "destructive" : "outline"}
          disabled={recorder.state === "asking"}
          onClick={recorder.state === "recording" ? recorder.stop : recorder.start}
        >
          {recorder.state === "recording"
            ? `Stop (${formatSeconds(recorder.seconds)} of ${formatSeconds(MAX_SECONDS)})`
            : recorder.state === "asking"
              ? "Waiting for permission…"
              : file
                ? "Record again"
                : kind === "audio"
                  ? "Record voice note"
                  : "Record clip"}
        </Button>
        <label className="text-sm">
          <span className="mb-1 block text-muted">{kind === "audio" ? "or choose a sound file" : "or choose a video or photo"}</span>
          <input
            type="file"
            disabled={busy}
            accept={kind === "audio" ? "audio/*" : "video/*,image/jpeg,image/png,image/webp"}
            onChange={async (e) => {
              const chosen = e.target.files?.[0];
              e.target.value = "";
              if (chosen) accept(chosen, kind === "audio" ? await mediaSeconds(chosen) : null);
            }}
          />
        </label>
      </div>
      {(problem || recorder.problem) && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {problem ?? recorderProblemText(kind, recorder.problem!)}
        </p>
      )}
    </div>
  );
}
