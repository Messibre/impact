import { RequestParamHandler } from "express";
import { ApiError } from "./ApiError";

/** A certificate id is the 32 byte id of its public record. Lower case, as stored. */
export function normalizeCertificateId(raw: string): string | null {
  const id = raw.trim().toLowerCase();
  return /^0x[0-9a-f]{64}$/.test(id) ? id : null;
}

/** For router.param: no handler, database or node ever sees a malformed id. */
export const certificateIdParam: RequestParamHandler = (req, _res, next, value) => {
  const id = normalizeCertificateId(value);
  if (!id) return next(new ApiError(404, "Certificate not found"));
  req.params.certificateId = id;
  next();
};
