import { useState } from "react";
import type { AdminCertificate } from "../../hooks/useAdmin";
import { formatDay } from "../../lib/format";
import { Button } from "../ui/Button";
import { Notice } from "../ui/Notice";
import { Waiting } from "../ui/Waiting";
import { FounderPart } from "./FounderPart";
import { Screen } from "./Screen";
import { useLeaveDialog } from "./useLeaveDialog";
import { PASSWORD_WARNING, Renewal } from "./useRenewal";

interface NewPasswordProps {
  certificate: AdminCertificate;
  renewal: Renewal;
  onBack: () => void;
}

/** Shown after the admin agreed that the old password stops. */
export function NewPassword({ certificate, renewal, onBack }: NewPasswordProps) {
  const [saved, setSaved] = useState(false);
  const { leave, dialog } = useLeaveDialog(renewal.pending || (renewal.password && !saved) ? PASSWORD_WARNING : null);
  return (
    <Screen title="New password for the founder">
      <p className="mt-2">
        {certificate.workshopName}, {certificate.region}, {formatDay(certificate.milestoneDate)}
      </p>
      <div className="mt-6 max-w-text space-y-6">
        {renewal.pending && <Waiting>Making a new password. Please keep this page open.</Waiting>}
        {renewal.problem && (
          <Notice kind="stop" title="We have no new password to show" action={<Button onClick={() => renewal.start(certificate.certificateId)}>Try again</Button>}>
            {renewal.problem}
          </Notice>
        )}
        {renewal.password && (
          <>
            <Notice>The old password does not work any more, and the founder is logged out.</Notice>
            <FounderPart uploadUrl={certificate.uploadUrl} password={renewal.password} saved={saved} onSaved={setSaved} />
          </>
        )}
        {!renewal.pending && (
          <Button variant="outline" onClick={() => leave(onBack)}>
            Back to all certificates
          </Button>
        )}
      </div>
      {dialog}
    </Screen>
  );
}
