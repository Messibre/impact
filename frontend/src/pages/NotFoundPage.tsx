import { Link } from "react-router-dom";
import { PageShell } from "../components/common/PageShell";
import { buttonClass } from "../components/ui/Button";

export default function NotFoundPage() {
  return (
    <PageShell title="Page not found | Proof of Impact">
      <div className="mx-auto max-w-page px-4 py-12 sm:px-6 sm:py-20">
        <h1 className="text-display">This page does not exist</h1>
        <p className="mt-4 max-w-text text-lg">
          The link is wrong or part of it is missing. If you have a paper certificate, scan its QR code again. If somebody sent you the link, ask
          for the whole link.
        </p>
        <Link to="/" className={`mt-8 ${buttonClass("primary", "lg")}`}>
          Go to the start page
        </Link>
      </div>
    </PageShell>
  );
}
