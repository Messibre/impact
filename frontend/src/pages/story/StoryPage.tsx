import type { ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { ShareButton } from "../../components/common/CopyButton";
import { PageShell } from "../../components/common/PageShell";
import { isBad, useCheck } from "../../components/story/check";
import { FounderPart } from "../../components/story/FounderPart";
import { ProofLine } from "../../components/story/ProofLine";
import { ProofPanel } from "../../components/story/ProofPanel";
import { TechnicalDetails } from "../../components/story/TechnicalDetails";
import { BadCertificate, Differences } from "../../components/story/Warnings";
import { WhyBelieve } from "../../components/story/WhyBelieve";
import { WorkshopPhoto } from "../../components/story/WorkshopPhoto";
import { Button, buttonClass } from "../../components/ui/Button";
import { Waiting } from "../../components/ui/Waiting";
import { StoryView, useStory } from "../../hooks/useStory";
import { toFailure } from "../../lib/api";
import { isCertificateId } from "../../lib/certificateId";

// The same for every story: a tab title can be seen by others and stays in the history.
const TITLE = "Story and certificate | Proof of Impact";

export default function StoryPage() {
  const id = useParams().certificateId?.toLowerCase();
  if (!isCertificateId(id)) {
    return (
      <Message title="This link is not complete">
        <p>A part of the link is missing or wrong. Scan the QR code again, or ask for the whole link.</p>
        <Home />
      </Message>
    );
  }
  return <Story key={id} id={id} />;
}

function Story({ id }: { id: string }) {
  const { data, error, isPending, isPaused, refetch, stillWaiting } = useStory(id);
  if (data) {
    return (
      <PageShell title={TITLE}>
        <Loaded id={id} view={data} stillWaiting={stillWaiting} />
      </PageShell>
    );
  }
  if (isPending && !isPaused) return <Loading />;

  const failure = toFailure(error);
  if (failure.status === 404) {
    const certificateId = (failure.data as { certificateId?: string } | null)?.certificateId;
    return certificateId ? (
      <Message title="This is a different number">
        <p>
          Every certificate also has a transaction number. It looks the same, and your link has that one. We found the page that belongs to
          it.
        </p>
        <Link to={`/story/${certificateId}`} className={buttonClass("primary", "lg")}>
          Open the certificate
        </Link>
      </Message>
    ) : (
      <Message title="We do not know this certificate">
        <p>There is no certificate with this number on this website. Scan the QR code again, or ask for the whole link.</p>
        <Home />
      </Message>
    );
  }
  return (
    <Message title="The story could not be loaded">
      <p role="alert">{isPaused ? "You are offline. The story loads by itself when the internet is back." : failure.message}</p>
      <p>This says nothing about the certificate.</p>
      <Button size="lg" onClick={() => refetch()}>
        Try again
      </Button>
    </Message>
  );
}

function Loaded({ id, view, stillWaiting }: { id: string; view: StoryView; stillWaiting: boolean }) {
  const { certificate, story } = view;
  const check = useCheck(certificate);
  const issuer = certificate.issuerName ?? "the organisation that runs this page";
  return (
    <Layout
      top={
        <>
          <BadCertificate check={check} issuer={issuer} />
          <Differences proof={check.proof} certificate={certificate} />
          {!story.milestoneText && <h1 className="mb-4 text-title lg:mb-6">A milestone certificate for {check.facts.region}</h1>}
        </>
      }
      line={!isBad(check.state) && <ProofLine id={id} check={check} issuer={issuer} />}
      story={
        <>
          <FounderPart view={view} stillWaiting={stillWaiting} />
          <div className="mt-4 [overflow-wrap:anywhere]">
            <ShareButton url={`${window.location.origin}/story/${id}`} label="Share this page" />
          </div>
        </>
      }
      record={<ProofPanel certificate={certificate} check={check} />}
      more={
        <>
          <WhyBelieve id={id} state={check.state} />
          <WorkshopPhoto url={certificate.certificateImageUrl} check={check} />
          <TechnicalDetails id={id} check={check} />
        </>
      }
    />
  );
}

/** Empty paper and an empty stage in the places where the page will stand. */
function Loading() {
  return (
    <PageShell title={TITLE}>
      <h1 className="sr-only">Story and certificate</h1>
      <Layout
        line={<div className="h-[7.1rem] bg-sheet shadow-sheet lg:hidden" />}
        story={
          <div className="stage flex min-h-[56svh] flex-col justify-center px-5 shadow-sheet sm:min-h-[70svh] sm:px-8">
            <Waiting>Loading the story</Waiting>
          </div>
        }
        record={<div className="h-[29rem] bg-sheet shadow-sheet" />}
      />
    </PageShell>
  );
}

/**
 * Phone: proof line, story, certificate, reasons. Desktop: the certificate stays
 * beside the story and the reasons while the reader scrolls.
 */
function Layout({ top, line, story, record, more }: Record<"story" | "record", ReactNode> & Partial<Record<"top" | "line" | "more", ReactNode>>) {
  return (
    <div className="mx-auto max-w-page px-4 pt-1 sm:px-6 lg:pt-4">
      {top}
      <div className="grid gap-y-8 lg:grid-cols-[minmax(0,1fr)_25rem] lg:grid-rows-[auto_1fr] lg:gap-x-8 lg:gap-y-12">
        <div className="min-w-0">
          {line && <div className="mb-3 lg:mb-0">{line}</div>}
          {story}
        </div>
        <div id="certificate" tabIndex={-1} className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          {/* Not on low windows, where its lower part would stay out of sight. */}
          <div className="top-6 lg:[@media(min-height:50rem)]:sticky">{record}</div>
        </div>
        {more && <div className="min-w-0 space-y-10">{more}</div>}
      </div>
    </div>
  );
}

function Message({ title, children }: { title: string; children: ReactNode }) {
  return (
    <PageShell title={`${title} | Proof of Impact`}>
      <div className="mx-auto max-w-page px-4 py-12 sm:px-6 sm:py-20">
        <h1 className="text-display">{title}</h1>
        <div className="mt-4 max-w-text space-y-4 text-lg">{children}</div>
      </div>
    </PageShell>
  );
}

const Home = () => (
  <Link to="/" className={buttonClass("primary", "lg")}>
    Go to the start page
  </Link>
);
