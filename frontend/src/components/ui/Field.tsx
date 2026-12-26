import { cloneElement, ReactElement, ReactNode, useId } from "react";

interface FieldProps {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  children: ReactElement<{ id?: string; "aria-describedby"?: string; "aria-invalid"?: boolean }>;
}

/** Connects a label, a hint and an error with one form control. */
export function Field({ label, hint, error, children }: FieldProps) {
  const id = useId();
  const described = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      <label htmlFor={id} className="block font-semibold">
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="text-base text-ink-soft">
          {hint}
        </p>
      )}
      <div className="mt-1.5">{cloneElement(children, { id, "aria-describedby": described, "aria-invalid": error ? true : undefined })}</div>
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1.5 font-medium text-stop">
          {error}
        </p>
      )}
    </div>
  );
}
