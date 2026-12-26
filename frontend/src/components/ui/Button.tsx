import { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "outline" | "danger" | "quiet" | "stage";

const LOOK: Record<Variant, string> = {
  primary: "bg-ink text-white hover:bg-ink-deep",
  outline: "border border-line bg-sheet text-ink hover:border-ink",
  danger: "bg-stop text-white hover:brightness-90",
  quiet: "text-ink underline decoration-1 underline-offset-4 hover:decoration-2",
  /** For the dark stage. */
  stage: "bg-white text-ink hover:bg-desk",
};

/** The same look for links that lead to the next step. */
export const buttonClass = (variant: Variant = "primary", size: "md" | "lg" = "md") =>
  `inline-flex items-center justify-center gap-2 rounded font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${
    size === "lg" ? "min-h-14 px-7 py-3 text-lg" : "min-h-11 px-5 py-2"
  } ${LOOK[variant]}`;

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: "md" | "lg";
}

export function Button({ variant, size, className = "", type = "button", ...props }: ButtonProps) {
  return <button type={type} className={`${buttonClass(variant, size)} ${className}`} {...props} />;
}
