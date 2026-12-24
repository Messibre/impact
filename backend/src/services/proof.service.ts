import { prisma } from "../utils/prisma";
import { ChainRecord, readCertificate } from "./chain.service";

/**
 * Asks the chain about one certificate and compares the answer with our own
 * database. Kept apart from story.service.ts, which must have no import path
 * to the chain.
 */

export interface Proof {
  /**
   * verified     exists, our schema, our signer, not revoked
   * revoked      the same, but the issuer took it back
   * not_found    the chain does not know this id
   * not_ours     the id exists, but somebody else wrote it
   * unavailable  the chain could not be asked right now
   */
  status: "verified" | "revoked" | "not_found" | "not_ours" | "unavailable";
  checkedAt: string;
  record: {
    region: string;
    milestoneDate: string;
    sdgIndicator: string;
    coverageAmount: number | null;
    recordedAt: string;
    signedBy: string;
  } | null;
  revokedAt: string | null;
  /** Fields where our database says something else than the chain. */
  differences: ("region" | "milestoneDate" | "sdgIndicator" | "coverageAmount" | "photo")[];
}

// A short memory, so a popular page or a script cannot use up the node's quota.
const REMEMBER_MS = 30_000;
const memory = new Map<string, { until: number; proof: Promise<Proof> }>();

export function getProof(certificateId: string): Promise<Proof> {
  const known = memory.get(certificateId);
  if (known && known.until > Date.now()) return known.proof;
  if (memory.size > 500) memory.clear();
  const proof = check(certificateId);
  memory.set(certificateId, { until: Date.now() + REMEMBER_MS, proof });
  // "Could not check" must not stick.
  proof.then((p) => p.status === "unavailable" && memory.delete(certificateId)).catch(() => memory.delete(certificateId));
  return proof;
}

export const forgetProofs = () => memory.clear();

async function check(certificateId: string): Promise<Proof> {
  const answer = await readCertificate(certificateId);
  const checkedAt = new Date().toISOString();
  if (answer.state !== "valid" && answer.state !== "revoked") {
    return { status: answer.state, checkedAt, record: null, revokedAt: null, differences: [] };
  }
  const { record } = answer;
  return {
    status: answer.state === "valid" ? "verified" : "revoked",
    checkedAt,
    record: {
      region: record.region,
      milestoneDate: record.milestoneDate.toISOString(),
      sdgIndicator: record.sdgIndicator,
      coverageAmount: record.coverageAmount,
      recordedAt: record.recordedAt.toISOString(),
      signedBy: record.signedBy,
    },
    revokedAt: answer.state === "revoked" ? answer.revokedAt.toISOString() : null,
    differences: await compare(certificateId, record),
  };
}

async function compare(certificateId: string, record: ChainRecord): Promise<Proof["differences"]> {
  const ours = await prisma.certificate.findUnique({ where: { id: certificateId }, include: { founder: true } });
  if (!ours) return [];
  const same = {
    region: ours.founder.region === record.region,
    milestoneDate: Math.floor(ours.milestoneDate.getTime() / 1000) === record.milestoneDate.getTime() / 1000,
    sdgIndicator: ours.sdgIndicator === record.sdgIndicator,
    coverageAmount: ours.coverageAmount === record.coverageAmount,
    // A photo we show must be in the record. "Neither has one" is no match then.
    photo: (ours.imageHash ?? null) === record.imageHash && (!ours.certificateImageUrl || record.imageHash !== null),
  };
  return (Object.keys(same) as (keyof typeof same)[]).filter((field) => !same[field]);
}
