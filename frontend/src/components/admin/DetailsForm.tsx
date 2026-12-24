import { ChangeEvent, FormEvent, ReactNode, useEffect, useRef, useState } from "react";
import type { IssueForm } from "../../hooks/useAdmin";
import { Button } from "../ui/Button";
import { Field } from "../ui/Field";
import { Input } from "../ui/Input";
import { Notice } from "../ui/Notice";
import { emptyIssue, GOALS, issueProblems, today } from "./issueRules";
import { PhotoInput } from "./Photo";
import { Screen } from "./Screen";
import { useLeaveDialog } from "./useLeaveDialog";

interface DetailsFormProps {
  start: IssueForm;
  /** The first try had a photo that this page no longer has. */
  photoLost: boolean;
  onNext: (form: IssueForm) => void;
  onBack: () => void;
}

export function DetailsForm({ start, photoLost, onNext, onBack }: DetailsFormProps) {
  const [form, setForm] = useState(start);
  const [tried, setTried] = useState(0);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const element = useRef<HTMLFormElement>(null);
  const problems = tried ? issueProblems(form) : {};
  const typed = Object.keys(emptyIssue).some((field) => form[field as keyof IssueForm]);
  const { leave, dialog } = useLeaveDialog(
    typed ? { title: "Leave this form?", text: "Nothing has been recorded. What you typed here will be lost." } : null
  );

  useEffect(() => {
    if (tried) element.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [tried]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (photoError || Object.keys(issueProblems(form)).length) setTried(tried + 1);
    else onNext(form);
  };
  const text = (field: Exclude<keyof IssueForm, "image">) => ({
    value: form[field],
    onChange: (e: ChangeEvent<HTMLInputElement>) => setForm({ ...form, [field]: e.target.value }),
  });

  return (
    <Screen title="New certificate">
      <p className="mt-2 max-w-text">Fill in the details. Nothing is recorded yet. You see everything once more before you decide.</p>
      <form ref={element} noValidate onSubmit={submit} className="mt-8">
        <Group title="Not public" about="Only you and the founder see this name.">
          <Field label="Workshop name" error={problems.workshopName}>
            <Input autoComplete="off" aria-required {...text("workshopName")} />
          </Field>
        </Group>
        <Group
          title="Public"
          about={
            <Notice kind="care" title="Everybody can read this part, and nobody can edit it later.">
              Do not write the name of a person here.
            </Notice>
          }
        >
          <Field label="Region" hint="Public. For example the town or the district, not a full address." error={problems.region}>
            <Input autoComplete="off" aria-required {...text("region")} />
          </Field>
          <Field
            label="Goal"
            hint="Public. Choose one of the 17 goals of the United Nations, or write your own."
            error={problems.sdgIndicator}
          >
            <Input autoComplete="off" aria-required list="goals" {...text("sdgIndicator")} />
          </Field>
          <datalist id="goals">
            {GOALS.map((goal) => (
              <option key={goal} value={goal} />
            ))}
          </datalist>
          <Field label="Date of the milestone" hint="Public. The day on which it happened." error={problems.milestoneDate}>
            <Input type="date" aria-required max={today()} className="sm:max-w-60" {...text("milestoneDate")} />
          </Field>
          <Field
            label="Coverage (optional)"
            hint="Public. One whole number that shows the size of the milestone. The certificate shows only the number and does not say what was counted."
            error={problems.coverageAmount}
          >
            <Input inputMode="numeric" autoComplete="off" className="sm:max-w-60" {...text("coverageAmount")} />
          </Field>
        </Group>
        <Group title="Photo" about="Visitors see only a blurred version. You cannot add or change the photo later.">
          {photoLost && !form.image && <Notice kind="care">The first try had a photo. Please choose it again if you want to use it.</Notice>}
          <Field
            label="Workshop photo (optional)"
            hint="Our server blurs the photo before it is stored. The original is not kept. JPEG, PNG or WebP, up to 15 MB."
            error={photoError}
          >
            <PhotoInput
              file={form.image}
              onChange={(image, problem) => {
                setForm((now) => ({ ...now, image }));
                setPhotoError(problem);
              }}
            />
          </Field>
        </Group>
        <div className="flex flex-col gap-3 border-t border-hair pt-6 sm:flex-row sm:items-center lg:pl-[calc(33.333%+1rem)]">
          <Button type="submit" size="lg">
            Next: check everything
          </Button>
          <Button variant="quiet" onClick={() => leave(onBack)}>
            Back to all certificates
          </Button>
        </div>
      </form>
      {dialog}
    </Screen>
  );
}

/** Who sees these fields stands beside them, not only above the form. */
function Group({ title, about, children }: { title: string; about: ReactNode; children: ReactNode }) {
  return (
    <fieldset className="grid gap-x-12 gap-y-5 border-t border-hair py-7 lg:grid-cols-3">
      <legend className="sr-only">{title}</legend>
      <div>
        <h2 className="text-heading">{title}</h2>
        <div className="mt-1">{about}</div>
      </div>
      <div className="max-w-text space-y-6 lg:col-span-2">{children}</div>
    </fieldset>
  );
}
