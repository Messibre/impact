import { useId } from "react";

interface ConsentChoiceProps {
  personName: string;
  /** null: not chosen yet. Nothing is marked then. */
  value: boolean | null;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}

/** Two clear answers, none of them chosen in advance. */
export function ConsentChoice({ personName, value, onChange, disabled }: ConsentChoiceProps) {
  const name = useId();
  return (
    <fieldset disabled={disabled} className="flex gap-2">
      <legend className="sr-only">May the public see {personName || "this person"}?</legend>
      {[true, false].map((option) => (
        <label
          key={String(option)}
          className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-4 text-sm font-semibold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary ${
            value === option ? "border-primary bg-primary text-primary-foreground" : "border-muted bg-surface text-foreground"
          }`}
        >
          <input type="radio" name={name} checked={value === option} onChange={() => onChange(option)} className="h-4 w-4 accent-white" />
          {option ? "Public" : "Private"}
        </label>
      ))}
    </fieldset>
  );
}
