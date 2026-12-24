import { useEffect, useRef, useState } from "react";
import { photoProblem } from "./issueRules";

/** The chosen photo, still only on this device. */
export function PhotoPreview({ file, className = "" }: { file: File; className?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    const created = URL.createObjectURL(file);
    setUrl(created);
    setBroken(false);
    return () => URL.revokeObjectURL(created);
  }, [file]);
  if (broken) return <p className="font-medium text-stop">This photo cannot be shown. The file may be damaged. Please choose another one.</p>;
  return url && <img src={url} alt="The photo you chose" onError={() => setBroken(true)} className={`border border-hair bg-sheet object-contain ${className}`} />;
}

/** About what visitors will see. Made on this device with the same strength as blurPhoto on the server. */
export function BlurredPreview({ file, className = "" }: { file: File; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    let active = true;
    const draw = async () => {
      const small = await createImageBitmap(file, { resizeWidth: 16, resizeQuality: "high" });
      const paper = canvas.current?.getContext("2d");
      if (!active || !paper) return;
      const { width, height } = paper.canvas;
      const scale = Math.min(width / small.width, height / small.height);
      const [w, h] = [small.width * scale, small.height * scale];
      paper.clearRect(0, 0, width, height);
      paper.filter = `blur(${scale / 3}px)`;
      paper.drawImage(small, (width - w) / 2, (height - h) / 2, w, h);
      setShown(true);
    };
    draw().catch(() => active && setShown(false));
    return () => void (active = false);
  }, [file]);
  return (
    <figure hidden={!shown}>
      <canvas ref={canvas} width={480} height={360} role="img" aria-label="The blurred photo" className={`border border-hair bg-sheet ${className}`} />
      <figcaption className="mt-1 text-base">About how visitors will see it</figcaption>
    </figure>
  );
}

interface PhotoInputProps {
  file: File | null;
  onChange: (file: File | null, problem: string | null) => void;
  /** From Field */
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}

export function PhotoInput({ file, onChange, ...input }: PhotoInputProps) {
  const refused = input["aria-invalid"];
  async function choose(chosen: File | undefined) {
    if (!chosen) return;
    const problem = await photoProblem(chosen).catch(() => "This file could not be read. Please choose it again.");
    onChange(problem ? null : chosen, problem);
  }
  return (
    <div className="space-y-3">
      {file && <PhotoPreview file={file} className="max-h-56 max-w-full" />}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <label
          className={`inline-flex min-h-11 cursor-pointer items-center rounded border bg-sheet px-5 py-2 font-semibold hover:border-ink has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#2358c4] ${
            refused ? "border-2 border-stop" : "border-line"
          }`}
        >
          <input
            {...input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            // So that the same file can be chosen again.
            onClick={(e) => (e.currentTarget.value = "")}
            onChange={(e) => void choose(e.target.files?.[0])}
          />
          <span aria-hidden>{file ? "Choose another photo" : "Choose a photo"}</span>
        </label>
        {(file || refused) && (
          <button type="button" className="link min-h-11" onClick={() => onChange(null, null)}>
            {file ? "Remove the photo" : "Go on without a photo"}
          </button>
        )}
      </div>
    </div>
  );
}
