import { Check, Copy, Share2 } from "lucide-react";
import { useCopy } from "../../hooks/useCopy";
import { Button } from "../ui/Button";

interface CopyButtonProps {
  text: string;
  label: string;
  onCopied?: () => void;
  variant?: "default" | "outline";
  className?: string;
}

const FAILED = "Copying is blocked here. Select the text and copy it yourself.";

export function CopyButton({ text, label, onCopied, variant = "outline", className = "" }: CopyButtonProps) {
  const { result, copy } = useCopy();
  return (
    <span className={`inline-flex flex-col gap-1 ${className}`}>
      <Button type="button" variant={variant} onClick={async () => (await copy(text)) && onCopied?.()}>
        {result === "copied" ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
        {result === "copied" ? "Copied" : label}
      </Button>
      <span role="status" className={result === "failed" ? "text-sm text-destructive" : "sr-only"}>
        {result === "copied" ? "Copied" : result === "failed" ? FAILED : ""}
      </span>
    </span>
  );
}

export function ShareButton({ url, label }: { url: string; label: string }) {
  const { result, share } = useCopy();
  return (
    <span className="inline-flex flex-col gap-1">
      <Button type="button" variant="outline" onClick={() => share({ url })}>
        {result === "copied" ? <Check size={16} aria-hidden /> : <Share2 size={16} aria-hidden />}
        {result === "copied" ? "Link copied" : label}
      </Button>
      <span role="status" className={result === "failed" ? "text-sm text-destructive" : "sr-only"}>
        {result === "copied" ? "Link copied" : result === "failed" ? `Copying is blocked here. The link is ${url}` : ""}
      </span>
    </span>
  );
}
