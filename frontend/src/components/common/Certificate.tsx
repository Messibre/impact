import { ReactNode } from "react";
import { CertificateState, STATES } from "../../lib/certificateState";
import { formatDay } from "../../lib/format";
import { Seal } from "./Seal";

export interface Facts {
  region: string;
  /** ISO date */
  milestoneDate: string;
  sdgIndicator: string;
  coverageAmount: number | null;
}

interface CertificateProps {
  id: string;
  facts: Facts;
  state: CertificateState;
  /** Who recorded it. null: this server does not give a name. */
  issuerName: string | null;
  /** The heading of the sheet, h2 unless the sheet is the page itself. */
  as?: "h1" | "h2" | "h3";
  heading?: string;
  /** Under the state: warnings, links, technical details. */
  children?: ReactNode;
  className?: string;
}

/**
 * The public record as a sheet of paper. The same sheet everywhere: example,
 * check before issuing, hand-over and public page. What stands on it comes from
 * the record, never from the founder.
 */
export function Certificate({ id, facts, state, issuerName, as: Heading = "h2", heading = "Certificate of a milestone", children, className = "" }: CertificateProps) {
  const bad = state === "revoked" || state === "not_found" || state === "not_ours";
  return (
    <article className={`bg-sheet p-2 shadow-sheet ${className}`}>
      <div className="border border-ink p-[3px]">
        <div className="border border-hair px-4 py-5 sm:px-6 sm:py-6">
          <Heading className="text-heading">{heading}</Heading>
          <p className="text-ink-soft">
            {state === "not_found" || state === "not_ours" ? "Not confirmed: recorded by " : state === "draft" ? "To be recorded by " : "Recorded by "}
            {issuerName ?? "the organisation that runs this page"}
          </p>
          <dl className="mt-4 divide-y divide-hair border-y border-hair">
            {[
              ["Where", facts.region],
              ["When", formatDay(facts.milestoneDate)],
              ["Goal", facts.sdgIndicator],
              ["Coverage", facts.coverageAmount?.toLocaleString("en") ?? null],
            ].map(
              ([label, value]) =>
                value && (
                  <div key={label} className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-3 py-2.5">
                    <dt className="text-ink-soft">{label}</dt>
                    <dd className={`font-serif text-lg font-semibold leading-snug ${bad ? "line-through decoration-stop" : ""}`}>{value}</dd>
                  </div>
                )
            )}
          </dl>
          <div role="status" className="mt-5 flex items-center gap-4">
            <Seal id={id} state={state} className="h-20 w-20 sm:h-24 sm:w-24" />
            <div>
              <p className={`text-xl font-bold leading-tight ${state === "verified" ? "text-verified" : bad ? "text-stop" : ""}`}>{STATES[state].label}</p>
              <p className="mt-1 text-base leading-snug">{STATES[state].meaning}</p>
            </div>
          </div>
          {children && <div className="mt-5 space-y-4">{children}</div>}
        </div>
      </div>
    </article>
  );
}
