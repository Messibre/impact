import { createHash } from "crypto";
import type { CertificateIssue } from "@prisma/client";
import { env } from "../config/env";
import { prisma } from "../utils/prisma";
import { ApiError } from "../utils/ApiError";
import { createPassword } from "./auth.service";
import { broadcast, lookUpTransaction, signAttestation, signerAddress } from "./chain.service";
import { discardPhoto, storeBlurredPhoto } from "./image.service";
import type { IssueRequest } from "../schemas/certificate.schema";

/**
 * Issuing one certificate, step by step, so that it can stop anywhere and
 * continue later without ever creating a second one:
 *
 *   DRAFT   the request is saved, nothing was sent
 *   SENT    one signed transaction is saved. From here on we only repeat
 *           those exact bytes, which the network can accept only once
 *   ISSUED  confirmed. Founder, certificate and password were written together
 *   FAILED  certain that nothing exists on the chain
 */

export interface IssueView {
  issueId: string;
  status: "draft" | "sent" | "issued" | "failed";
  problem: string | null;
  workshopName: string;
  region: string;
  sdgIndicator: string;
  milestoneDate: string;
  coverageAmount: number | null;
  certificateImageUrl: string | null;
  createdAt: string;
  txHash: string | null;
  certificateId: string | null;
  qrUrl: string | null;
  uploadUrl: string | null;
  /** Only in the one answer that created it. Afterwards the admin makes a new one. */
  founderPassword: string | null;
}

export const storyUrl = (certificateId: string) => `${env.PUBLIC_APP_BASE_URL}/story/${certificateId}`;
export const uploadUrl = (certificateId: string) => `${env.PUBLIC_APP_BASE_URL}/upload/${certificateId}`;

function toView(issue: CertificateIssue, founderPassword: string | null = null): IssueView {
  return {
    issueId: issue.id,
    status: issue.status.toLowerCase() as IssueView["status"],
    problem: issue.error,
    workshopName: issue.workshopName,
    region: issue.region,
    sdgIndicator: issue.sdgIndicator,
    milestoneDate: issue.milestoneDate.toISOString(),
    coverageAmount: issue.coverageAmount,
    certificateImageUrl: issue.certificateImageUrl,
    createdAt: issue.createdAt.toISOString(),
    txHash: issue.txHash,
    certificateId: issue.certificateId,
    qrUrl: issue.certificateId && storyUrl(issue.certificateId),
    uploadUrl: issue.certificateId && uploadUrl(issue.certificateId),
    founderPassword,
  };
}

// Any constant works, as long as nothing else in this database uses it.
const SIGNING_LOCK = 7_301_945;

export async function startIssue(request: IssueRequest, photo: { path: string; hash: string } | null): Promise<IssueView> {
  const { issueId, ...details } = request;
  const requestHash = createHash("sha256").update(JSON.stringify([details, photo?.hash ?? null])).digest("hex");

  // createMany + skipDuplicates: two identical requests at once both continue
  // with the same row instead of one failing.
  await prisma.certificateIssue.createMany({ data: [{ id: issueId, requestHash, ...details }], skipDuplicates: true });
  let issue = await prisma.certificateIssue.findUniqueOrThrow({ where: { id: issueId } });
  if (issue.requestHash !== requestHash) {
    throw new ApiError(409, "This form was already sent with other details. Reload the page to start a new certificate.");
  }

  if (issue.status === "DRAFT") {
    const image = photo && !issue.imageHash ? await storeBlurredPhoto(photo.path) : null;
    const signed = await signOnce(issueId, image);
    if (image && signed.certificateImagePublicId !== image.publicId) await discardPhoto(image.publicId);
    issue = signed;
  }
  return continueIssue(issue.id);
}

/** Signs and stores the one transaction of this issue. One signer at a time, so no two share a nonce. */
async function signOnce(issueId: string, image: Awaited<ReturnType<typeof storeBlurredPhoto>> | null) {
  try {
    return await prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(${SIGNING_LOCK})`;
        const issue = await tx.certificateIssue.findUniqueOrThrow({ where: { id: issueId } });
        if (issue.status !== "DRAFT") return issue;
        const last = await tx.certificateIssue.aggregate({ where: { status: "SENT", signerAddress }, _max: { nonce: true } });
        const imageHash = image?.hash ?? issue.imageHash;
        const signed = await signAttestation({ ...issue, imageHash }, (last._max.nonce ?? -1) + 1);
        return tx.certificateIssue.update({
          where: { id: issueId },
          data: {
            ...signed,
            status: "SENT",
            error: null,
            ...(image && { imageHash, certificateImageUrl: image.url, certificateImagePublicId: image.publicId }),
          },
        });
      },
      { maxWait: 45_000, timeout: 45_000 }
    );
  } catch (err) {
    // Only the answer may have got lost, and then the signed transaction is
    // saved. The lock makes us wait until the first try has really ended.
    const issue = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${SIGNING_LOCK})`;
      return tx.certificateIssue.findUniqueOrThrow({ where: { id: issueId } });
    }, { maxWait: 45_000, timeout: 45_000 });
    if (issue.status !== "DRAFT") return issue;
    if (image) await discardPhoto(image.publicId);
    throw err;
  }
}

