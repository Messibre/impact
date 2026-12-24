import { forwardRef, useEffect, useRef, useState } from "react";
import { useObjectUrl } from "../../hooks/useFounder";
import { RecorderProblem, useRecorder } from "../../hooks/useRecorder";
import { formatSeconds } from "../../lib/format";
import { mediaSeconds } from "../../lib/mediaSeconds";
import { clipProblem, isPhoto, MAX_SECONDS, MIN_VOICE_SECONDS, voiceProblem } from "../../lib/storyRules";
import { Button, buttonClass } from "../ui/Button";
import { Notice } from "../ui/Notice";
import { Waiting } from "../ui/Waiting";
import { useMediaSeconds } from "./useMediaSeconds";

type Kind = "audio" | "video";

const WORDS = {
  audio: {
    device: "microphone",
    record: "Record your voice",
    choose: "Choose a sound file",
    other: "Choose another sound file",
    result: "Your recording",
    accept: "audio/*",
  },
  video: {
    device: "camera",
    record: "Record a clip",
    choose: "Choose a video or photo",
    other: "Choose another video or photo",
    result: "Your clip",
    accept: "video/*,image/jpeg,image/png,image/webp",
  },
};

const recorderProblemText = (kind: Kind, problem: RecorderProblem): string => {
  const { device } = WORDS[kind];
  return {
    denied: `This page may not use your ${device}. Allow it in your browser settings and try again, or choose a file instead.`,
    "no-device": `We found no ${device} on this device. Please choose a file instead.`,
    "in-use": `Your ${device} is used by another app. Close that app and try again.`,
    unsupported: "This browser cannot record. Please choose a file instead.",
    failed: "The recording did not work. Please try again, or choose a file instead.",
  }[problem];
};

/** Live picture of the camera while recording. */
function CameraPreview({ stream }: { stream: MediaStream }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    ref.current!.srcObject = stream;
    void ref.current!.play()?.catch(() => undefined);
  }, [stream]);
  return <video ref={ref} muted playsInline aria-label="Live picture of your camera" className="h-[42svh] w-full bg-ink-deep object-contain" />;
}

function Result({ kind, file, url }: { kind: Kind; file: File; url: string }) {
  if (kind === "audio") return <audio controls src={url} aria-label="Your voice recording" className="w-full" />;
  const look = "mx-auto max-h-[45svh] w-auto max-w-full";
  if (isPhoto(file)) return <img src={url} alt="The photo you chose" className={look} />;
  return <video controls muted playsInline preload="metadata" src={`${url}#t=0.1`} aria-label="Your clip, without sound" className={look} />;
}

interface RecorderFieldProps {
  kind: Kind;
  file: File | null;
  onFile: (file: File) => void;
  onBusy: (busy: boolean) => void;
}

