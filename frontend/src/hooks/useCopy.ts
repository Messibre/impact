import { useEffect, useState } from "react";

/** Copies text and reports honestly whether it worked. */
export function useCopy() {
  const [result, setResult] = useState<"idle" | "copied" | "failed">("idle");
  useEffect(() => {
    if (result !== "copied") return;
    const timer = setTimeout(() => setResult("idle"), 2500);
    return () => clearTimeout(timer);
  }, [result]);

  async function copy(text: string): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(text);
      setResult("copied");
      return true;
    } catch {
      setResult("failed");
      return false;
    }
  }
  /** Opens the phone's share window. Falls back to copying only if there is none. Closing it does nothing. */
  async function share(data: { url: string; title?: string; text?: string }) {
    if (!navigator.share) return void (await copy(data.url));
    try {
      await navigator.share(data);
    } catch (err) {
      if ((err as DOMException).name !== "AbortError") await copy(data.url);
    }
  }
  return { result, copy, share };
}
