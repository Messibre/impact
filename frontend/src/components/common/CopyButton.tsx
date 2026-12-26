import { Check, Copy, Share2 } from "lucide-react";
import { useCopy } from "../../hooks/useCopy";
import { Button } from "../ui/Button";

interface CopyButtonProps {
  text: string;
  label: string;
  onCopied?: () => void;
  variant?: "primary" | "outline";
  className?: string;
}

const FAILED = "Copying is blocked here. Select the text and copy it yourself.";

export function CopyButton({ text, label, onCopied, variant = "outline", className = "" }: CopyButtonProps) {
  const { result, copy } = useCopy();
  return (
    <span className={`inline-flex flex-col gap-1 ${className}`}>
      <Button variant={variant} onClick={async () => (await copy(text)) && onCopied?.()}>
        {result === "copied" ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />}
        {result === "copied" ? "Copied" : label}
      </Button>
      <span role="status" className={result === "failed" ? "text-base font-medium text-stop" : "sr-only"}>
        {result === "copied" ? "Copied" : result === "failed" ? FAILED : ""}
      </span>
    </span>
  );
}

export function ShareButton({ url, label, variant = "outline" }: { url: string; label: string; variant?: "primary" | "outline" | "stage" }) {
  const { result, share } = useCopy();
  return (
    <span className="inline-flex flex-col gap-1">
      <Button variant={variant} onClick={() => share({ url })}>
        {result === "copied" ? <Check size={18} aria-hidden /> : <Share2 size={18} aria-hidden />}
        {result === "copied" ? "Link copied" : label}
      </Button>
      <span role="status" className={result === "failed" ? `text-base font-medium ${variant === "stage" ? "text-stage-text" : "text-stop"}` : "sr-only"}>
        {result === "copied" ? "Link copied" : result === "failed" ? `Copying is blocked here. The link is ${url}` : ""}
      </span>
    </span>
  );
}