/** Moves a started issue as far as the network allows right now. Safe to call at any time, by anyone, twice. */
export async function continueIssue(issueId: string): Promise<IssueView> {
  let issue = await prisma.certificateIssue.findUnique({ where: { id: issueId } });
  if (!issue) throw new ApiError(404, "This certificate request was not found. Nothing was issued with it.");
  if (issue.status !== "SENT") return toView(issue);

  let outcome = await lookUpTransaction(sentTransaction(issue));
  if (outcome.state === "waiting" || outcome.state === "unknown") {
    // Earlier transactions of the same wallet must arrive first, so send those too.
    const waiting = await prisma.certificateIssue.findMany({
      where: { status: "SENT", signerAddress: issue.signerAddress, nonce: { lte: issue.nonce! } },
      orderBy: { nonce: "asc" },
    });
    let problem: string | null = null;
    for (const earlier of waiting) problem = (await broadcast(earlier.rawTransaction!)).problem;
    if (problem !== issue.error) {
      await prisma.certificateIssue.updateMany({ where: { id: issueId, status: "SENT" }, data: { error: problem } });
      issue.error = problem;
    }
    outcome = await lookUpTransaction(sentTransaction(issue));
  }

  if (outcome.state === "confirmed") return finishIssue(issue, outcome.certificateId);
  if (outcome.state === "never") {
    const { count } = await prisma.certificateIssue.updateMany({
      where: { id: issueId, status: "SENT" },
      data: { status: "FAILED", error: "The test network rejected this certificate. Nothing was issued. You can try again safely." },
    });
    if (count && issue.certificateImagePublicId) await discardPhoto(issue.certificateImagePublicId);
    issue = await prisma.certificateIssue.findUniqueOrThrow({ where: { id: issueId } });
  }
  return toView(issue);
}

const sentTransaction = (issue: CertificateIssue) => ({
  txHash: issue.txHash!,
  nonce: issue.nonce!,
  signerAddress: issue.signerAddress!,
});

/** Founder, certificate, password and the final status: all of them or none. */
async function finishIssue(issue: CertificateIssue, certificateId: string): Promise<IssueView> {
  const { password, passwordHash } = await createPassword();
  const finished = await prisma.$transaction(async (tx) => {
    // The row is the referee: only one caller can turn SENT into ISSUED.
    const { count } = await tx.certificateIssue.updateMany({
      where: { id: issue.id, status: "SENT" },
      data: { status: "ISSUED", certificateId, error: null },
    });
    if (count === 0) return false;
    await tx.founder.create({
      data: {
        workshopName: issue.workshopName,
        region: issue.region,
        passwordHash,
        certificates: {
          create: {
            id: certificateId,
            sdgIndicator: issue.sdgIndicator,
            milestoneDate: issue.milestoneDate,
            coverageAmount: issue.coverageAmount,
            txHash: issue.txHash!,
            certificateImageUrl: issue.certificateImageUrl,
            imageHash: issue.imageHash,
          },
        },
      },
    });
    return true;
  });
  const current = await prisma.certificateIssue.findUniqueOrThrow({ where: { id: issue.id } });
  return toView(current, finished ? password : null);
}

export async function adminOverview() {
  const [unfinished, certificates] = await Promise.all([
    prisma.certificateIssue.findMany({ where: { status: "SENT" }, orderBy: { createdAt: "desc" } }),
    prisma.certificate.findMany({
      orderBy: { createdAt: "desc" },
      include: { founder: { select: { workshopName: true, region: true } }, storyMedia: { select: { id: true } } },
    }),
  ]);
  return {
    issuerName: env.ISSUER_NAME || null,
    unfinished: unfinished.map((i) => toView(i)),
    certificates: certificates.map((c) => ({
      certificateId: c.id,
      workshopName: c.founder.workshopName,
      region: c.founder.region,
      milestoneDate: c.milestoneDate.toISOString(),
      hasStory: c.storyMedia !== null,
      qrUrl: storyUrl(c.id),
      uploadUrl: uploadUrl(c.id),
    })),
  };
}
