import { CopyButton } from "../common/CopyButton";
import { Checkbox } from "../ui/Input";

interface FounderPartProps {
  uploadUrl: string;
  password: string;
  saved: boolean;
  onSaved: (saved: boolean) => void;
}

const founderMessage = (uploadUrl: string, password: string) => `Hello,

your certificate is ready. Now you can add your story to it.

1. Open this link: ${uploadUrl}
2. Type this password: ${password}
3. Add your voice, a short video or a photo, and one sentence.

Important: ask every person before you show them. For each person you choose public or private. If one person is private, the video is hidden from the public.

Please keep the password to yourself. Everybody who has it can change or delete your story.`;

/** Link and password for the founder. The password exists only here and only now. */
export function FounderPart({ uploadUrl, password, saved, onSaved }: FounderPartProps) {
  const message = founderMessage(uploadUrl, password);
  return (
    <div className="space-y-4">
      <div>
        <p className="font-semibold">Password</p>
        <p className="select-all break-words font-mono text-title font-bold">{password}</p>
        <p>We show it only now. We do not keep it, so nobody can look it up later.</p>
      </div>
      <div>
        <p className="font-semibold">Link</p>
        <p className="select-all break-all">{uploadUrl}</p>
      </div>
      <CopyButton variant="primary" text={message} label="Copy link and password" onCopied={() => onSaved(true)} />
      <p>Send it in a private message, only to the founder. Do not post it in a group. Everybody who has both can change or delete the story.</p>
      <details>
        <summary className="link flex min-h-11 cursor-pointer items-center">Read the message</summary>
        <p className="select-all whitespace-pre-line break-words border-l-4 border-hair pl-4">{message}</p>
      </details>
      <Checkbox checked={saved} onChange={(e) => onSaved(e.target.checked)}>
        I saved or sent the password
      </Checkbox>
    </div>
  );
}
