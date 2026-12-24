import { ReactNode, useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}

/** The browser's own modal dialog: focus moves in, stays in, and returns. Escape closes it. */
export function Dialog({ open, onClose, title, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const openNow = useRef(open);
  openNow.current = open;
  useEffect(() => {
    const dialog = ref.current!;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      // Only when the person closed it. The browser also reports a close that this page asked for.
      onClose={() => openNow.current && onClose()}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded bg-sheet p-0 text-ink shadow-sheet backdrop:bg-ink-deep/60"
    >
      {open && (
        <div className="p-6">
          <h2 id={titleId} className="mb-3 pr-10 text-heading">
            {title}
          </h2>
          {children}
          <button type="button" onClick={onClose} aria-label="Close" className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded hover:bg-desk">
            <X size={20} aria-hidden />
          </button>
        </div>
      )}
    </dialog>
  );
}
