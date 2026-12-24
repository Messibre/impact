import { env } from "../config/env";
import { prisma } from "../utils/prisma";
import { findStory, publicRole, sentenceIsPublic, videoIsPublic, videoState } from "./story.service";

/**
 * What a visitor may see. Reads only our own database, last and fresh on every
 * request, so a consent change counts for the very next request. The proof
 * from the chain is a separate request (proof.service.ts), so a slow node can
 * neither delay a story nor make an old consent answer survive.
 */

export interface PublicStory {
  certificate: {
    id: string;
    region: string;
    milestoneDate: string;
    sdgIndicator: string;
    coverageAmount: number | null;
    txHash: string;
    chainNetwork: string;
    certificateImageUrl: string | null;
    issuerName: string | null;
  };
  story: {
    generatedClipUrl: string | null;
    milestoneText: string;
    visiblePeople: { name: string; role: string | null }[];
  };
  /**
   * A hidden video looks like one that failed: first "generating", then
   * "no_video". So the video alone does not tell a visitor that somebody chose
   * to be private. A hidden sentence can still give a hint.
   */
  storyStatus: "not_started" | "generating" | "ready" | "no_video";
}

export async function publicStory(certificateId: string): Promise<PublicStory | null> {
  const certificate = await prisma.certificate.findUnique({ where: { id: certificateId }, include: { founder: true } });
  if (!certificate) return null;
  const base = {
    certificate: {
      id: certificate.id,
      region: certificate.founder.region,
      milestoneDate: certificate.milestoneDate.toISOString(),
      sdgIndicator: certificate.sdgIndicator,
      coverageAmount: certificate.coverageAmount,
      txHash: certificate.txHash,
      chainNetwork: certificate.chainNetwork,
      certificateImageUrl: certificate.certificateImageUrl,
      issuerName: env.ISSUER_NAME || null,
    },
  };

  const story = await findStory(certificateId);
  if (!story) {
    return { ...base, story: { generatedClipUrl: null, milestoneText: "", visiblePeople: [] }, storyStatus: "not_started" };
  }
  const allowed = videoIsPublic(story.people);
  const video = await videoState(story);
  const ready = allowed && video.state === "ready";
  return {
    ...base,
    story: {
      generatedClipUrl: ready ? `/api/v1/story/${certificateId}/clip` : null,
      milestoneText: sentenceIsPublic(story.milestoneText, story.people) ? story.milestoneText : "",
      visiblePeople: story.people.filter((p) => p.consentPublic === true).map(({ name, role }) => ({ name, role: publicRole(role, story.people) })),
    },
    storyStatus: ready ? "ready" : video.state === "making" ? "generating" : "no_video",
  };
}

/** People often paste the transaction number instead. It looks exactly like a certificate id. */
export async function certificateOfTransaction(txHash: string): Promise<string | null> {
  const certificate = await prisma.certificate.findFirst({ where: { txHash }, select: { id: true } });
  return certificate?.id ?? null;
}

/** The file a visitor may watch right now, or null. */
export async function publicClipKey(certificateId: string): Promise<string | null> {
  const story = await findStory(certificateId);
  if (!story || !videoIsPublic(story.people)) return null;
  const video = await videoState(story);
  return video.state === "ready" ? video.key : null;
}
