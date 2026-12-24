import { CopyButton, ShareButton } from "../../../components/common/CopyButton";
import { QRCode } from "../../../components/common/QRCode";
import { Notice } from "../../../components/ui/Notice";

/** `warning`: why visitors cannot see a video right now. */
export function ShareStory({ id, warning }: { id: string; warning: string | null }) {
  const url = `${window.location.origin}/story/${id}`;
  return (
    <section id="share" aria-labelledby="share-title">
      <h2 id="share-title" className="text-heading">
        Share
      </h2>
      {warning && (
        <Notice kind="care" title="Visitors do not see a video right now" className="mt-3">
          {warning}
        </Notice>
      )}
      <p className="mt-3">This code opens the public page with your story and the certificate.</p>
      <div className="mt-4">
        <QRCode url={url} size={200} label="QR code that opens the public page" />
      </div>
      <p className="mt-3 break-all text-base text-ink-soft">{url}</p>
      <div className="mt-4 flex flex-wrap items-start gap-3">
        <ShareButton url={url} label="Share link" variant="primary" />
        <CopyButton text={url} label="Copy link" />
      </div>
      <a href={url} target="_blank" rel="noreferrer" className="link-row mt-2">
        Open the public page (new tab)
      </a>
    </section>
  );
}
