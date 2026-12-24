import { useNavigate, useParams } from "react-router-dom";
import { LoginForm } from "../../components/common/LoginForm";
import { Card, CardContent } from "../../components/ui/Card";
import { isCertificateId } from "../../lib/certificateId";
import NotFoundPage from "../NotFoundPage";

export default function FounderLoginPage() {
  const { certificateId } = useParams();
  const navigate = useNavigate();
  if (!isCertificateId(certificateId)) return <NotFoundPage />;
  const id = certificateId.toLowerCase();
  return (
    <main className="mx-auto flex min-h-screen max-w-sm items-center px-4">
      <Card className="w-full">
        <CardContent className="space-y-4 pt-6">
          <h1 className="text-xl font-extrabold">Founder login</h1>
          <p className="break-all text-sm text-muted">Certificate {id}</p>
          <LoginForm certificateId={id} onDone={() => navigate(`/upload/${id}/dashboard`, { replace: true })} />
          <p className="text-sm text-muted">No password, or lost it? Ask the organisation that sent you this link. They can make a new one.</p>
        </CardContent>
      </Card>
    </main>
  );
}
