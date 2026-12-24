import { Link, Navigate, useParams } from "react-router-dom";
import { PageShell } from "../../components/common/PageShell";
import { PasswordForm } from "../../components/founder/PasswordForm";
import { useSession } from "../../lib/session";
import { isCertificateId } from "../../lib/certificateId";
import NotFoundPage from "../NotFoundPage";

export default function FounderLoginPage() {
  const { certificateId } = useParams();
  if (!isCertificateId(certificateId)) return <NotFoundPage />;
  return <Login id={certificateId.toLowerCase()} />;
}

function Login({ id }: { id: string }) {
  if (useSession(id) === "active") return <Navigate to={`/upload/${id}/dashboard`} replace />;
  return (
    <PageShell title="Log in | Proof of Impact">
      <div className="mx-auto grid max-w-page gap-8 px-4 pt-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-20 lg:pt-16">
        <div className="max-w-text">
          <h1 className="text-display">Tell the story of your workshop</h1>
          <p className="mt-4 text-lg">
            Log in to add your voice, a clip or photo, and one sentence. You choose who is public and who is private. You can come back later to
            change a choice or to delete your story.
          </p>
        </div>
        <div className="space-y-8 lg:pt-2">
          <PasswordForm certificateId={id} />
          <div className="border-t border-hair pt-5">
            <h2 className="text-heading">No password?</h2>
            <p className="mt-1">Ask the organisation that sent you this link. They can make a new password for you.</p>
            <p className="mt-3 text-base text-ink-soft">
              This login is for one certificate. Its number ends in {id.slice(-6)}.{" "}
              <Link to={`/story/${id}`} className="link inline-block py-1">
                See its public page
              </Link>
            </p>
          </div>
        </div>
      </div>
    </PageShell>
  );
}
