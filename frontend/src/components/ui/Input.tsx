import { InputHTMLAttributes, TextareaHTMLAttributes } from "react";

const LOOK =
  "w-full rounded border border-line bg-sheet px-3.5 text-[1.0625rem] text-ink placeholder:text-ink-soft disabled:bg-desk aria-[invalid=true]:border-2 aria-[invalid=true]:border-stop";

export function Input({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`min-h-[3rem] ${LOOK} ${className}`} {...props} />;
}

export function TextArea({ className = "", ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`py-3 ${LOOK} ${className}`} {...props} />;
}

/** A tick box with its sentence. The whole row can be pressed. */
export function Checkbox({ children, className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={`flex min-h-11 cursor-pointer items-start gap-3 py-2 ${className}`}>
      <input type="checkbox" className="mt-0.5 h-6 w-6 shrink-0 accent-ink" {...props} />
      <span>{children}</span>
    </label>
  );
}
