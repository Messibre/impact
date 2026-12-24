import { ReactNode, useEffect, useRef } from "react";
import { Button } from "../ui/Button";

export const STEPS = ["Voice", "Clip", "Sentence", "People", "Check"] as const;

interface StepNavProps {
  current: number;
  /** The last step that can be opened from here. */
  reachable: number;
  locked: boolean;
  onOpen: (step: number) => void;
}

/** The names of all steps. A step that is ready can be opened again. */
export function StepNav({ current, reachable, locked, onOpen }: StepNavProps) {
  return (
    <nav aria-label={`Step ${current + 1} of ${STEPS.length}`}>
      <ol className="flex flex-wrap gap-x-2 gap-y-1 sm:gap-x-3">
        {STEPS.map((name, i) => (
          <li key={name} className="min-w-11 flex-auto">
            <button
              type="button"
              disabled={locked || i > reachable || i === current}
              aria-current={i === current ? "step" : undefined}
              onClick={() => onOpen(i)}
              className={`flex min-h-11 w-full items-center border-t-4 text-left text-base enabled:hover:border-ink-soft ${
                i === current ? "border-ink font-bold" : i <= reachable ? "border-ink underline decoration-1 underline-offset-4" : "border-line text-ink-soft"
              }`}
            >
              {name}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** One step: what it asks for, then the place to do it. The heading takes the focus when the step opens. */
export function StepFrame({ title, guide, children }: { title: string; guide?: ReactNode; children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current!.focus({ preventScroll: true });
  }, []);
  return (
    <div className={`grid gap-6 ${guide ? "lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:gap-14" : ""}`}>
      <div>
        <h1 ref={heading} tabIndex={-1} className="text-title">
          {title}
        </h1>
        {guide && <div className="mt-3 space-y-4">{guide}</div>}
      </div>
      <div className="min-w-0 [&_:is(a,audio,button,input,label,textarea,video)]:scroll-mb-40">{children}</div>
    </div>
  );
}

interface StepBarProps {
  step: number;
  /** What is missing, or what comes next. */
  status: ReactNode;
  message?: ReactNode;
  locked: boolean;
  onBack: () => void;
  /** The one main button. */
  children: ReactNode;
}

/** Always in reach: where he is, back, and the way forward. On a very low screen it does not cover the page. */
export function StepBar({ step, status, message, locked, onBack, children }: StepBarProps) {
  return (
    <div className="bottom-0 z-10 mt-8 border-t border-line bg-desk [@media(min-height:560px)]:sticky">
      <div className="mx-auto max-w-page space-y-2 px-4 pb-4 pt-3 sm:px-6">
        {message}
        <div className="gap-6 lg:flex lg:items-center lg:justify-between">
          <div role="status" className="mb-2 leading-snug lg:mb-0">
            <span className="font-semibold">
              Step {step + 1} of {STEPS.length}.
            </span>{" "}
            {status}
          </div>
          <div className="flex shrink-0 gap-3">
            {step > 0 && (
              <Button variant="outline" size="lg" disabled={locked} onClick={onBack} className="!px-5">
                Back
              </Button>
            )}
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
