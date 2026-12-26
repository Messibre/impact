import { useCallback, useEffect, useRef, useState } from "react";

export type RecorderProblem = "denied" | "no-device" | "in-use" | "unsupported" | "failed";

/**
 * idle       nothing yet
 * asking     the browser is asking for permission
 * recording  running, `stream` can be shown as a preview
 * problem    could not start, `problem` says why
 */
export type RecorderState = "idle" | "asking" | "recording" | "problem";

// iPhones record MP4, most other phones WebM. The browser is asked, never guessed.
const FORMATS = {
  audio: ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm"],
  video: ["video/mp4;codecs=avc1", "video/webm;codecs=vp8", "video/webm", "video/mp4"],
};

function toProblem(err: unknown): RecorderProblem {
  switch ((err as DOMException)?.name) {
    case "NotAllowedError":
    case "SecurityError":
      return "denied";
    case "NotFoundError":
    case "OverconstrainedError":
      return "no-device";
    case "NotReadableError":
    case "AbortError":
      return "in-use";
    default:
      return "failed";
  }
}

/**
 * Records sound, or a picture without sound, from the phone. Camera and
 * microphone are switched off when recording stops, fails, or the page is left.
 */
export function useRecorder(kind: "audio" | "video", maxSeconds: number, onFile: (file: File, seconds: number) => void) {
  const [state, setState] = useState<RecorderState>("idle");
  const [problem, setProblem] = useState<RecorderProblem | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const live = useRef<MediaStream | null>(null);
  // Every start gets a number. An answer for an older one is ignored.
  const run = useRef(0);
  const deliver = useRef(onFile);
  deliver.current = onFile;

  const switchOff = useCallback(() => {
    live.current?.getTracks().forEach((track) => track.stop());
    live.current = null;
    setStream(null);
  }, []);

  const fail = useCallback(
    (reason: RecorderProblem) => {
      switchOff();
      setProblem(reason);
      setState("problem");
    },
    [switchOff]
  );

  const start = useCallback(async () => {
    if (live.current || state === "asking") return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return fail("unsupported");
    const mine = ++run.current;
    setProblem(null);
    setSeconds(0);
    setState("asking");
    let media: MediaStream;
    try {
      media = await navigator.mediaDevices.getUserMedia(
        kind === "audio" ? { audio: true } : { audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } } }
      );
    } catch (err) {
      if (mine === run.current) fail(toProblem(err));
      return;
    }
    // Permission was given after the page was left.
    if (mine !== run.current) return media.getTracks().forEach((track) => track.stop());
    live.current = media;
    setStream(media);

    try {
      const mimeType = FORMATS[kind].find((type) => MediaRecorder.isTypeSupported(type));
      const rec = new MediaRecorder(media, { mimeType, ...(kind === "video" && { videoBitsPerSecond: 2_500_000 }) });
      const parts: Blob[] = [];
      const began = Date.now();
      const clock = setInterval(() => {
        const now = (Date.now() - began) / 1000;
        setSeconds(Math.min(now, maxSeconds));
        if (now >= maxSeconds && rec.state === "recording") rec.stop();
      }, 200);
      rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
      rec.onerror = () => {
        clearInterval(clock);
        if (mine === run.current) fail("failed");
      };
      rec.onstop = () => {
        clearInterval(clock);
        media.getTracks().forEach((track) => track.stop());
        if (mine !== run.current) return;
        const type = (rec.mimeType || mimeType || "").split(";")[0];
        const blob = new Blob(parts, { type });
        switchOff();
        if (!blob.size) return fail("failed");
        setState("idle");
        const ending = type.split("/")[1] || "webm";
        deliver.current(new File([blob], `${kind === "audio" ? "voice" : "clip"}.${ending}`, { type }), Math.min((Date.now() - began) / 1000, maxSeconds));
      };
      recorder.current = rec;
      rec.start(1000);
      setState("recording");
    } catch {
      fail("unsupported");
    }
  }, [kind, maxSeconds, state, fail, switchOff]);

  const stop = useCallback(() => {
    if (recorder.current?.state === "recording") recorder.current.stop();
  }, []);

  useEffect(
    () => () => {
      run.current++;
      if (recorder.current?.state === "recording") recorder.current.stop();
      live.current?.getTracks().forEach((track) => track.stop());
      live.current = null;
    },
    []
  );

  return { state, problem, seconds, stream, start, stop };
}
