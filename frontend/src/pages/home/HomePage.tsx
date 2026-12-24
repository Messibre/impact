import { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "../../components/ui/Button";
import { Field } from "../../components/ui/Field";
import { Input } from "../../components/ui/Input";
import { readCertificateInput } from "../../lib/certificateId";

export function useVerifyForm() {
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const read = readCertificateInput(text);
    if (read.kind === "certificate") return navigate(`/story/${read.id}`);
    setError(
      read.kind === "empty"
        ? "Paste a certificate ID or a story link first."
        : read.kind === "transaction"
          ? "This is a link to a transaction. We need the certificate ID or the story link. You find both on the certificate."
          : read.message
    );
  };
  return { text, error, submit, change: (value: string) => (setText(value), setError(null)) };
}

export default function HomePage() {
  const verify = useVerifyForm();
  return (
    <main className="mx-auto max-w-2xl space-y-10 px-4 py-12">
      <header>
        <p className="font-extrabold">Proof of Impact</p>
        <h1 className="mt-6 text-4xl font-extrabold tracking-tight">See what happened, and check that it was not changed later</h1>
        <p className="mt-4 text-lg text-muted">
          An organisation writes a milestone into a public record. The founder adds a story with voice and picture. You can read both on one page.
        </p>
      </header>
      <form onSubmit={verify.submit} noValidate className="space-y-3">
        <h2 className="text-2xl font-bold">Check a certificate</h2>
        <Field label="Certificate ID or story link" error={verify.error}>
          <Input value={verify.text} onChange={(e) => verify.change(e.target.value)} autoComplete="off" spellCheck={false} />
        </Field>
        <Button type="submit" size="lg">Check</Button>
      </form>
      <section className="space-y-3">
        <h2 className="text-2xl font-bold">How it works</h2>
        <p>The certificate is a public record on Sepolia, a test network of Ethereum. It holds the region, the date, the goal and a number. The issuer can revoke it, and this site shows that.</p>
        <p>The record proves who wrote it and when. It does not prove that the milestone itself is true.</p>
        <p>The story is separate and can be deleted. The founder asks each person and marks them public or private. If one person is private, the video is hidden. Faces in the video are not blurred.</p>
      </section>
      <footer className="border-t border-border pt-6 text-sm text-muted">Proof of Impact. Runs on a test network.</footer>
    </main>
  );
}
