import type { ReactNode } from "react";
import { signerUrl } from "../../lib/explorer";
import { formatMoment } from "../../lib/format";
import type { Check } from "./check";
import { RecordLink } from "./WhyBelieve";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="py-3 sm:grid sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-4">
      <dt className="text-ink-soft">{label}</dt>
      <dd className="[overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

export function TechnicalDetails({ id, check: { state, proof } }: { id: string; check: Check }) {
  const record = proof?.record;
  return (
    <details className="border-y border-line">
      <summary className="min-h-11 cursor-pointer py-3 font-semibold">Technical details</summary>
      <dl className="divide-y divide-hair border-t border-hair">
        <Row label="Public record">Sepolia, a test network of Ethereum. It is not the main network.</Row>
        <Row label="Certificate number">
          <span className="font-mono text-base">{id}</span>
        </Row>
        {record && (
          <>
            <Row label="Signed by">
              <a href={signerUrl(record.signedBy)} target="_blank" rel="noreferrer" className="link inline-block min-h-11 font-mono text-base">
                {record.signedBy}
              </a>
              <p className="text-base text-ink-soft">This is an address in the public record. It does not show which person stands behind it.</p>
            </Row>
            <Row label="Recorded on">{formatMoment(record.recordedAt)}, in your local time</Row>
          </>
        )}
        {proof?.revokedAt && <Row label="Taken back on">{formatMoment(proof.revokedAt)}, in your local time</Row>}
        {proof && <Row label="Last check">{formatMoment(proof.checkedAt)}, in your local time</Row>}
        {state !== "not_found" && (
          <Row label="Check it yourself">
            <RecordLink id={id}>Open the record on an independent website</RecordLink>
          </Row>
        )}
      </dl>
    </details>
  );
}
