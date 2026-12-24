import { IssueForm, useOverview } from "../../hooks/useAdmin";
import { Certificate } from "../common/Certificate";
import { Button } from "../ui/Button";
import { Notice } from "../ui/Notice";
import { BlurredPreview, PhotoPreview } from "./Photo";
import { Screen } from "./Screen";

interface CheckScreenProps {
  token: string;
  form: IssueForm;
  /** Why the last try did not go through. Only when it is certain that nothing was recorded. */
  problem: string | null;
  onRecord: () => void;
  onChange: () => void;
}

/** The last look. After this the record cannot be edited. */
export function CheckScreen({ token, form, problem, onRecord, onChange }: CheckScreenProps) {
  const issuerName = useOverview(token).data?.issuerName ?? null;
  return (
    <Screen title="Check everything once more">
      {problem ? (
        <Notice kind="stop" title="Nothing was recorded" className="mt-4 max-w-text">
          {problem} Your details are still here.
        </Notice>
      ) : (
        <p className="mt-2 max-w-text">These are the details as everybody will see them. Nothing is recorded yet.</p>
      )}
      <div className="mt-6 grid items-start gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <Certificate
          id=""
          state="draft"
          issuerName={issuerName}
          facts={{ ...form, coverageAmount: form.coverageAmount.trim() ? Number(form.coverageAmount) : null }}
        />
        <div className="min-w-0 space-y-6">
          <section>
            <h2 className="text-heading">Photo</h2>
            {form.image ? (
              <>
                <div className="mt-2 grid grid-cols-2 items-start gap-4">
                  <figure>
                    <PhotoPreview file={form.image} className="max-w-full" />
                    <figcaption className="mt-1 text-base">Your original. It is not kept</figcaption>
                  </figure>
                  <BlurredPreview file={form.image} className="max-w-full" />
                </div>
                <p className="mt-2">Visitors get only a blurred version. Do not use a photo where one face fills the picture: somebody who knows the person could still guess.</p>
              </>
            ) : (
              <p className="mt-1">You chose no photo. You cannot add one later.</p>
            )}
          </section>
          <section>
            <h2 className="text-heading">Not public</h2>
            <p className="mt-1">
              Workshop name: <strong>{form.workshopName.trim()}</strong>
            </p>
          </section>
          <Notice kind="care" title="You cannot edit it afterwards.">
            Please look for mistakes and for names of people now. A recorded certificate can only be revoked, and that needs other tools. This
            website cannot do it.
          </Notice>
          <div className="flex flex-col gap-3">
            <Button size="lg" onClick={onRecord}>
              {problem ? "Try again" : "Record this certificate"}
            </Button>
            <Button variant="outline" onClick={onChange}>
              Go back and change
            </Button>
          </div>
        </div>
      </div>
    </Screen>
  );
}
