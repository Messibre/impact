import { useProof, Proof, StoryView } from "../../hooks/useStory";
import { formatDay, formatMoment } from "../../lib/format";
import { recordUrl } from "../../lib/explorer";
import { Card, CardContent } from "../ui/Card";
import { Button } from "../ui/Button";

const TITLE: Record<Proof["status"], string> = {
  verified: "Verified on the public test network",
  revoked: "Revoked: the issuer took this certificate back",
  not_found: "Not found on the public network",
  not_ours: "Not verified: this record was not written by this issuer",
  unavailable: "Could not check right now",
};
const FIELD: Record<Proof["differences"][number], string> = {
  region: "region", milestoneDate: "date", sdgIndicator: "goal", coverageAmount: "coverage", photo: "photo",
};

export function ProofPanel({ certificate }: { certificate: StoryView["certificate"] }) {
  const { data: proof, isPending, isError, refetch, isFetching } = useProof(certificate.id);
  const status = isError ? "unavailable" : proof?.status;
  const values = proof?.record ?? certificate;
  return (
    <Card className={status === "verified" ? "border-emerald-600" : ""}>
      <CardContent className="space-y-3 pt-5 text-sm">
        <h2 role="status" className={`font-bold ${status === "verified" ? "text-emerald-800" : status === "revoked" || status === "not_ours" ? "text-destructive" : ""}`}>
          {isPending ? "Checking the public record…" : TITLE[status!]}
        </h2>
        {proof && proof.differences.length > 0 && (
          <p role="alert" className="font-semibold text-destructive">
            Warning: our own notes say something else about the {proof.differences.map((d) => FIELD[d]).join(", ")}. Below you see what the public record says.
          </p>
        )}
        <p className="text-muted">
          {proof?.record ? "These values come from the public record." : "These values come from our own notes. They are not checked."}
        </p>
        <dl className="space-y-2">
          {[
            ["Region", values.region],
            ["Date", formatDay(values.milestoneDate)],
            ["Goal", values.sdgIndicator],
            ["Coverage", values.coverageAmount?.toLocaleString("en") ?? "Not given"],
            ...(proof?.revokedAt ? [["Revoked on", formatMoment(proof.revokedAt)]] : []),
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4">
              <dt className="text-muted">{label}</dt>
              <dd className="text-right font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        {status === "unavailable" && (
          <Button variant="outline" onClick={() => refetch()} disabled={isFetching}>
            Check again
          </Button>
        )}
        {proof?.record && (
          <a href={recordUrl(certificate.id)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-semibold underline">
            See the record on an independent website
          </a>
        )}
        {certificate.certificateImageUrl && (
          <figure>
            <img src={certificate.certificateImageUrl} alt="Workshop photo, blurred so that nobody can be recognised" className="w-full rounded-lg" />
            <figcaption className="mt-1 text-muted">Workshop photo from the issuer, blurred before it was stored.</figcaption>
          </figure>
        )}
      </CardContent>
    </Card>
  );
}
