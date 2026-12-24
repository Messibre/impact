import { ReactNode, useEffect, useRef } from "react";

interface ScreenProps {
  title: string;
  /** Beside the title on a wide page, below it on a phone. */
  action?: ReactNode;
  children: ReactNode;
}

/** One step of the admin page. The address stays the same, so each new step moves the focus to its own title. */
export function Screen({ title, action, children }: ScreenProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div className="mx-auto max-w-page px-4 pt-6 sm:px-6 sm:pt-10">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
        <h1 ref={heading} tabIndex={-1} className="text-title">
          {title}
        </h1>
        {action}
      </div>
      {children}
    </div>
  );
}
