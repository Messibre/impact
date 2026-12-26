import { Eye, EyeOff } from "lucide-react";
import { useId } from "react";

interface ConsentChoiceProps {
  personName: string;
  /** null: not chosen yet. Nothing is marked then. */
  value: boolean | null;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}

/** Two clear answers side by side, none of them chosen in advance. */
export function ConsentChoice({ personName, value, onChange, disabled }: ConsentChoiceProps) {
  const name = useId();
  return (
    <fieldset disabled={disabled}>
      <legend className="mb-2 font-semibold">May everybody see and hear {personName.trim() || "this person"}?</legend>
      <div className="grid grid-cols-2 gap-2">
        {[
          { option: true, word: "Public", meaning: "Yes, everybody", Icon: Eye },
          { option: false, word: "Private", meaning: "No, hide the video", Icon: EyeOff },
        ].map(({ option, word, meaning, Icon }) => (
          <label
            key={word}
            className={`flex min-h-[5rem] cursor-pointer flex-col justify-center rounded border-2 px-3 py-2 has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#2358c4] has-[:disabled]:cursor-wait has-[:disabled]:opacity-60 ${
              value === option ? "border-ink bg-ink text-white" : "border-line bg-sheet text-ink hover:border-ink"
            }`}
          >
            <input type="radio" name={name} checked={value === option} onChange={() => onChange(option)} className="sr-only" />
            <span className="flex items-center gap-2 text-lg font-bold">
              <Icon size={20} aria-hidden /> {word}
            </span>
            <span className="text-base leading-snug">{meaning}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
