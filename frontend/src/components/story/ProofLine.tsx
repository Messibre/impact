import { STATES } from "../../lib/certificateState";
import { formatDay } from "../../lib/format";
import { Seal } from "../common/Seal";
import type { Check } from "./check";

/** On a phone the certificate is far down. This slip says the same in three lines and leads there. */
export function ProofLine({ id, check: { state, facts }, issuer }: { id: string; check: Check; issuer: string }) {
  return (
    <a href="#certificate" className="flex items-center gap-3 bg-sheet px-3 py-2.5 shadow-sheet lg:hidden">
      <Seal id={id} state={state} className="h-12 w-12" />
      <span className="min-w-0 flex-1 text-base leading-snug [overflow-wrap:anywhere]">
        <span className={`block text-lg font-bold leading-snug ${state === "verified" ? "text-verified" : ""}`}>{STATES[state].label}</span>{" "}
        <span className="block font-serif text-[1.0625rem] font-semibold">
          {facts.region}, {formatDay(facts.milestoneDate)}
        </span>{" "}
        <span className="block text-ink-soft">Recorded by {issuer}</span>{" "}
        <span className="link">See the certificate</span>
      </span>
    </a>
  );
}
