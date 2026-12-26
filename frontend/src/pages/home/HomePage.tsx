import { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PageShell } from "../../components/common/PageShell";
import { Button } from "../../components/ui/Button";
import { Field } from "../../components/ui/Field";
import { Input } from "../../components/ui/Input";
import { readCertificateInput } from "../../lib/certificateId";
import { OpenCertificate } from "./OpenCertificate";

export const HOME_TITLE = "Proof of Impact: a certificate with a story behind it";

export function useVerifyForm() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // Read from the field itself: on a slow phone somebody may type before this code has arrived.
    const read = readCertificateInput(String(new FormData(e.currentTarget).get("certificate") ?? ""));
    if (read.kind === "certificate") return navigate(`/story/${read.id}`);
    setError(
      read.kind === "empty"
        ? "Paste a certificate ID or a story link first."
        : read.kind === "transaction"
          ? "This is a link to a transaction. We need the certificate ID or the story link."
          : read.message
    );
  };
  return { error, submit, change: () => setError(null) };
}

function CheckForm() {
  const verify = useVerifyForm();
  return (
    <form onSubmit={verify.submit} noValidate className="max-w-text border-t-2 border-ink pt-5 lg:max-w-none">
      <h2 className="text-heading">Check a certificate</h2>
      <p className="mb-4 mt-1 text-pretty">You have a QR code? Scan it with the camera of your phone. You have a link or an ID? Paste it here.</p>
      <Field label="Certificate ID or story link" error={verify.error}>
        <Input name="certificate" onChange={verify.change} autoComplete="off" autoCapitalize="none" spellCheck={false} />
      </Field>
      <Button type="submit" size="lg" className="mt-3 w-full sm:w-auto">
        Check
      </Button>
    </form>
  );
}

const SHOWS = [
  "That it was written with the account of the organisation behind this website, and on which day.",
  "That the place, the date, the goal and the number are still what was written that day.",
  "Whether the organisation has taken the certificate back.",
];
const CANNOT_SHOW = [
  "Whether the course really took place, and whether it was good. For that you still need to trust the organisation, or ask it.",
  "Whether the video and the sentence are true. They come from the founder and are not in the public record.",
  "How long the public record will exist. Nobody promises how long a test network runs.",
];

function Points({ title, points }: { title: string; points: string[] }) {
  return (
    <div>
      <h3 className="border-b-2 border-ink pb-3 text-heading">{title}</h3>
      <ul className="divide-y divide-hair">
        {points.map((point) => (
          <li key={point} className="text-pretty py-4">
            {point}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function HomePage() {
  return (
    <PageShell title={HOME_TITLE}>
      <div className="mx-auto max-w-page px-4 sm:px-6">
        <div className="grid gap-10 pb-14 pt-6 sm:pt-10 lg:grid-cols-[minmax(0,1fr)_25rem] lg:gap-16 lg:pb-16">
          <div>
            <h1 className="text-display">A certificate with a story behind it</h1>
            <p className="mt-5 max-w-text text-lg sm:text-xl sm:leading-relaxed">
              An organisation writes down what a workshop achieved. The founder of the workshop tells the story. You see both on one page, and you can
              check the certificate yourself.
            </p>
          </div>
          <CheckForm />
        </div>

        <section aria-labelledby="example">
          <h2 id="example" className="text-title">
            24 people finish a sewing course
          </h2>
          <p className="mb-6 mt-2 max-w-text">We invented this example to show how it works.</p>
          <OpenCertificate />
          <div className="mt-8 grid gap-8 md:grid-cols-2 md:gap-0">
            <div className="md:pr-10">
              <h3 className="text-heading">First comes the certificate</h3>
              <p className="mt-2">
                The organisation that supports the workshop writes the place, the date, the goal and, if it wants, a number into a public record. Nobody
                can edit it afterwards.
              </p>
            </div>
            <div className="md:pl-8">
              <h3 className="text-heading">Then the founder tells the story</h3>
              <p className="mt-2">
                The founder asks the people who can be seen or heard. Then the founder adds a voice message, a photo or a short video, and one
                sentence.
              </p>
            </div>
          </div>
          <p className="mt-10 max-w-3xl text-balance font-serif text-title">
            Donors get a QR code. It opens one page with the certificate and the story. While you read, the page checks the certificate in the public
            record.
          </p>
        </section>

        <section aria-labelledby="limits" className="mt-20 sm:mt-28">
          <h2 id="limits" className="max-w-text text-title">
            What you can rely on, and what you cannot
          </h2>
          <div className="mt-8 grid gap-10 md:grid-cols-2 md:gap-16">
            <Points title="The certificate shows" points={SHOWS} />
            <Points title="The certificate cannot show" points={CANNOT_SHOW} />
          </div>
        </section>
      </div>

      <section aria-labelledby="consent" className="stage mt-20 sm:mt-28">
        <div className="mx-auto grid max-w-page gap-10 px-4 py-14 sm:px-6 sm:py-20 md:grid-cols-2 md:gap-16">
          <div>
            <h2 id="consent" className="text-title">
              One private person is enough to hide the whole video
            </h2>
            <p className="mt-5">
              The founder must ask every person who can be seen or heard. Then the founder marks each one as public or private. We do not choose an
              answer in advance.
            </p>
            <p className="mt-4">Faces in the video are not blurred. That is why one private person hides all of it, not only a part.</p>
          </div>
          <div>
            <dl className="divide-y divide-stage-line border-y border-stage-line">
              {[
                ["Example Trainer", "Public"],
                ["Example Student", "Private"],
                ["The video", "Hidden"],
              ].map(([who, answer]) => (
                <div key={who} className="flex items-baseline justify-between gap-4 py-3.5">
                  <dt>{who}</dt>
                  <dd className="font-serif text-heading font-semibold">{answer}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-5 text-stage-soft">
              Visitors do not see the name of a private person. The founder can change an answer or delete the story later. A video that somebody has
              already saved cannot be taken back.
            </p>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-page px-4 pt-14 sm:px-6">
        <h2 className="text-heading">Do you run a workshop that has a certificate?</h2>
        <p className="mt-2 max-w-text">
          The organisation gave you a founder link and a password. Open that link to add your story, change an answer or delete the story.
        </p>
      </div>
    </PageShell>
  );
}
