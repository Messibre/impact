import jwt from "jsonwebtoken";
import { env } from "../config/env";

export interface FounderTokenPayload {
  certificateId: string;
  /** Fingerprint of the password this login used. A new password ends old logins. */
  pw: string;
}

export function signFounderToken(payload: FounderTokenPayload): { token: string; expiresIn: number } {
  const expiresIn = env.JWT_EXPIRES_IN_SECONDS;
  return { token: jwt.sign(payload, env.JWT_SECRET, { expiresIn, algorithm: "HS256" }), expiresIn };
}

export function verifyFounderToken(token: string): FounderTokenPayload {
  return jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] }) as FounderTokenPayload;
}
