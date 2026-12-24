import { createHash, timingSafeEqual } from "crypto";
import { RequestHandler } from "express";
import { env } from "../config/env";
import { ApiError } from "../utils/ApiError";
import { bearerToken } from "../utils/bearerToken";

const digest = (value: string) => createHash("sha256").update(value).digest();

// One shared admin token from the settings, no admin user table (spec section 4).
export const adminAuthMiddleware: RequestHandler = (req, _res, next) => {
  const token = bearerToken(req);
  // Digests have equal length, and the comparison takes equally long for every wrong token.
  if (!token || !timingSafeEqual(digest(token), digest(env.ADMIN_TOKEN))) {
    return next(new ApiError(401, "This admin token is not correct"));
  }
  next();
};
