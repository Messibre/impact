import { Request, RequestHandler } from "express";
import { ipKeyGenerator, Options, rateLimit } from "express-rate-limit";
import { sendResponse } from "../utils/ApiResponse";
import { normalizeCertificateId } from "../utils/certificateId";

/**
 * Counts in memory, which is right for one server process. Each request is
 * counted before it is handled, so sending many at once does not help.
 */
const limit = (minutes: number, max: number, message: string, options: Partial<Options> = {}) =>
  rateLimit({
    windowMs: minutes * 60_000,
    limit: max,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    handler: (_req, res) => void sendResponse(res, 429, message, null),
    ...options,
  });

const ip = (req: Request) => ipKeyGenerator(req.ip ?? "unknown");

export function createLimits() {
  return {
    // Per address AND certificate: the id is public, so a stranger's wrong
    // tries must never lock out the founder.
    loginPerCertificate: limit(15, 5, "Too many wrong passwords. Please wait 15 minutes, then try again.", {
      skipSuccessfulRequests: true,
      keyGenerator: (req) => `${ip(req)}|${normalizeCertificateId(String(req.body?.certificateId))}`,
    }),
    // One address trying many certificates.
    loginPerAddress: limit(15, 30, "Too many wrong passwords. Please wait 15 minutes, then try again.", {
      skipSuccessfulRequests: true,
    }),
    // Only refused requests count, so normal admin work is never slowed down.
    admin: limit(15, 20, "Too many failed requests. Please wait 15 minutes, then try again.", {
      skipSuccessfulRequests: true,
      requestWasSuccessful: (_req, res) => res.statusCode !== 401,
    }),
    founder: limit(5, 200, "Too many requests. Please wait a few minutes."),
    visitor: limit(1, 120, "Too many requests. Please wait a minute."),
    // A player asks for one video in many small parts.
    video: limit(1, 300, "Too many requests. Please wait a minute."),
  };
}

/** Behind a proxy with the setting 0, everybody seems to have one address. A stranger could then use up the tries of all. */
export function warnAboutProxy(hops: number, warn: (line: string) => void = console.error): RequestHandler {
  let warned = hops > 0;
  return (req, _res, next) => {
    if (!warned && req.headers["x-forwarded-for"]) {
      warned = true;
      warn(
        "[settings] A proxy stands in front of this server, but TRUST_PROXY_HOPS is 0. All visitors now share one login limit, " +
          "so a stranger can block every founder and the admin. Set it to the number of proxies. The admin page shows the address the server sees."
      );
    }
    next();
  };
}

export type Limits = ReturnType<typeof createLimits>;