/** Record, listen or look, record again, or choose a file. */
export function RecorderField({ kind, file, onFile, onBusy }: RecorderFieldProps) {
  const words = WORDS[kind];
  const [problem, setProblem] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  // The recording before the current one. A second try is not always the better one.
  const [other, setOther] = useState<File | null>(null);
  const url = useObjectUrl(file);
  const seconds = useMediaSeconds(file);
  const result = useRef<HTMLDivElement>(null);
  const stop = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const refusal = useRef<HTMLDivElement>(null);
  const delivered = useRef(false);

  const use = (next: File) => {
    delivered.current = true;
    setOther(file);
    onFile(next);
  };
  const accept = (candidate: File, length: number | null) => {
    const reason = kind === "audio" ? voiceProblem(candidate, length) : clipProblem(candidate);
    setProblem(reason);
    if (!reason) use(candidate);
  };
  const recorder = useRecorder(kind, MAX_SECONDS, accept);
  const recording = recorder.state === "recording";
  const busy = recording || recorder.state === "asking" || checking;

  useEffect(() => {
    onBusy(busy);
    return () => onBusy(false);
  }, [busy]);
  useEffect(() => {
    if (recorder.problem) setProblem(recorderProblemText(kind, recorder.problem));
  }, [recorder.problem]);
  useEffect(() => {
    if (!recording) return;
    stop.current?.focus({ preventScroll: true });
    // The camera picture and the stop button must both be on the screen.
    if (kind === "video") panel.current?.scrollIntoView({ block: "start" });
  }, [recording]);
  // The stop button is gone. Without this the focus would be lost.
  useEffect(() => {
    if (problem && !busy) refusal.current?.focus();
  }, [problem, busy]);
  useEffect(() => {
    if (delivered.current && url) result.current?.focus();
    delivered.current = false;
  }, [url]);

  const choose = async (chosen: File) => {
    setProblem(null);
    setChecking(true);
    const length = kind === "audio" ? await mediaSeconds(chosen) : null;
    setChecking(false);
    accept(chosen, length);
  };
  const start = () => {
    setProblem(null);
    void recorder.start();
  };

  return (
    <div ref={panel} className="stage -mx-4 overflow-hidden sm:mx-0">
      {recorder.stream && kind === "video" && <CameraPreview stream={recorder.stream} />}
      <div className="flex flex-col items-center gap-5 px-4 py-7 sm:px-8">
        {recording ? (
          <>
            <div role="timer" className="w-full max-w-sm text-center tabular-nums">
              <p className="text-title font-semibold">{formatSeconds(recorder.seconds)}</p>
              <p className="text-stage-soft">
                {kind === "audio" && recorder.seconds < MIN_VOICE_SECONDS
                  ? `Speak for at least ${MIN_VOICE_SECONDS} seconds`
                  : `${formatSeconds(MAX_SECONDS - Math.floor(recorder.seconds))} left`}
              </p>
              <div aria-hidden className="mt-3 h-1.5 overflow-hidden rounded-full bg-stage-line">
                <div className="h-full bg-white" style={{ width: `${(recorder.seconds / MAX_SECONDS) * 100}%` }} />
              </div>
            </div>
            <RoundButton ref={stop} onClick={recorder.stop} mark="stop">
              Stop recording
            </RoundButton>
          </>
        ) : recorder.state === "asking" ? (
          <Waiting className="py-6">Please allow the {words.device} when your phone asks.</Waiting>
        ) : checking ? (
          <Waiting className="py-6">Opening your file</Waiting>
        ) : (
          <>
            {problem && (
              <div ref={refusal} tabIndex={-1} className="w-full">
                <Notice kind="stop">
                  {problem}
                  {file && " Your earlier one is still here."}
                </Notice>
              </div>
            )}
            {file && url ? (
              <>
                <div ref={result} tabIndex={-1} role="group" aria-label={words.result} className="w-full space-y-3">
                  <p className="text-center font-semibold">
                    {kind === "video" && isPhoto(file) ? "Your photo" : words.result}
                    {seconds !== null && `, ${formatSeconds(seconds)} long`}
                  </p>
                  <Result kind={kind} file={file} url={url} />
                  {seconds !== null && kind === "audio" && Math.floor(seconds) > MAX_SECONDS && (
                    <p className="text-center">Only the first {MAX_SECONDS} seconds are used.</p>
                  )}
                </div>
                <div className="flex w-full flex-col items-stretch justify-center gap-3 sm:flex-row sm:flex-wrap">
                  <Button variant="stage" onClick={start}>
                    {kind === "audio" ? "Record again" : "Record a new clip"}
                  </Button>
                  <FileChoice label={words.other} accept={words.accept} onChoose={choose} />
                </div>
                {other && (
                  <div className="w-full border-t border-stage-line pt-4 text-center">
                    <p>Your other one is still here until you go on.</p>
                    <button type="button" className="link-row" onClick={() => use(other)}>
                      Use the other one
                    </button>
                  </div>
                )}
              </>
            ) : (
              <>
                <RoundButton onClick={start} mark="record">
                  {words.record}
                </RoundButton>
                <p className="text-stage-soft">{kind === "audio" ? "3 to 30 seconds" : "Up to 30 seconds"}</p>
                <FileChoice label={words.choose} accept={words.accept} onChoose={choose} />
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

interface RoundButtonProps {
  mark: "record" | "stop";
  onClick: () => void;
  children: string;
}

const RoundButton = forwardRef<HTMLButtonElement, RoundButtonProps>(({ mark, onClick, children }, ref) => (
  <button ref={ref} type="button" onClick={onClick} className="group flex flex-col items-center gap-3 rounded px-4 py-2 text-lg font-semibold">
    <span aria-hidden className="flex h-24 w-24 items-center justify-center rounded-full bg-white group-hover:bg-desk">
      <span className={`bg-stop ${mark === "stop" ? "h-9 w-9 rounded-sm" : "h-12 w-12 rounded-full"}`} />
    </span>
    {children}
  </button>
));

function FileChoice({ label, accept, onChoose }: { label: string; accept: string; onChoose: (file: File) => void }) {
  return (
    <label
      className={`${buttonClass("stage")} relative cursor-pointer !bg-transparent !text-stage-text ring-1 ring-inset ring-stage-soft hover:ring-white has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-white`}
    >
      {label}
      <input
        type="file"
        accept={accept}
        className="sr-only"
        onChange={(e) => {
          const chosen = e.target.files?.[0];
          e.target.value = "";
          if (chosen) onChoose(chosen);
        }}
      />
    </label>
  );
}
