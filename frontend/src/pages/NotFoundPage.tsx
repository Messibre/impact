import { Link } from "react-router-dom";

export default function NotFoundPage() {
  return (
    <main className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="text-3xl font-extrabold">This page does not exist</h1>
      <p className="mt-3 text-muted">The link may be incomplete or wrong. If it came from a certificate, scan the QR code again.</p>
      <Link to="/" className="mt-6 inline-flex min-h-11 items-center underline">Go to the start page</Link>
    </main>
  );
}
