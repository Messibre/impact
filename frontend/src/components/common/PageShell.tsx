import { ReactNode, useEffect, useRef } from "react";
import { Link, useNavigationType } from "react-router-dom";
import { Logo } from "./Logo";

interface PageShellProps {
  /** Title of the browser tab. */
  title: string;
  /** Beside the name, for example "Log out". */
  action?: ReactNode;
  children: ReactNode;
}

/** The frame of every page: name, content, footer. */
export function PageShell({ title, action, children }: PageShellProps) {
  const main = useRef<HTMLElement>(null);
  const how = useNavigationType();
  useEffect(() => {
    document.title = title;
  }, [title]);
  // After a click inside the site, screen readers start at the new content.
  useEffect(() => {
    if (how !== "POP") {
      window.scrollTo(0, 0);
      main.current?.focus({ preventScroll: true });
    }
  }, []);
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only z-10 rounded bg-ink px-4 py-3 text-white focus:not-sr-only focus:absolute focus:left-3 focus:top-3">
        Skip to the content
      </a>
      <header className="mx-auto flex w-full max-w-page items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link to="/" className="flex min-h-11 items-center gap-2.5 font-serif text-lg font-semibold">
          <Logo className="h-9 w-8" />
          Proof of Impact
        </Link>
        {action}
      </header>
      <main id="main" ref={main} tabIndex={-1} className="flex-1">
        {children}
      </main>
      <footer className="mx-auto mt-16 w-full max-w-page px-4 pb-8 sm:px-6">
        <p className="border-t border-hair pt-5 text-base text-ink-soft">
          Proof of Impact keeps its certificates on a public test network, not on the main Ethereum network. A certificate shows who recorded a
          milestone and when. It cannot show that the milestone itself is true.
        </p>
      </footer>
    </div>
  );
}
