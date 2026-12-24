import { useEffect, useState } from "react";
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
