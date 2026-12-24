import bcrypt from "bcrypt";
import { createHash } from "crypto";
import { prisma } from "../utils/prisma";
import { ApiError } from "../utils/ApiError";
import { signFounderToken } from "../utils/jwt";
import { generatePassword, tidyTypedPassword } from "./password";

const SALT_ROUNDS = 10;

export function passwordFingerprint(passwordHash: string): string {
  return createHash("sha256").update(passwordHash).digest("hex").slice(0, 16);
}

export async function authenticateFounder(certificateId: string, password: string) {
  const certificate = await prisma.certificate.findUnique({
    where: { id: certificateId },
    include: { founder: true },
  });
  if (!certificate) throw new ApiError(404, "Certificate not found");

  const { passwordHash } = certificate.founder;
  const tidy = tidyTypedPassword(password);
  const matches =
    (await bcrypt.compare(password, passwordHash)) ||
    (tidy !== null && tidy !== password && (await bcrypt.compare(tidy, passwordHash)));
  if (!matches) throw new ApiError(401, "Wrong password");

  return signFounderToken({ certificateId, pw: passwordFingerprint(passwordHash) });
}

/** False once the certificate's password was replaced after this login. */
export async function isCurrentLogin(certificateId: string, fingerprint: string): Promise<boolean> {
  const certificate = await prisma.certificate.findUnique({
    where: { id: certificateId },
    select: { founder: { select: { passwordHash: true } } },
  });
  return certificate !== null && passwordFingerprint(certificate.founder.passwordHash) === fingerprint;
}

/**
 * The plain password exists only in this return value and in the one response
 * that carries it to the admin. Never log or store it.
 */
export async function createPassword(): Promise<{ password: string; passwordHash: string }> {
  const password = generatePassword();
  return { password, passwordHash: await bcrypt.hash(password, SALT_ROUNDS) };
}

/** Replaces the founder password. Logins made with the old one stop working at once. */
export async function resetFounderPassword(certificateId: string): Promise<string> {
  const certificate = await prisma.certificate.findUnique({
    where: { id: certificateId },
    select: { founderId: true },
  });
  if (!certificate) throw new ApiError(404, "Certificate not found");
  const { password, passwordHash } = await createPassword();
  await prisma.founder.update({ where: { id: certificate.founderId }, data: { passwordHash } });
  return password;
}
