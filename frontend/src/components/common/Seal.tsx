import { useMemo } from "react";
import type { CertificateState } from "../../lib/certificateState";

/** Engraved lines like on a banknote, drawn from the certificate's own number. */
function lines(id: string): string[] {
  const bytes = (id.replace(/^0x/, "").match(/../g) ?? []).map((h) => parseInt(h, 16) || 0);
  const at = (i: number) => bytes[i % bytes.length] ?? 0;
  return [0, 1, 2].flatMap((ring) => {
    const petals = 5 + (at(ring * 3) % 9);
    const depth = 5 + (at(ring * 3 + 1) % 7);
    const base = [80, 62, 45][ring];
    const copies = 4;
    return Array.from({ length: copies }, (_, copy) => {
      const shift = (copy / copies) * 2 * Math.PI + at(ring * 3 + 2) / 40;
      const points = Array.from({ length: 181 }, (_, step) => {
        const angle = (step / 180) * 2 * Math.PI;
        const r = base + depth * Math.sin(petals * angle + shift);
        return `${(100 + r * Math.cos(angle)).toFixed(1)} ${(100 + r * Math.sin(angle)).toFixed(1)}`;
      });
      return `M${points.join("L")}Z`;
    });
  });
}

const MARK: Record<CertificateState, string> = {
  verified: "M82 101l13 13 25-27",
  revoked: "M85 85l30 30M115 85l-30 30",
  not_found: "M85 85l30 30M115 85l-30 30",
  not_ours: "M85 85l30 30M115 85l-30 30",
  unavailable: "M88 91c0-16 24-16 24-1 0 10-12 9-12 19M100 119v1",
  checking: "M84 100h1M100 100h1M116 100h1",
  example: "",
  draft: "",
};
const COLOUR: Record<CertificateState, string> = {
  verified: "text-verified",
  revoked: "text-stop",
  not_found: "text-stop",
  not_ours: "text-stop",
  unavailable: "text-ink-soft",
  checking: "text-ink-soft",
  example: "text-ink-soft",
  draft: "text-ink-soft",
};

/** Only for the eye. The state is always written beside it. */
export function Seal({ id, state, className = "h-24 w-24" }: { id: string; state: CertificateState; className?: string }) {
  const paths = useMemo(() => lines(id), [id]);
  return (
    <svg viewBox="0 0 200 200" aria-hidden className={`shrink-0 ${COLOUR[state]} ${className}`} fill="none" stroke="currentColor">
      <g strokeWidth="0.9" strokeDasharray={state === "draft" || state === "example" ? "4 3" : undefined}>
        {paths.map((d, i) => (
          <path key={i} d={d} />
        ))}
        <circle cx="100" cy="100" r="97" strokeWidth="1.6" />
      </g>
      {MARK[state] && (
        <>
          <circle cx="100" cy="100" r="29" fill="currentColor" stroke="none" />
          <path d={MARK[state]} stroke="#fff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
    </svg>
  );
}
