import { ReactNode } from "react";

/** Something is going on. The line moves, the words say what. */
export function Waiting({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div role="status" className={className}>
      <p>{children}</p>
      <div aria-hidden className="mt-3 h-1 w-40 overflow-hidden rounded-full relative before:absolute before:inset-0 before:bg-current before:opacity-20">
        <div className="h-full w-1/3 animate-[waiting_1.6s_ease-in-out_infinite] rounded-full bg-current" />
      </div>
    </div>
  );
}
