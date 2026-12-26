import { useEffect, useState } from "react";
import QR from "qrcode";
import { CopyButton } from "../common/CopyButton";
import { QRCode } from "../common/QRCode";
import { buttonClass } from "../ui/Button";

interface DonorPartProps {
  qrUrl: string;
  region: string;
  /** ISO date */
  milestoneDate: string;
}

// 10 cm at 300 dots per inch.
const PRINT_PIXELS = 1200;

/** Everything a donor needs. No password anywhere near it. */
export function DonorPart({ qrUrl, region, milestoneDate }: DonorPartProps) {
  const [png, setPng] = useState<string>();
  useEffect(() => {
    void QR.toDataURL(qrUrl, { width: PRINT_PIXELS, margin: 4 }).then(setPng);
  }, [qrUrl]);
  const fileName = `qr-code-${region.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")}-${milestoneDate.slice(0, 10)}.png`;
  return (
    <div className="space-y-4">
      <p>Donors scan this code or open the link. They see the certificate, and the story as soon as there is a public one.</p>
      <QRCode url={qrUrl} label="QR code that opens the public page" />
      <div className="flex flex-wrap items-start gap-3">
        <a href={png} download={fileName} className={buttonClass("outline")}>
          Download QR code (PNG)
        </a>
        <CopyButton text={qrUrl} label="Copy donor link" />
      </div>
      <a href={qrUrl} target="_blank" rel="noreferrer" className="link-row">
        Open the public page <span className="sr-only">(new tab)</span>
      </a>
      <p className="text-base text-ink-soft">
        The file is sharp enough for a print of 10 cm. Scan one print with your phone before you print many.
      </p>
    </div>
  );
}
